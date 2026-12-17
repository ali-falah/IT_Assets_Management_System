import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { IsNull, Repository } from 'typeorm';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { Asset } from '../assets/entities/asset.entity';
import { Assignment } from '../assignments/entities/assignment.entity';
import { Status } from '../statuses/entities/status.entity';
import { RedisService } from '../redis/redis.service';
import { UserRole } from '../user-roles/entities/user-role.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(UserRole)
    private rolesRepository: Repository<UserRole>,
    private activityLogs: ActivityLogsService,
    private redisService: RedisService,
  ) {}

  async create(createUserDto: CreateUserDto): Promise<User> {
    const email = createUserDto.email?.trim().toLowerCase() || null;
    if (email && await this.findByEmail(email)) {
      throw new ConflictException('User with this email already exists');
    }

    let passwordHash: string | null = null;
    if (createUserDto.password) {
      passwordHash = await bcrypt.hash(createUserDto.password, 10);
    }

    const roleId = await this.resolveRoleId(createUserDto, passwordHash ? 'viewer' : 'employee');
    const user = this.usersRepository.create({
      name: createUserDto.name.trim(),
      email: email || undefined,
      passwordHash: passwordHash || undefined,
      roleId,
      isActive: true,
      employeeId: createUserDto.employeeId?.trim() || null,
      department: createUserDto.department?.trim() || null,
    });
    const saved = await this.usersRepository.save(user);

    await this.activityLogs.log({
      action: 'user_created',
      message: `User "${saved.name}" was added to the system`,
      entityId: saved.id,
      entityName: saved.name,
    });

    return this.withoutPassword(saved);
  }

  async findAll(limit = 1000): Promise<User[]> {
    const pageSize = Math.min(Math.max(Number(limit) || 1000, 1), 1000);
    return this.usersRepository.find({ relations: ['role', 'assets'], take: pageSize });
  }

  async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: { id },
      relations: ['role', 'assets', 'assets.category', 'assets.status', 'assignments', 'assignments.asset'],
    });
    if (!user) throw new NotFoundException(`User with ID ${id} not found`);

    if (user.assignments) {
      user.assignments.sort((a, b) => b.assignedAt.getTime() - a.assignedAt.getTime());
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    if (!email) return null;
    return this.usersRepository.findOne({ where: { email: email.toLowerCase() }, relations: ['role'] });
  }

  async findByName(name: string): Promise<User | null> {
    if (!name) return null;
    return this.usersRepository.findOne({ where: { name }, relations: ['role'] });
  }

  async findByEmailWithPassword(email: string): Promise<User | null> {
    if (!email) return null;
    return this.usersRepository.findOne({
      where: { email: email.toLowerCase() },
      relations: ['role'],
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        isActive: true,
        roleId: true,
      },
    });
  }

  async findByNameWithPassword(name: string): Promise<User | null> {
    if (!name) return null;
    return this.usersRepository.findOne({
      where: { name },
      relations: ['role'],
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        isActive: true,
        roleId: true,
      },
    });
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    const user = await this.findById(id);
    const changes: Record<string, { from: string; to: string }> = {};
    const oldName = user.name;
    const oldEmail = user.email || '';
    const oldRoleId = user.roleId;
    const oldRoleName = user.role?.name || user.roleId || '';
    const oldIsActive = user.isActive;
    const oldEmployeeId = user.employeeId || '';
    const oldDepartment = user.department || '';

    let email = user.email;
    if (updateUserDto.email !== undefined) {
      email = updateUserDto.email?.trim().toLowerCase() || null;
      if (email && email !== user.email && await this.findByEmail(email)) {
        throw new ConflictException('Email already in use');
      }
      if ((email || '') !== oldEmail) {
        changes['email'] = { from: oldEmail || 'None', to: email || 'None' };
      }
    }

    let roleId = user.roleId;
    if (updateUserDto.role !== undefined || updateUserDto.roleId !== undefined) {
      roleId = await this.resolveRoleId(updateUserDto);
    }

    const isActive = updateUserDto.isActive ?? user.isActive;
    if (isActive !== oldIsActive) {
      changes['isActive'] = { from: String(oldIsActive), to: String(isActive) };
    }

    if (user.role?.name === 'admin' && (isActive === false || roleId !== user.roleId)) {
      await this.assertNotLastAdmin(user.id);
    }

    if (updateUserDto.password) {
      const salt = await bcrypt.genSalt(10);
      user.passwordHash = await bcrypt.hash(updateUserDto.password, salt);
      changes['password'] = { from: 'Previous', to: 'Updated' };
    }

    user.name = updateUserDto.name?.trim() || user.name;
    if (updateUserDto.name !== undefined && updateUserDto.name.trim() !== oldName) {
      changes['name'] = { from: oldName || 'None', to: user.name || 'None' };
    }
    user.email = email;
    user.roleId = roleId;
    if (roleId !== oldRoleId) {
      const newRole = await this.rolesRepository.findOne({ where: { id: roleId } });
      changes['role'] = { from: oldRoleName || 'None', to: newRole?.name || roleId };
    }
    user.isActive = isActive;
    if (updateUserDto.employeeId !== undefined) {
      const employeeId = updateUserDto.employeeId?.trim() || '';
      user.employeeId = employeeId || null;
      if (employeeId !== oldEmployeeId) {
        changes['employeeId'] = { from: oldEmployeeId || 'None', to: employeeId || 'None' };
      }
    }
    if (updateUserDto.department !== undefined) {
      const department = updateUserDto.department?.trim() || '';
      user.department = department || null;
      if (department !== oldDepartment) {
        changes['department'] = { from: oldDepartment || 'None', to: department || 'None' };
      }
    }
    const saved = await this.usersRepository.save(user);
    const changedFields = Object.keys(changes);

    if (changedFields.length > 0) {
      if (!saved.isActive || changedFields.includes('role') || changedFields.includes('password')) {
        await this.redisService.set(`bl_user_${saved.id}`, 'true', 30 * 24 * 60 * 60);
      } else if (changedFields.includes('isActive')) {
        await this.redisService.del(`bl_user_${saved.id}`);
      }

      await this.activityLogs.log({
        action: 'user_updated',
        message: `User "${saved.name}" was updated`,
        entityId: saved.id,
        entityName: saved.name,
        meta: { fields: changedFields, changes },
      });
    }

    return this.withoutPassword(saved);
  }

  async updateRole(id: string, roleId: string): Promise<User> {
    return this.update(id, { roleId });
  }

  async changePassword(id: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.usersRepository.findOne({
      where: { id },
      select: { id: true, name: true, passwordHash: true },
    });
    if (!user || !user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new ForbiddenException('Current password is incorrect');
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      throw new BadRequestException('New password must be different from the current password');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await this.usersRepository.save(user);
    await this.redisService.set(`bl_user_${user.id}`, 'true', 30 * 24 * 60 * 60);
    await this.activityLogs.log({
      action: 'user_updated',
      message: `User "${user.name}" changed their password`,
      entityId: user.id,
      entityName: user.name,
      meta: {
        fields: ['password'],
        changes: { password: { from: 'Previous', to: 'Updated' } },
      },
    });
  }

  async count(): Promise<number> {
    return this.usersRepository.count();
  }

  async bulkImportEmployees(names: string[]): Promise<{ imported: number; skipped: number; errors: string[] }> {
    const employeeRole = await this.rolesRepository.findOne({ where: { name: 'employee' } });
    if (!employeeRole) {
      throw new BadRequestException('Employee role not found. Run the role/status seed migration first.');
    }

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];
    const dummyHash = await bcrypt.hash(Math.random().toString(36), 10);

    for (const name of names) {
      const trimmedName = name.trim();
      if (!trimmedName) continue;

      try {
        const existingByName = await this.usersRepository.findOne({ where: { name: trimmedName } });
        if (existingByName) {
          skipped++;
          continue;
        }

        const sanitized = trimmedName.toLowerCase().replace(/[^a-z0-9]/g, '.');
        const email = `${sanitized}.${Math.floor(Math.random() * 1000)}@employee.internal`;
        const user = this.usersRepository.create({
          name: trimmedName,
          email,
          passwordHash: dummyHash,
          roleId: employeeRole.id,
          isActive: true,
        });
        await this.usersRepository.save(user);
        imported++;
      } catch (error) {
        errors.push(`Error importing ${trimmedName}: ${(error as Error).message}`);
      }
    }

    await this.activityLogs.log({
      action: 'user_imported',
      message: `${imported} employees imported (${skipped} skipped)`,
      meta: { imported, skipped, errorCount: errors.length },
    });

    return { imported, skipped, errors };
  }

  async remove(id: string, requestingUserId?: string, force: boolean = false): Promise<void> {
    const user = await this.usersRepository.findOne({ where: { id }, relations: ['role', 'assets'] });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    if (user.email === 'admin@test.com') {
      throw new ForbiddenException('The system administrator account (admin@test.com) cannot be deleted.');
    }
    if (id === requestingUserId) {
      throw new ForbiddenException('You cannot delete your own account while logged in.');
    }
    if (user.isActive && user.role?.name === 'admin') {
      await this.assertNotLastAdmin(user.id);
    }
    if (user.assets?.length && !force) {
      throw new ConflictException(`${user.name} has ${user.assets.length} assets assigned. Unassign them first or use force delete.`);
    }

    await this.usersRepository.manager.transaction(async (manager) => {
      const assets = await manager.find(Asset, { where: { assignedUserId: id } });
      if (assets.length > 0) {
        const stockStatus = await manager.findOne(Status, {
          where: [{ slug: 'available' }, { name: 'Stock' }, { name: 'Available' }],
        });
        if (!stockStatus) {
          throw new BadRequestException('Available status not found; cannot unassign assets during user deletion.');
        }
        await manager.update(Asset, { assignedUserId: id }, {
          assignedUserId: null,
          statusId: stockStatus.id,
          lastTransactionDate: new Date(),
        });
        await manager.update(Assignment, { userId: id, returnedAt: IsNull() }, { returnedAt: new Date() });
      }

      await manager.delete(Assignment, { userId: id });
      await manager.delete(User, id);
    });

    await this.activityLogs.log({
      action: 'user_deleted',
      message: `User "${user.name}" was removed from the system`,
      entityId: id,
      entityName: user.name,
      meta: { forced: force },
    });
  }

  async bulkRemove(ids: string[], requestingUserId?: string, force: boolean = false): Promise<{ count: number; errors: string[] }> {
    let count = 0;
    const errors: string[] = [];
    for (const id of ids) {
      try {
        await this.remove(id, requestingUserId, force);
        count++;
      } catch (error) {
        errors.push((error as Error).message);
      }
    }
    return { count, errors };
  }

  private async resolveRoleId(dto: CreateUserDto | UpdateUserDto, defaultRole?: string): Promise<string> {
    let roleId = dto.roleId;
    if (dto.role) {
      const role = await this.rolesRepository.findOne({ where: { name: dto.role.trim() } });
      if (!role) throw new BadRequestException(`Role "${dto.role}" not found`);
      if (roleId && roleId !== role.id) throw new BadRequestException('role and roleId refer to different roles');
      roleId = role.id;
    }
    if (!roleId && defaultRole) {
      const role = await this.rolesRepository.findOne({ where: { name: defaultRole } });
      roleId = role?.id;
    }
    if (!roleId) throw new BadRequestException('A valid role is required');
    const role = await this.rolesRepository.findOne({ where: { id: roleId } });
    if (!role) throw new BadRequestException('Selected role not found');
    return role.id;
  }

  private async assertNotLastAdmin(excludingUserId: string): Promise<void> {
    const activeAdmins = await this.usersRepository.createQueryBuilder('user')
      .innerJoin('user.role', 'role')
      .where('user.isActive = :isActive', { isActive: true })
      .andWhere('role.name = :roleName', { roleName: 'admin' })
      .andWhere('user.id != :excludingUserId', { excludingUserId })
      .getCount();
    if (activeAdmins === 0) {
      throw new ForbiddenException('At least one active administrator must remain');
    }
  }

  private withoutPassword(user: User): User {
    const { passwordHash: _passwordHash, ...safe } = user;
    return safe as User;
  }
}
