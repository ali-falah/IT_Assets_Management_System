import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityActor, ActivityContextService } from './activity-context';
import { ActivityAction, ActivityLog } from './entities/activity-log.entity';

export interface LogActivityDto {
  action: ActivityAction;
  message: string;
  entityId?: string;
  entityName?: string;
  secondaryId?: string;
  secondaryName?: string;
  actorId?: string;
  actorName?: string;
  meta?: Record<string, any>;
}

export class ActivityLogsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  action?: string;

  @IsOptional()
  @IsIn(['all', 'assets', 'assignments', 'users', 'deletions'])
  category?: 'all' | 'assets' | 'assignments' | 'users' | 'deletions';

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  entityId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  actorId?: string;
}

export interface ActivityStats {
  totalCount: number;
  assetEventsCount: number;
  assignmentEventsCount: number;
  userEventsCount: number;
  last24hCount: number;
}

@Injectable()
export class ActivityLogsService {
  constructor(
    @InjectRepository(ActivityLog)
    private repo: Repository<ActivityLog>,
    private readonly notifications: NotificationsService,
    private readonly activityContext: ActivityContextService,
  ) {}

  async log(dto: LogActivityDto): Promise<void> {
    try {
      const actor = this.activityContext.get();
      const entry = this.repo.create({
        ...dto,
        actorId: dto.actorId ?? actor?.userId,
        actorName: dto.actorName ?? actor?.name,
      });
      await this.repo.save(entry);
      await this.notifications.notifyForActivity(dto, actor);
    } catch (err: any) {
      // Never let logging crash the main flow
      console.error('[ActivityLog] Failed to write log:', err?.message);
    }
  }

  async findAll(query: ActivityLogsQueryDto = {}): Promise<{ data: ActivityLog[]; total: number; page: number; limit: number }> {
    const limit = Math.min(Math.max(query.limit ? Number(query.limit) : 200, 1), 1000);
    const page = Math.max(query.page ? Number(query.page) : 1, 1);
    const skip = (page - 1) * limit;

    const qb = this.repo.createQueryBuilder('log')
      .where("log.action NOT LIKE 'maintenance_%'");

    if (query.search) {
      const search = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(log.message) LIKE :search OR LOWER(log.entityName) LIKE :search OR LOWER(log.secondaryName) LIKE :search OR LOWER(log.actorName) LIKE :search)',
        { search }
      );
    }

    if (query.action) {
      qb.andWhere('log.action = :action', { action: query.action });
    } else if (query.category) {
      if (query.category === 'assets') {
        qb.andWhere("log.action LIKE 'asset_%' AND log.action NOT IN ('asset_assigned', 'asset_returned')");
      } else if (query.category === 'assignments') {
        qb.andWhere("log.action IN ('asset_assigned', 'asset_returned')");
      } else if (query.category === 'users') {
        qb.andWhere("log.action LIKE 'user_%'");
      } else if (query.category === 'deletions') {
        qb.andWhere("log.action IN ('asset_deleted', 'user_deleted', 'document_deleted', 'document_signed_deleted', 'asset_attachment_deleted')");
      }
    }

    if (query.entityId) {
      qb.andWhere('log.entityId = :entityId', { entityId: query.entityId });
    }

    if (query.actorId) {
      qb.andWhere('log.actorId = :actorId', { actorId: query.actorId });
    }

    if (query.startDate) {
      qb.andWhere('log.createdAt >= :startDate', { startDate: new Date(query.startDate) });
    }

    if (query.endDate) {
      const end = new Date(query.endDate);
      end.setHours(23, 59, 59, 999);
      qb.andWhere('log.createdAt <= :endDate', { endDate: end });
    }

    qb.orderBy('log.createdAt', 'DESC');
    qb.skip(skip);
    qb.take(limit);

    const [data, total] = await qb.getManyAndCount();

    return { data, total, page, limit };
  }

  async getStats(): Promise<ActivityStats> {
    const base = () => this.repo.createQueryBuilder('log')
      .where("log.action NOT LIKE 'maintenance_%'");

    const logsTotalCount = await base().getCount();

    const assetEventsCount = await base()
      .andWhere("log.action LIKE 'asset_%' AND log.action NOT IN ('asset_assigned', 'asset_returned')")
      .getCount();

    const loggedAssignmentEvents = await base()
      .andWhere("log.action IN ('asset_assigned', 'asset_returned')")
      .getCount();

    const userEventsCount = await base()
      .andWhere("log.action LIKE 'user_%'")
      .getCount();

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const last24hCount = await base()
      .andWhere('log.createdAt >= :yesterday', { yesterday })
      .getCount();

    return {
      totalCount: logsTotalCount,
      assetEventsCount,
      assignmentEventsCount: loggedAssignmentEvents,
      userEventsCount,
      last24hCount,
    };
  }
}
