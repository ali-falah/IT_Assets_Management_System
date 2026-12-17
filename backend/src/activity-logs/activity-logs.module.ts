import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityContextService } from './activity-context';
import { ActivityLogsController } from './activity-logs.controller';
import { ActivityLogsService } from './activity-logs.service';
import { ActivityLog } from './entities/activity-log.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ActivityLog]), NotificationsModule],
  controllers: [ActivityLogsController],
  providers: [ActivityLogsService, ActivityContextService],
  exports: [ActivityLogsService, ActivityContextService],
})
export class ActivityLogsModule {}
