import { ConflictException } from '@nestjs/common';
import { firstValueFrom, of, throwError } from 'rxjs';
import { IdempotencyInterceptor } from './idempotency.interceptor';

describe('IdempotencyInterceptor', () => {
  function setup() {
    const redis = {
      get: jest.fn().mockResolvedValue(null),
      setIfAbsent: jest.fn().mockResolvedValue(true),
      set: jest.fn().mockResolvedValue(undefined),
      releaseLock: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
    };
    const request = {
      method: 'POST',
      url: '/assets',
      headers: { 'idempotency-key': 'request-1' },
      user: { userId: 'user-1' },
    };
    const context = { switchToHttp: () => ({ getRequest: () => request }) } as any;
    const interceptor = new IdempotencyInterceptor(redis as any);
    return { redis, context, interceptor };
  }

  it('acquires an atomic lock, caches the result, and releases the lock', async () => {
    const { redis, context, interceptor } = setup();
    const next = { handle: jest.fn().mockReturnValue(of({ id: 'asset-1' })) };

    await expect(firstValueFrom(interceptor.intercept(context, next as any))).resolves.toEqual({ id: 'asset-1' });
    expect(redis.setIfAbsent).toHaveBeenCalledWith(expect.stringContaining('_lock'), expect.any(String), 300);
    expect(redis.set).toHaveBeenCalledWith(expect.any(String), JSON.stringify({ id: 'asset-1' }), 86400);
    expect(redis.releaseLock).toHaveBeenCalledWith(expect.stringContaining('_lock'), expect.any(String));
  });

  it('rejects a concurrent replay instead of executing the handler again', async () => {
    const { redis, context, interceptor } = setup();
    redis.setIfAbsent.mockResolvedValue(false);
    const next = { handle: jest.fn() };

    await expect(firstValueFrom(interceptor.intercept(context, next as any))).rejects.toBeInstanceOf(ConflictException);
    expect(next.handle).not.toHaveBeenCalled();
  });

  it('releases the lock when the handler fails', async () => {
    const { redis, context, interceptor } = setup();
    const next = { handle: jest.fn().mockReturnValue(throwError(() => new Error('failed'))) };

    await expect(firstValueFrom(interceptor.intercept(context, next as any))).rejects.toThrow('failed');
    expect(redis.releaseLock).toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('returns a cached response without executing the handler', async () => {
    const { redis, context, interceptor } = setup();
    redis.get.mockResolvedValue(JSON.stringify({ id: 'cached' }));
    const next = { handle: jest.fn() };

    await expect(firstValueFrom(interceptor.intercept(context, next as any))).resolves.toEqual({ id: 'cached' });
    expect(next.handle).not.toHaveBeenCalled();
    expect(redis.setIfAbsent).not.toHaveBeenCalled();
  });
});
