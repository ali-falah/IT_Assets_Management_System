import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AssetsService } from '../assets/assets.service';
import { StatusesService } from '../statuses/statuses.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { Assignment } from './entities/assignment.entity';

@Injectable()
export class AssignmentsService {
  constructor(
    @InjectRepository(Assignment)
    private assignmentsRepository: Repository<Assignment>,
    private assetsService: AssetsService,
    private statusesService: StatusesService,
    private activityLogs: ActivityLogsService,
  ) {}

  async create(createAssignmentDto: CreateAssignmentDto): Promise<Assignment> {
    const assignedStatus = await this.statusesService.findBySlug('assigned');
    if (!assignedStatus) {
      throw new BadRequestException('System status "assigned" is not configured');
    }

    // AssetsService owns assignment history and status transitions. Calling it
    // first prevents an orphaned assignment when the asset update fails.
    await this.assetsService.update(createAssignmentDto.assetId, {
      statusId: assignedStatus.id,
      assignedUserId: createAssignmentDto.userId,
    });

    const assignment = await this.assignmentsRepository.findOne({
      where: {
        assetId: createAssignmentDto.assetId,
        userId: createAssignmentDto.userId,
        returnedAt: IsNull(),
      },
      order: { assignedAt: 'DESC' },
      relations: ['asset', 'user'],
    });
    if (!assignment) {
      throw new ConflictException('Assignment history could not be created');
    }

    assignment.assignedAt = createAssignmentDto.assignedAt ? new Date(createAssignmentDto.assignedAt) : new Date();
    if (createAssignmentDto.notes !== undefined) assignment.notes = createAssignmentDto.notes;
    const saved = await this.assignmentsRepository.save(assignment);

    await this.activityLogs.log({
      action: 'asset_assigned',
      message: `Asset "${saved.asset?.name || createAssignmentDto.assetId}" assigned to ${saved.user?.name || createAssignmentDto.userId}`,
      entityId: saved.assetId,
      entityName: saved.asset?.name,
      secondaryId: saved.userId,
      secondaryName: saved.user?.name,
      meta: { assignmentId: saved.id },
    });
    return saved;
  }

  async findAll(assetId?: string, limit = 1000): Promise<Assignment[]> {
    const pageSize = Math.min(Math.max(Number(limit) || 1000, 1), 1000);
    const query = this.assignmentsRepository.createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.user', 'user')
      .leftJoinAndSelect('assignment.asset', 'asset')
      .orderBy('assignment.createdAt', 'DESC')
      .take(pageSize);

    if (assetId) {
      query.andWhere('assignment.assetId = :assetId', { assetId });
    }

    return query.getMany();
  }

  async findOne(id: string): Promise<Assignment> {
    const assignment = await this.assignmentsRepository.findOne({
      where: { id },
      relations: ['user', 'asset'],
    });
    if (!assignment) {
      throw new NotFoundException(`Assignment with ID ${id} not found`);
    }
    return assignment;
  }

  async update(id: string, updateAssignmentDto: UpdateAssignmentDto): Promise<Assignment> {
    const assignment = await this.findOne(id);
    const wasReturned = !!assignment.returnedAt;
    Object.assign(assignment, updateAssignmentDto);

    if (updateAssignmentDto.returnedAt) {
      const availableStatus = await this.statusesService.findBySlug('available');
      if (!availableStatus) {
        throw new BadRequestException('System status "available" is not configured');
      }
      await this.assetsService.update(assignment.assetId, {
        statusId: availableStatus.id,
        assignedUserId: null,
      });
    }

    const updated = await this.assignmentsRepository.save(assignment);
    if (updateAssignmentDto.returnedAt && !wasReturned) {
      await this.activityLogs.log({
        action: 'asset_returned',
        message: `Asset "${updated.asset?.name || updated.assetId}" returned by ${updated.user?.name || updated.userId}`,
        entityId: updated.assetId,
        entityName: updated.asset?.name,
        secondaryId: updated.userId,
        secondaryName: updated.user?.name,
        meta: { assignmentId: updated.id },
      });
    }
    return updated;
  }

  async remove(id: string): Promise<void> {
    const assignment = await this.findOne(id);
    await this.assignmentsRepository.remove(assignment);
  }
}
