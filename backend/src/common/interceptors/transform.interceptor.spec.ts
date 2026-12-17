import { StreamableFile } from '@nestjs/common';
import { Readable } from 'stream';
import { firstValueFrom, of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor';

describe('TransformInterceptor', () => {
  it('does not wrap streaming file responses', async () => {
    const file = new StreamableFile(Readable.from(['test']));
    const interceptor = new TransformInterceptor();
    const context = {} as any;
    const next = { handle: () => of(file) } as any;

    const result = await firstValueFrom(interceptor.intercept(context, next));

    expect(result).toBe(file);
  });

  it('wraps regular JSON responses', async () => {
    const interceptor = new TransformInterceptor();
    const context = {} as any;
    const next = { handle: () => of({ id: '1' }) } as any;

    const result = await firstValueFrom(interceptor.intercept(context, next));

    expect(result).toMatchObject({ success: true, data: { id: '1' } });
  });
});
