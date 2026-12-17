import { BadRequestException, Body, Controller, Get, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StreamableFile } from '@nestjs/common';
import * as path from 'path';
import { Roles } from '../auth/decorators/roles.decorator';
import { FilesService } from './files.service';

const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const INLINE_MIME_TYPES = new Set(IMAGE_MIME_TYPES);

@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post('upload')
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Upload an image to private storage' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        folder: { type: 'string', default: 'misc' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file', {
    limits: {
      fileSize: Number(process.env.FILE_UPLOAD_MAX_BYTES || 5 * 1024 * 1024),
      files: 1,
    },
    fileFilter: (_req, file, callback) => {
      if (!IMAGE_MIME_TYPES.includes(file.mimetype)) {
        callback(new BadRequestException('Only JPEG, PNG, WebP, and GIF images are allowed'), false);
        return;
      }
      callback(null, true);
    },
  }))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('folder') folder: string,
  ) {
    const url = await this.filesService.uploadFile(file, folder);
    return { url };
  }

  @Get('content/*key')
  @ApiOperation({ summary: 'Download a private file through the authenticated API' })
  async download(@Param('key') key: string | string[]) {
    const objectKey = Array.isArray(key) ? key.join('/') : key;
    const { stream, stat } = await this.filesService.getObject(objectKey);
    const contentType = stat.metaData?.['content-type'] || 'application/octet-stream';
    const disposition = INLINE_MIME_TYPES.has(contentType) ? 'inline' : 'attachment';
    return new StreamableFile(stream, {
      type: contentType,
      disposition: `${disposition}; filename="${path.basename(objectKey)}"`,
    });
  }
}
