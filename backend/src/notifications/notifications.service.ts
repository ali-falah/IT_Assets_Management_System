import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { LogActivityDto } from '../activity-logs/activity-logs.service';
import { ActivityActor } from '../activity-logs/activity-context';
import { User } from '../users/entities/user.entity';
import { Notification } from './entities/notification.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async notifyForActivity(activity: LogActivityDto, actor?: ActivityActor): Promise<void> {
    if (!['asset_', 'user_'].some((prefix) => activity.action.startsWith(prefix))) {
      return;
    }

    const query = this.usersRepository.createQueryBuilder('user')
      .innerJoin('user.role', 'role')
      .where('user.isActive = :isActive', { isActive: true })
      .andWhere('role.name IN (:...roles)', { roles: ['admin', 'technician'] });
    if (actor?.userId) {
      query.andWhere('user.id != :actorId', { actorId: actor.userId });
    }
    const recipients = await query.select(['user.id']).getMany();
    if (recipients.length === 0) return;

    const entityType = activity.action.startsWith('user_') ? 'user' : 'asset';
    await this.notificationsRepository.insert(recipients.map((recipient) => ({
      userId: recipient.id,
      type: activity.action,
      title: this.titleFor(activity.action),
      message: activity.message,
      entityType,
      entityId: activity.entityId || null,
      isRead: false,
    })));
  }

  async findAll(userId: string, query: { page?: number; limit?: number; unread?: boolean }) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 200);
    const qb = this.notificationsRepository.createQueryBuilder('notification')
      .where('notification.userId = :userId', { userId });
    if (query.unread) qb.andWhere('notification.isRead = :isRead', { isRead: false });
    qb.orderBy('notification.createdAt', 'DESC').skip((page - 1) * limit).take(limit);
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  unreadCount(userId: string): Promise<number> {
    return this.notificationsRepository.count({ where: { userId, isRead: false } });
  }

  async markRead(userId: string, notificationId: string): Promise<Notification> {
    const notification = await this.notificationsRepository.findOne({ where: { id: notificationId, userId } });
    if (!notification) throw new NotFoundException(`Notification with ID ${notificationId} not found`);
    if (!notification.isRead) {
      notification.isRead = true;
      notification.readAt = new Date();
      await this.notificationsRepository.save(notification);
    }
    return notification;
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.notificationsRepository.update(
      { userId, isRead: false },
      { isRead: true, readAt: new Date() },
    );
    return { updated: result.affected || 0 };
  }

  private titleFor(action: string): string {
    const titles: Record<string, string> = {
      asset_created: 'Asset added',
      asset_updated: 'Asset updated',
      asset_deleted: 'Asset deleted',
      asset_assigned: 'Asset assigned',
      asset_returned: 'Asset returned',
      asset_imported: 'Asset imported',
      asset_bulk_updated: 'Assets updated',
      user_created: 'User added',
      user_updated: 'User updated',
      user_imported: 'Users imported',
      user_deleted: 'User deleted',
    };
    return titles[action] || 'Inventory update';
  }
}
