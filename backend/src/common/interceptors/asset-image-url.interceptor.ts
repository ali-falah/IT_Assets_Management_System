import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { FilesService } from '../../files/files.service';

@Injectable()
export class AssetImageUrlInterceptor implements NestInterceptor {
  constructor(private readonly filesService: FilesService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => this.normalize(data)));
  }

  private normalize(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.normalize(item));
    }
    if (!value || typeof value !== 'object' || value instanceof Date || Buffer.isBuffer(value)) {
      return value;
    }
    if (typeof (value as { pipe?: unknown }).pipe === 'function') {
      return value;
    }
    if (Object.prototype.hasOwnProperty.call(value, 'imageUrl')) {
      const imageUrl = (value as { imageUrl?: unknown }).imageUrl;
      if (typeof imageUrl === 'string') {
        (value as { imageUrl?: unknown }).imageUrl = this.filesService.toProxyUrl(imageUrl);
      }
      return value;
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      return value;
    }
    for (const [key, item] of Object.entries(value)) {
      (value as Record<string, unknown>)[key] = this.normalize(item);
    }
    return value;
  }
}
