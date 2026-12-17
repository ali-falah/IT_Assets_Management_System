import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ActivityLogsService, LogActivityDto } from '../activity-logs/activity-logs.service';
import { Assignment } from '../assignments/entities/assignment.entity';
import { CategoriesService } from '../categories/categories.service';
import { LocationsService } from '../locations/locations.service';
import { RedisService } from '../redis/redis.service';
import { StatusesService } from '../statuses/statuses.service';
import { AssetAttachment } from '../attachments/entities/asset-attachment.entity';
import { AssetImportDto } from './dto/asset-import.dto';
import { CreateAssetDto } from './dto/create-asset.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import { Asset } from './entities/asset.entity';
import { User } from '../users/entities/user.entity';

@Injectable()
export class AssetsService {
  private readonly CACHE_TTL = 300; // 5 minutes

  constructor(
    @InjectRepository(Asset)
    private assetsRepository: Repository<Asset>,
    private redisService: RedisService,
    private categoriesService: CategoriesService,
    private locationsService: LocationsService,
    private statusesService: StatusesService,
    private activityLogs: ActivityLogsService,
  ) { }

  async bulkImport(importData: AssetImportDto[]) {
    const results = {
      imported: 0,
      skipped: 0,
      errors: [] as string[],
    };

    // Get all current statuses to map names to IDs
    const allStatuses = await this.statusesService.findAll();
    const defaultStatus = allStatuses.find(s => s.slug === 'available') || allStatuses[0];

    for (const item of importData) {
      try {
        const serialNumber = item.serialNumber.trim().toUpperCase();
        // 1. Check if serial number already exists
        const existing = await this.assetsRepository.findOne({
          where: { serialNumber }
        });

        if (existing) {
          results.skipped++;
          results.errors.push(`Skipped ${item.serialNumber}: Serial number already exists.`);
          continue;
        }

        // 2. Get or create Category
        let category;
        if (item.category) {
          category = await this.categoriesService.getOrCreate(item.category);
        } else {
          category = await this.categoriesService.identifyAndGetCategory(item.name);
        }

        // 3. Get or create Location
        const location = item.location
          ? await this.locationsService.getOrCreate(item.location)
          : null;

        // 4. Find Status by name or fallback to slug
        let status = await this.statusesService.findByName(item.status);
        if (!status) {
          status = defaultStatus;
        }

        // 5. Create Asset
        const locationId = location?.id || (await this.locationsService.findAll())[0]?.id;
        if (!locationId) {
          throw new BadRequestException('At least one location is required before importing assets');
        }

        const asset = this.assetsRepository.create({
          name: item.name.trim(),
          serialNumber,
          categoryId: category.id,
          locationId,
          statusId: status.id,
          notes: item.notes,
          lastTransactionDate: new Date(),
        });

        await this.assetsRepository.save(asset);
        results.imported++;
      } catch (err) {
        results.errors.push(`Error importing ${item.serialNumber}: ${err.message}`);
        results.skipped++;
      }
    }

    await this.activityLogs.log({
      action: 'asset_imported',
      message: `${results.imported} assets imported (${results.skipped} skipped)`,
      meta: { imported: results.imported, skipped: results.skipped, errorCount: results.errors.length },
    });
    await this.invalidateCache();
    return results;
  }

  async create(createAssetDto: CreateAssetDto): Promise<Asset> {
    const serialNumber = createAssetDto.serialNumber.trim().toUpperCase();
    const existing = await this.assetsRepository.findOne({ where: { serialNumber } });
    if (existing) {
      throw new ConflictException('Asset with this serial number already exists');
    }

    let statusId = createAssetDto.statusId;
    if (createAssetDto.assignedUserId) {
      const statuses = await this.statusesService.findAll();
      const available = statuses.find((status) => status.slug === 'available');
      const assigned = statuses.find((status) => status.slug === 'assigned');
      if (assigned && (!statusId || statusId === available?.id)) {
        statusId = assigned.id;
      }
    }

    const asset = this.assetsRepository.create({
      ...createAssetDto,
      serialNumber,
      statusId,
      lastTransactionDate: new Date(),
    });
    const { saved, assignmentId, assignedUserName } = await this.assetsRepository.manager.transaction(async (manager) => {
      const created = await manager.save(asset);
      let assignmentId: string | undefined;
      let assignedUserName: string | undefined;
      if (created.assignedUserId) {
        const assignedUser = await manager.findOne(User, { where: { id: created.assignedUserId } });
        assignedUserName = assignedUser?.name;
        const assignment = await manager.save(Assignment, {
          assetId: created.id,
          userId: created.assignedUserId,
          assignedAt: new Date(),
        });
        assignmentId = assignment.id;
      }
      return { saved: created, assignmentId, assignedUserName };
    });

    await this.activityLogs.log({
      action: 'asset_created',
      message: `Asset "${saved.name}" was added to inventory`,
      entityId: saved.id,
      entityName: saved.name,
      meta: {
        serialNumber: saved.serialNumber,
        categoryId: saved.categoryId,
        locationId: saved.locationId,
        statusId: saved.statusId,
        assignedUser: assignedUserName || 'Stock',
      },
    });

    if (saved.assignedUserId) {
      await this.activityLogs.log({
        action: 'asset_assigned',
        message: `Asset "${saved.name}" was assigned to ${assignedUserName || saved.assignedUserId}`,
        entityId: saved.id,
        entityName: saved.name,
        secondaryId: saved.assignedUserId,
        secondaryName: assignedUserName,
        meta: {
          assignmentId,
          serialNumber: saved.serialNumber,
          assignedUser: assignedUserName || 'Stock',
        },
      });
    }

    await this.invalidateCache();
    return saved;
  }

