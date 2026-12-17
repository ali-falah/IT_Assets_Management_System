import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { Asset } from '../assets/entities/asset.entity';
import { FilesService } from '../files/files.service';
import { AssetAttachment } from './entities/asset-attachment.entity';

@Injectable()
export class AttachmentsService {
  constructor(
    @InjectRepository(AssetAttachment)
    private readonly attachmentsRepository: Repository<AssetAttachment>,
    @InjectRepository(Asset)
    private readonly assetsRepository: Repository<Asset>,
    private readonly filesService: FilesService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  async upload(assetId: string, file: Express.Multer.File, uploadedById: string): Promise<AssetAttachment> {
    const asset = await this.assetsRepository.findOne({ where: { id: assetId }, relations: ['assignedUser'] });
    if (!asset) throw new NotFoundException(`Asset with ID ${assetId} not found`);
    if (!file) throw new BadRequestException('A file is required');

    const objectKey = await this.filesService.uploadObject(file, `assets/${assetId}/attachments`, {
      maxSize: 10 * 1024 * 1024,
    });
    try {
      const attachment = await this.attachmentsRepository.save({
        assetId,
        fileName: file.originalname,
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size,
        objectKey,
        uploadedById,
      });
      await this.activityLogs.log({
        action: 'asset_attachment_added',
        message: `Attachment "${file.originalname}" was added to asset "${asset.name}"`,
        entityId: assetId,
        entityName: asset.name,
        meta: {
          attachmentId: attachment.id,
          fileName: file.originalname,
          serialNumber: asset.serialNumber,
          assignedUser: asset.assignedUser?.name || 'Stock',
        },
      });
      return attachment;
    } catch (error) {
      await this.filesService.removeObject(objectKey).catch(() => undefined);
      throw error;
    }
  }

  findAll(assetId: string): Promise<AssetAttachment[]> {
    return this.attachmentsRepository.find({
      where: { assetId },
      relations: ['uploadedBy'],
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(assetId: string, attachmentId: string): Promise<AssetAttachment> {
    const attachment = await this.attachmentsRepository.findOne({
      where: { id: attachmentId, assetId },
      relations: ['uploadedBy'],
    });
    if (!attachment) throw new NotFoundException(`Attachment with ID ${attachmentId} not found`);
    return attachment;
  }

  async remove(assetId: string, attachmentId: string): Promise<void> {
    const attachment = await this.findOne(assetId, attachmentId);
    const asset = await this.assetsRepository.findOne({ where: { id: assetId }, relations: ['assignedUser'] });
    await this.attachmentsRepository.remove(attachment);
    await this.filesService.removeObject(attachment.objectKey);
    await this.activityLogs.log({
      action: 'asset_attachment_deleted',
      message: `Attachment "${attachment.fileName}" was removed from asset "${asset?.name || assetId}"`,
      entityId: assetId,
      entityName: asset?.name,
      meta: {
        attachmentId: attachment.id,
        fileName: attachment.fileName,
        serialNumber: asset?.serialNumber,
        assignedUser: asset?.assignedUser?.name || 'Stock',
      },
    });
  }

  async download(assetId: string, attachmentId: string) {
    const attachment = await this.findOne(assetId, attachmentId);
    return {
      attachment,
      file: await this.filesService.getObject(attachment.objectKey),
    };
  }
}
