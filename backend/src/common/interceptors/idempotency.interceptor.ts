import { CallHandler, ConflictException, ExecutionContext, Injectable, NestInterceptor, ServiceUnavailableException } from '@nestjs/common';
import { Request } from 'express';
import { randomUUID } from 'crypto';
import { from, lastValueFrom, Observable } from 'rxjs';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly TTL_SECONDS = 24 * 60 * 60;
  private readonly LOCK_TTL_SECONDS = 5 * 60;

  constructor(private readonly redis: RedisService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request & { user?: { userId?: string } }>();
    const idempotencyKey = request.headers['idempotency-key'];
    if (request.method !== 'POST' || typeof idempotencyKey !== 'string' || !idempotencyKey || idempotencyKey.length > 128) {
      return next.handle();
    }

    const cacheKey = `idem_${request.user?.userId || 'anonymous'}_${request.method}_${request.url}_${idempotencyKey}`;
    return from(this.handleRequest(cacheKey, next));
  }

  private async handleRequest(cacheKey: string, next: CallHandler): Promise<unknown> {
    const cached = await this.readCache(cacheKey);
    if (cached !== null) return cached;

    const lockKey = `${cacheKey}_lock`;
    const lockToken = randomUUID();
    const acquired = await this.redis.setIfAbsent(lockKey, lockToken, this.LOCK_TTL_SECONDS);
    if (acquired === null) {
      throw new ServiceUnavailableException('Idempotency store is unavailable');
    }
    if (!acquired) {
      throw new ConflictException('A request with this idempotency key is already in progress');
    }

    try {
      const cachedAfterLock = await this.readCache(cacheKey);
      if (cachedAfterLock !== null) return cachedAfterLock;

      const value = await lastValueFrom(next.handle());
      if (value !== undefined) {
        try {
          await this.redis.set(cacheKey, JSON.stringify(value), this.TTL_SECONDS);
        } catch {
          // Streaming/binary responses are not idempotency-cacheable.
        }
      }
      return value;
    } finally {
      await this.redis.releaseLock(lockKey, lockToken);
    }
  }

  private async readCache(key: string): Promise<unknown | null> {
    const cached = await this.redis.get(key);
    if (cached === null) return null;
    try {
      return JSON.parse(cached);
    } catch {
      await this.redis.del(key);
      return null;
    }
  }
}
