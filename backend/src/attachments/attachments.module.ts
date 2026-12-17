import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';
import { Asset } from '../assets/entities/asset.entity';
import { AttachmentsController } from './attachments.controller';
import { AttachmentsService } from './attachments.service';
import { AssetAttachment } from './entities/asset-attachment.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AssetAttachment, Asset]), ActivityLogsModule],
  providers: [AttachmentsService],
  controllers: [AttachmentsController],
  exports: [AttachmentsService],
})
export class AttachmentsModule {}
