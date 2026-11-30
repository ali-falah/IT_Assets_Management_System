import 'dotenv/config';
import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { AssetImageUrlInterceptor } from './common/interceptors/asset-image-url.interceptor';
import { ActivityContextInterceptor, ActivityContextService } from './activity-logs/activity-context';
import { FilesService } from './files/files.service';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor';
import { RedisService } from './redis/redis.service';

function getHttpsOptions(): { key: Buffer; cert: Buffer } | undefined {
  if (process.env.HTTPS_ENABLED !== 'true') return undefined;

  const keyPath = path.resolve(process.env.HTTPS_KEY_PATH || path.join(process.cwd(), 'secrets/key.pem'));
  const certPath = path.resolve(process.env.HTTPS_CERT_PATH || path.join(process.cwd(), 'secrets/cert.pem'));

  try {
    return {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('HTTPS is enabled but the certificate/key could not be read');
    }
    console.warn('HTTPS was requested but the certificate/key could not be read; starting with HTTP instead.');
    return undefined;
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { httpsOptions: getHttpsOptions() });
  app.enableShutdownHooks();

  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy) {
    app.getHttpAdapter().getInstance().set('trust proxy', /^\d+$/.test(trustProxy)
      ? Number(trustProxy)
      : trustProxy.split(',').map((proxy) => proxy.trim()).filter(Boolean));
  }

  // Increase payload limit for bulk imports
  const { json, urlencoded } = require('body-parser');
  app.use(json({ limit: '10mb' }));
  app.use(urlencoded({ limit: '10mb', extended: true }));

  app.use(helmet());

  const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:4200')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: allowedOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

  const filesService = app.get(FilesService);
  app.useGlobalInterceptors(
    new ActivityContextInterceptor(app.get(ActivityContextService)),
    new IdempotencyInterceptor(app.get(RedisService)),
    new TransformInterceptor(),
    new ClassSerializerInterceptor(app.get(Reflector), {}),
    new AssetImageUrlInterceptor(filesService),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  if (process.env.SWAGGER_ENABLED !== 'false' && process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('IT Asset Inventory API')
      .setDescription('The IT Asset Inventory Management System API description')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(Number(process.env.PORT || 3000));
}
bootstrap();
