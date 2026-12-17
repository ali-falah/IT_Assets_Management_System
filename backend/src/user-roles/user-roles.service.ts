import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { UserRole } from './entities/user-role.entity';

@Injectable()
export class UserRolesService {
  constructor(
    @InjectRepository(UserRole)
    private readonly repo: Repository<UserRole>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  findAll(): Promise<UserRole[]> {
    return this.repo.find({ order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<UserRole> {
    const role = await this.repo.findOne({ where: { id } });
    if (!role) throw new NotFoundException(`Role ${id} not found`);
    return role;
  }

  async create(data: Partial<UserRole>): Promise<UserRole> {
    if (data.name && await this.repo.findOne({ where: { name: data.name } })) {
      throw new ConflictException('Role with this name already exists');
    }
    const role = this.repo.create(data);
    return this.repo.save(role);
  }

  async update(id: string, data: Partial<UserRole>): Promise<UserRole> {
    const role = await this.findOne(id);
    if (data.name !== undefined && data.name !== role.name && ['admin', 'technician', 'viewer', 'employee'].includes(role.name)) {
      throw new BadRequestException(`System role "${role.name}" cannot be renamed`);
    }
    if (data.name !== undefined && data.name !== role.name && await this.repo.findOne({ where: { name: data.name } })) {
      throw new ConflictException('Role with this name already exists');
    }
    await this.repo.update(id, data);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const role = await this.findOne(id);
    if (['admin', 'technician', 'viewer', 'employee'].includes(role.name)) {
      throw new BadRequestException(`System role "${role.name}" cannot be deleted`);
    }
    const count = await this.usersRepository.count({ where: { roleId: id } });
    if (count > 0) {
      throw new ConflictException(`Role is assigned to ${count} users`);
    }
    await this.repo.delete(id);
  }
}
