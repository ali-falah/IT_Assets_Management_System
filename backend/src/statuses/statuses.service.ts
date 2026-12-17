import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Asset } from '../assets/entities/asset.entity';
import { CreateStatusDto } from './dto/create-status.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { Status } from './entities/status.entity';

@Injectable()
export class StatusesService {
  constructor(
    @InjectRepository(Status)
    private statusesRepository: Repository<Status>,
    @InjectRepository(Asset)
    private assetsRepository: Repository<Asset>,
  ) {}

  async create(createStatusDto: CreateStatusDto): Promise<Status> {
    const existing = await this.statusesRepository.findOne({
      where: [{ name: createStatusDto.name }, { slug: createStatusDto.slug }],
    });
    if (existing) throw new ConflictException('Status with this name or slug already exists');
    const status = this.statusesRepository.create(createStatusDto);
    return this.statusesRepository.save(status);
  }

  findAll(): Promise<Status[]> {
    return this.statusesRepository.find({ order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<Status> {
    const status = await this.statusesRepository.findOneBy({ id });
    if (!status) {
      throw new NotFoundException(`Status with ID ${id} not found`);
    }
    return status;
  }

  async findByName(name: string): Promise<Status | null> {
    return this.statusesRepository.findOneBy({ name });
  }

  async findBySlug(slug: string): Promise<Status | null> {
    return this.statusesRepository.findOneBy({ slug });
  }

  async update(id: string, updateStatusDto: UpdateStatusDto): Promise<Status> {
    const status = await this.findOne(id);
    
    // Optional: protect system statuses from renaming
    if (status.isSystem && updateStatusDto.name && status.name !== updateStatusDto.name) {
      throw new BadRequestException(`Cannot rename system status`);
    }
    if (status.isSystem && updateStatusDto.slug && status.slug !== updateStatusDto.slug) {
      throw new BadRequestException(`Cannot change a system status slug`);
    }
    if ((updateStatusDto.name && updateStatusDto.name !== status.name) ||
        (updateStatusDto.slug && updateStatusDto.slug !== status.slug)) {
      const existing = await this.statusesRepository.findOne({
        where: [{ name: updateStatusDto.name || status.name }, { slug: updateStatusDto.slug || status.slug }],
      });
      if (existing && existing.id !== status.id) throw new ConflictException('Status with this name or slug already exists');
    }

    Object.assign(status, updateStatusDto);
    return this.statusesRepository.save(status);
  }

  async remove(id: string): Promise<void> {
    const status = await this.findOne(id);
    if (status.isSystem) {
      throw new BadRequestException(`Cannot delete system status`);
    }
    const count = await this.assetsRepository.count({ where: { statusId: id } });
    if (count > 0) {
      throw new ConflictException(`Status "${status.name}" is used by ${count} assets`);
    }
    await this.statusesRepository.remove(status);
  }
}