  async findAll(query: any): Promise<{ data: Asset[]; total: number; page: number; limit: number }> {
    const page = Math.max(parseInt(query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(query.limit, 10) || 1000, 1), 1000);
    const normalizedQuery = { ...query, page, limit };
    if (!normalizedQuery.assignedUserId && normalizedQuery.userId) {
      normalizedQuery.assignedUserId = normalizedQuery.userId;
    }
    delete normalizedQuery.userId;
    const cacheKey = `assets_list_${JSON.stringify(normalizedQuery)}`;

    const cachedData = await this.redisService.get(cacheKey);
    if (cachedData) {
      return JSON.parse(cachedData);
    }

    const qb = this.assetsRepository.createQueryBuilder('asset')
      .leftJoinAndSelect('asset.category', 'category')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.assignedUser', 'assignedUser')
      .leftJoinAndSelect('asset.status', 'status');

    if (normalizedQuery.statusId) qb.andWhere('asset.statusId = :statusId', { statusId: normalizedQuery.statusId });
    if (normalizedQuery.statusSlug) qb.andWhere('status.slug = :statusSlug', { statusSlug: normalizedQuery.statusSlug });
    if (normalizedQuery.categoryId) qb.andWhere('asset.categoryId = :categoryId', { categoryId: normalizedQuery.categoryId });
    if (normalizedQuery.locationId) qb.andWhere('asset.locationId = :locationId', { locationId: normalizedQuery.locationId });
    if (normalizedQuery.assignedUserId) qb.andWhere('asset.assignedUserId = :assignedUserId', { assignedUserId: normalizedQuery.assignedUserId });

    if (normalizedQuery.search) {
      qb.andWhere(
        '(asset.name ILIKE :search OR asset.serialNumber ILIKE :search OR assignedUser.name ILIKE :search OR category.name ILIKE :search OR location.name ILIKE :search OR status.name ILIKE :search OR asset.notes ILIKE :search)',
        { search: `%${normalizedQuery.search}%` }
      );
    }

    qb.skip((page - 1) * limit).take(limit);
    qb.orderBy('asset.createdAt', 'DESC');

    const [data, total] = await qb.getManyAndCount();

    const result = { data, total, page, limit };
    await this.redisService.set(cacheKey, JSON.stringify(result), this.CACHE_TTL);

    return result;
  }

  async findUpdatedSince(since?: string): Promise<{ data: Asset[]; total: number; serverTime: string }> {
    const serverTime = new Date().toISOString();
    const qb = this.assetsRepository.createQueryBuilder('asset')
      .leftJoinAndSelect('asset.category', 'category')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.assignedUser', 'assignedUser')
      .leftJoinAndSelect('asset.status', 'status');

    if (since) {
      const sinceDate = new Date(since);
      if (!isNaN(sinceDate.getTime())) {
        qb.andWhere('asset.updatedAt > :sinceDate', { sinceDate });
      }
    }

    qb.orderBy('asset.updatedAt', 'ASC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total, serverTime };
  }

  async findOne(id: string): Promise<Asset> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    let asset: Asset | null = null;
    const relations = ['category', 'location', 'assignedUser', 'assignments', 'assignments.user', 'status'];

    if (isUuid) {
      asset = await this.assetsRepository.findOne({
        where: { id },
        relations,
      });
    } else {
      asset = await this.assetsRepository.findOne({
        where: { serialNumber: id.trim().toUpperCase() },
        relations,
      });
      if (!asset) {
        asset = await this.assetsRepository.findOne({
          where: { name: id.trim() },
          relations,
        });
      }
    }

    if (!asset) {
      throw new NotFoundException(`Asset with ID or identifier "${id}" not found`);
    }
    // Sort assignments by date desc
    if (asset.assignments) {
      asset.assignments.sort((a, b) => b.assignedAt.getTime() - a.assignedAt.getTime());
    }
    return asset;
  }

