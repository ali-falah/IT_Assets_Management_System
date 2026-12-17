import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as Minio from 'minio';
import * as path from 'path';
import { Readable } from 'stream';

export interface UploadOptions {
  maxSize: number;
  allowedMimeTypes?: readonly string[];
}

@Injectable()
export class FilesService implements OnModuleInit {
  private minioClient: Minio.Client;
  private bucketName: string;
  private readonly logger = new Logger(FilesService.name);

  constructor(private configService: ConfigService) {
    this.bucketName = this.configService.get<string>('MINIO_BUCKET', 'it-assets');
    this.minioClient = new Minio.Client({
      endPoint: this.configService.get<string>('MINIO_ENDPOINT', 'localhost'),
      port: Number(this.configService.get<string>('MINIO_PORT') || 9000),
      useSSL: this.configService.get<string>('MINIO_USE_SSL') === 'true',
      accessKey: this.configService.get<string>('MINIO_ACCESS_KEY', 'minioadmin'),
      secretKey: this.configService.get<string>('MINIO_SECRET_KEY', 'minioadmin'),
    });
  }

  async onModuleInit() {
    try {
      const exists = await this.minioClient.bucketExists(this.bucketName);
      if (!exists) {
        await this.minioClient.makeBucket(this.bucketName, 'us-east-1');
      }
      await this.minioClient.setBucketPolicy(this.bucketName, JSON.stringify({
        Version: '2012-10-17',
        Statement: [],
      }));
      this.logger.log(`Bucket ${this.bucketName} is private.`);
    } catch (error) {
      this.logger.error('Error initializing private MinIO bucket', error);
    }
  }

  async uploadFile(file: Express.Multer.File, folder: string = 'misc'): Promise<string> {
    const maxSize = Number(this.configService.get<string>('FILE_UPLOAD_MAX_BYTES') || 5 * 1024 * 1024);
    const key = await this.uploadObject(file, folder, {
      maxSize,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    });
    return `/files/content/${key}`;
  }

  async uploadObject(file: Express.Multer.File, folder: string, options: UploadOptions): Promise<string> {
    if (!file || !file.buffer || file.size <= 0) {
      throw new BadRequestException('A non-empty file is required');
    }
    if (file.size > options.maxSize) {
      throw new BadRequestException(`File exceeds the ${Math.floor(options.maxSize / (1024 * 1024))} MB limit`);
    }
    if (options.allowedMimeTypes && !options.allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Unsupported file type');
    }

    const objectKey = this.buildObjectKey(folder, file.originalname);
    await this.minioClient.putObject(this.bucketName, objectKey, file.buffer, file.size, {
      'Content-Type': file.mimetype || 'application/octet-stream',
    });
    return objectKey;
  }

  async putBuffer(buffer: Buffer, folder: string, originalName: string, contentType: string): Promise<string> {
    const objectKey = this.buildObjectKey(folder, originalName);
    await this.minioClient.putObject(this.bucketName, objectKey, buffer, buffer.length, {
      'Content-Type': contentType,
    });
    return objectKey;
  }

  async getObjectBuffer(objectKey: string): Promise<Buffer> {
    const { stream } = await this.getObject(objectKey);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async getObject(objectKey: string): Promise<{ stream: Readable; stat: Minio.BucketItemStat }> {
    const key = this.validateObjectKey(objectKey);
    const stat = await this.minioClient.statObject(this.bucketName, key);
    const stream = await this.minioClient.getObject(this.bucketName, key);
    return { stream, stat };
  }

  async removeObject(objectKey: string): Promise<void> {
    await this.minioClient.removeObject(this.bucketName, this.validateObjectKey(objectKey));
  }

  async getPresignedUrl(fileName: string): Promise<string> {
    return this.minioClient.presignedGetObject(this.bucketName, this.validateObjectKey(fileName), 24 * 60 * 60);
  }

  toProxyUrl(value: string): string {
    if (!value || value.startsWith('/files/content/')) return value;
    try {
      const parsed = new URL(value);
      const bucketPrefix = `/${this.bucketName}/`;
      if (parsed.hostname === this.configService.get<string>('MINIO_ENDPOINT', 'localhost') || parsed.pathname.startsWith(bucketPrefix)) {
        const key = parsed.pathname.slice(parsed.pathname.indexOf(bucketPrefix) + bucketPrefix.length);
        return `/files/content/${key}`;
      }
    } catch {
      return value;
    }
    return value;
  }

  private buildObjectKey(folder: string, originalName: string): string {
    const safeFolder = folder
      .split('/')
      .map((part) => part.replace(/[^a-zA-Z0-9_-]/g, '-'))
      .filter(Boolean)
      .join('/') || 'misc';
    const baseName = path.basename(originalName)
      .normalize('NFKD')
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/^\.+/, '')
      .slice(0, 120) || 'file';
    return `${safeFolder}/${randomUUID()}-${baseName}`;
  }

  private validateObjectKey(objectKey: string): string {
    const key = objectKey.replace(/^\/+/, '');
    if (!key || key.includes('\0') || key.includes('\\') || key.split('/').some((part) => part === '..' || part === '.')) {
      throw new BadRequestException('Invalid file key');
    }
    return key;
  }
}
