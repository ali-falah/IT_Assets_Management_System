import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Asset } from '../assets/entities/asset.entity';
import { Assignment } from '../assignments/entities/assignment.entity';
import { Status } from '../statuses/entities/status.entity';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Asset)
    private assetsRepo: Repository<Asset>,
    @InjectRepository(Assignment)
    private assignmentsRepo: Repository<Assignment>,
    @InjectRepository(Status)
    private statusesRepo: Repository<Status>,
  ) {}

  async getStats() {
    const total = await this.assetsRepo.count();

    const statuses = await this.statusesRepo.find({ order: { name: 'ASC' } });
    const statusCounts = await this.assetsRepo
      .createQueryBuilder('asset')
      .select('asset.statusId', 'statusId')
      .addSelect('COUNT(asset.id)', 'count')
      .groupBy('asset.statusId')
      .getRawMany<{ statusId: string; count: string }>();
    const countByStatus = new Map(statusCounts.map((row) => [row.statusId, Number(row.count)]));
    const byStatus = statuses.map((status) => ({
      id: status.id,
      name: status.name,
      colorClass: status.colorClass || 'bg-slate-100 text-slate-700',
      count: countByStatus.get(status.id) || 0,
    }));

    const byCategory = await this.assetsRepo
      .createQueryBuilder('asset')
      .leftJoin('asset.category', 'category')
      .select('category.name', 'categoryName')
      .addSelect('COUNT(asset.id)', 'count')
      .groupBy('category.name')
      .orderBy('count', 'DESC')
      .limit(8)
      .getRawMany();

    const recentAssignments = await this.assignmentsRepo.find({
      relations: ['asset', 'user'],
      order: { createdAt: 'DESC' },
      take: 5,
    });

    return {
      kpi: { total, byStatus },
      byCategory,
      recentActivity: recentAssignments.map((assignment) => ({
        type: 'assignment',
        message: `${assignment.asset?.name} assigned to ${assignment.user?.name ?? 'a user'}`,
        date: assignment.createdAt,
      })),
    };
  }
}