  async findBySerial(serialNumber: string): Promise<Asset> {
    const normalized = serialNumber.trim().toUpperCase();
    const asset = await this.assetsRepository.findOne({
      where: { serialNumber: normalized },
      relations: ['category', 'location', 'assignedUser', 'assignments', 'assignments.user', 'status'],
    });
    if (!asset) {
      throw new NotFoundException(`Asset with serial number "${normalized}" not found`);
    }
    return asset;
  }

  async update(id: string, updateAssetDto: UpdateAssetDto): Promise<Asset> {
    const asset = await this.findOne(id);
    if (updateAssetDto.serialNumber !== undefined) {
      updateAssetDto.serialNumber = updateAssetDto.serialNumber.trim().toUpperCase();
      if (updateAssetDto.serialNumber !== asset.serialNumber) {
        const duplicate = await this.assetsRepository.findOne({ where: { serialNumber: updateAssetDto.serialNumber } });
        if (duplicate) {
          throw new ConflictException('Asset with this serial number already exists');
        }
      }
    }

    const dto = updateAssetDto as any;
    const hasAssigneeField = Object.prototype.hasOwnProperty.call(dto, 'assignedUserId') && dto.assignedUserId !== undefined;
    const oldAssigneeId = asset.assignedUserId || null;
    const newAssigneeId = hasAssigneeField ? (dto.assignedUserId || null) : oldAssigneeId;
    const isLaptop = (asset.category?.name || '').toLowerCase().includes('laptop');
    if (isLaptop && oldAssigneeId && newAssigneeId && oldAssigneeId !== newAssigneeId) {
      throw new ConflictException('An assigned laptop must be returned to stock before it can be transferred');
    }

    const oldName = asset.name || '';
    const oldSerial = asset.serialNumber || '';
    const oldStatus = asset.status?.name || 'Stock';
    const oldLocation = asset.location?.name || 'None';
    const oldCategory = asset.category?.name || 'None';
    const oldAssignee = asset.assignedUser?.name || 'Stock';
    const oldNotes = (asset.notes || '').trim();
    const oldManufacturer = (asset.manufacturer || '').trim();
    const oldModel = (asset.model || '').trim();
    const oldDeviceName = (asset.deviceName || '').trim();
    const oldChargerIncluded = !!asset.chargerIncluded;
    const oldAccessories = (asset.accessories || '').trim();
    const oldImageUrl = (asset.imageUrl || '').trim();

    const { fresh, changes, assignmentEvents } = await this.assetsRepository.manager.transaction(async (transactionalEntityManager) => {

      // 1. History Tracking logic
      const isAssigneeChanging = hasAssigneeField && oldAssigneeId !== newAssigneeId;
      let returnedAssignmentId: string | undefined;
      let createdAssignmentId: string | undefined;

      if (isAssigneeChanging) {
        if (oldAssigneeId) {
          const activeAssignment = await transactionalEntityManager.findOne(Assignment, {
            where: { assetId: id, userId: oldAssigneeId, returnedAt: IsNull() },
            order: { assignedAt: 'DESC' }
          });
          if (activeAssignment) {
            activeAssignment.returnedAt = new Date();
            await transactionalEntityManager.save(Assignment, activeAssignment);
            returnedAssignmentId = activeAssignment.id;
          }
        }

        if (newAssigneeId) {
          const existingActive = await transactionalEntityManager.findOne(Assignment, {
            where: { assetId: id, userId: newAssigneeId, returnedAt: IsNull() }
          });
          if (existingActive) {
            createdAssignmentId = existingActive.id;
          } else {
            const createdAssignment = await transactionalEntityManager.save(Assignment, {
              assetId: id,
              userId: newAssigneeId,
              assignedAt: new Date()
            });
            createdAssignmentId = createdAssignment.id;
          }
        }
      }

      // 2. Build explicit update object (only provided fields)
      const updateData: any = {
        lastTransactionDate: new Date(),
        updatedAt: new Date()
      };

      // 2.1. Aggressive Automatic Status Transition
      // This runs if the assignee changed, regardless of whether a status was provided in the DTO
      if (isAssigneeChanging) {
        const allStatuses = await this.statusesService.findAll();
        const stockStatus = allStatuses.find(s => s.slug === 'available' || s.name.toLowerCase().includes('stock') || s.name.toLowerCase().includes('available'));
        const inUseStatus = allStatuses.find(s => s.slug === 'assigned' || s.slug === 'in-use' || s.name.toLowerCase().includes('assigned') || s.name.toLowerCase().includes('in-use'));

        const providedStatusId = updateAssetDto.statusId;

        if (newAssigneeId) {
          // Being assigned to someone
          // If no status provided, OR if the provided status is the 'Stock' status, force it to 'In-Use'
          if (inUseStatus && (!providedStatusId || providedStatusId === stockStatus?.id || providedStatusId === '')) {
            updateData.statusId = inUseStatus.id;
          }
        } else {
          // Being unassigned (returned to stock)
          // If no status provided, OR if the provided status is the 'In-Use' status, force it to 'Stock'
          if (stockStatus && (!providedStatusId || providedStatusId === inUseStatus?.id || providedStatusId === '')) {
            updateData.statusId = stockStatus.id;
          }
        }
      }

      // Only include fields that are actually in the DTO and not undefined
      const fields = ['name', 'serialNumber', 'statusId', 'categoryId', 'locationId', 'assignedUserId', 'notes', 'imageUrl', 'manufacturer', 'model', 'deviceName', 'chargerIncluded', 'accessories'];
      fields.forEach(field => {
        // Only set if not already set by our auto-logic above
        if (dto.hasOwnProperty(field) && dto[field] !== undefined && !updateData.hasOwnProperty(field)) {
          if (field === 'assignedUserId' && dto[field] === '') {
            updateData[field] = null;
          } else {
            updateData[field] = dto[field];
          }
        }
      });

      // 3. Perform the update directly on the table to avoid entity state issues
      await transactionalEntityManager.update(Asset, id, updateData);

      // Query fresh state inside transaction so joined relations reflect updated data
      const fresh = await transactionalEntityManager.findOne(Asset, {
        where: { id },
        relations: ['category', 'location', 'assignedUser', 'status'],
      });

      if (!fresh) {
        throw new NotFoundException(`Asset with ID ${id} not found after update`);
      }

      const newName = fresh.name || '';
      const newSerial = fresh.serialNumber || '';
      const newStatus = fresh.status?.name || 'Stock';
      const newLocation = fresh.location?.name || 'None';
      const newCategory = fresh.category?.name || 'None';
      const newAssignee = fresh.assignedUser?.name || 'Stock';
      const newNotes = (fresh.notes || '').trim();
      const newManufacturer = (fresh.manufacturer || '').trim();
      const newModel = (fresh.model || '').trim();
      const newDeviceName = (fresh.deviceName || '').trim();
      const newChargerIncluded = !!fresh.chargerIncluded;
      const newAccessories = (fresh.accessories || '').trim();
      const newImageUrl = (fresh.imageUrl || '').trim();

      const changes: Record<string, { from: string; to: string }> = {};
      if (oldName !== newName) {
        changes['name'] = { from: oldName || 'None', to: newName || 'None' };
      }
      if (oldSerial !== newSerial) {
        changes['serialNumber'] = { from: oldSerial || 'None', to: newSerial || 'None' };
      }
      if (oldStatus !== newStatus) {
        changes['status'] = { from: oldStatus, to: newStatus };
      }
      if (oldLocation !== newLocation) {
        changes['location'] = { from: oldLocation, to: newLocation };
      }
      if (oldCategory !== newCategory) {
        changes['category'] = { from: oldCategory, to: newCategory };
      }
      if (oldAssignee !== newAssignee) {
        changes['assignedUser'] = { from: oldAssignee, to: newAssignee };
      }
      if (oldNotes !== newNotes) {
        changes['notes'] = { from: oldNotes || 'Empty', to: newNotes || 'Empty' };
      }
      if (oldManufacturer !== newManufacturer) {
        changes['manufacturer'] = { from: oldManufacturer || 'None', to: newManufacturer || 'None' };
      }
      if (oldModel !== newModel) {
        changes['model'] = { from: oldModel || 'None', to: newModel || 'None' };
      }
      if (oldDeviceName !== newDeviceName) {
        changes['deviceName'] = { from: oldDeviceName || 'None', to: newDeviceName || 'None' };
      }
      if (oldChargerIncluded !== newChargerIncluded) {
        changes['chargerIncluded'] = { from: oldChargerIncluded ? 'Yes' : 'No', to: newChargerIncluded ? 'Yes' : 'No' };
      }
      if (oldAccessories !== newAccessories) {
        changes['accessories'] = { from: oldAccessories || 'None', to: newAccessories || 'None' };
      }
      if (oldImageUrl !== newImageUrl) {
        const imageLabel = (url: string) => url
          ? (url.startsWith('data:') ? 'Inline image' : (url.split('/').pop() || 'Image'))
          : 'None';
        changes['imageUrl'] = { from: imageLabel(oldImageUrl), to: imageLabel(newImageUrl) };
      }

      const assignmentEvents: LogActivityDto[] = [];
      if (isAssigneeChanging) {
        delete changes['assignedUser'];
        delete changes['status'];
        const oldAssigneeName = asset.assignedUser?.name || oldAssigneeId || 'Stock';
        if (oldAssigneeId) {
          assignmentEvents.push({
            action: 'asset_returned',
            message: `Asset "${fresh.name}" was returned by ${oldAssigneeName}`,
            entityId: id,
            entityName: fresh.name,
            secondaryId: oldAssigneeId,
            secondaryName: asset.assignedUser?.name,
            meta: {
              assignmentId: returnedAssignmentId,
              serialNumber: fresh.serialNumber,
              assignedUser: 'Stock',
            },
          });
        }
        if (newAssigneeId) {
          const newAssigneeName = fresh.assignedUser?.name || newAssigneeId;
          assignmentEvents.push({
            action: 'asset_assigned',
            message: `Asset "${fresh.name}" was assigned to ${newAssigneeName}`,
            entityId: id,
            entityName: fresh.name,
            secondaryId: newAssigneeId,
            secondaryName: fresh.assignedUser?.name,
            meta: {
              assignmentId: createdAssignmentId,
              serialNumber: fresh.serialNumber,
              assignedUser: newAssigneeName,
            },
          });
        }
      }

      return { fresh, changes, assignmentEvents };
    });

    if (Object.keys(changes).length > 0) {
      await this.activityLogs.log({
        action: 'asset_updated',
        message: `Asset "${fresh.name}" was updated`,
        entityId: id,
        entityName: fresh.name,
        meta: {
          serialNumber: fresh.serialNumber,
          assignedUser: fresh.assignedUser?.name || 'Stock',
          changes,
        },
      });
    }
    for (const event of assignmentEvents) {
      await this.activityLogs.log(event);
    }

    await this.invalidateCache();
    return fresh;
  }

