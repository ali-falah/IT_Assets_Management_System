import { Controller, Delete, Get, Param, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { AttachmentsService } from './attachments.service';

@ApiTags('Asset Attachments')
@ApiBearerAuth()
@Controller('assets/:assetId/attachments')
@Roles('admin', 'technician', 'viewer')
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Get()
  @ApiOperation({ summary: 'List asset attachments' })
  findAll(@Param('assetId') assetId: string) {
    return this.attachmentsService.findAll(assetId);
  }

  @Post()
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Upload a document attachment (maximum 10 MB)' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  upload(
    @Param('assetId') assetId: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: any,
  ) {
    return this.attachmentsService.upload(assetId, file, req.user.userId);
  }

  @Get(':attachmentId/download')
  @ApiOperation({ summary: 'Download an asset attachment' })
  async download(@Param('assetId') assetId: string, @Param('attachmentId') attachmentId: string) {
    const { attachment, file } = await this.attachmentsService.download(assetId, attachmentId);
    return new StreamableFile(file.stream, {
      type: attachment.mimeType,
      disposition: `attachment; filename="${attachment.fileName.replace(/["\r\n]/g, '')}"`,
    });
  }

  @Delete(':attachmentId')
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Delete an asset attachment' })
  remove(@Param('assetId') assetId: string, @Param('attachmentId') attachmentId: string) {
    return this.attachmentsService.remove(assetId, attachmentId);
  }
}