  async bulkUpdate(ids: string[], updateAssetDto: UpdateAssetDto) {
    const results = {
      updated: 0,
      errors: [] as string[],
    };

    for (const id of ids) {
      try {
        await this.update(id, updateAssetDto);
        results.updated++;
      } catch (err) {
        results.errors.push(`Error updating ${id}: ${err.message}`);
      }
    }

    await this.activityLogs.log({
      action: 'asset_bulk_updated',
      message: `${results.updated} assets updated`,
      meta: { updated: results.updated, errorCount: results.errors.length },
    });
    await this.invalidateCache();
    return results;
  }

  async remove(id: string, force: boolean = false): Promise<void> {
    const asset = await this.assetsRepository.findOne({
      where: { id },
      relations: ['assignedUser']
    });
    
    if (!asset) {
      throw new NotFoundException(`Asset with ID ${id} not found`);
    }

    if (asset.assignedUserId && !force) {
      throw new ConflictException(`Asset is currently assigned to ${asset.assignedUser?.name}. Unassign it first or use force delete.`);
    }

    await this.assetsRepository.manager.transaction(async (transactionalEntityManager) => {
      await transactionalEntityManager.delete(AssetAttachment, { assetId: id });
      await transactionalEntityManager.delete(Assignment, { assetId: id });
      await transactionalEntityManager.update(Asset, id, { assignedUserId: null });
      await transactionalEntityManager.delete(Asset, id);
    });

    // Log after successful delete
    await this.activityLogs.log({
      action: 'asset_deleted',
      message: `Asset "${asset.name}" was removed from inventory`,
      entityId: id,
      entityName: asset.name,
      meta: {
        serialNumber: asset.serialNumber,
        assignedUser: asset.assignedUser?.name || 'Stock',
      },
    });

    await this.invalidateCache();
  }

  async bulkRemove(ids: string[], force: boolean = false): Promise<{ count: number; errors: string[] }> {
    let count = 0;
    const errors: string[] = [];
    
    for (const id of ids) {
      try {
        await this.remove(id, force);
        count++;
      } catch (err) {
        errors.push(err.message);
      }
    }
    await this.invalidateCache();
    return { count, errors };
  }

  private async invalidateCache() {
    const keys = await this.redisService.keys('assets_list_*');
    for (const key of keys) {
      await this.redisService.del(key);
    }
  }
}
