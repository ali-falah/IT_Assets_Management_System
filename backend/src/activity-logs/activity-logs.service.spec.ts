import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ActivityLogsQueryDto } from './activity-logs.service';

describe('ActivityLogsQueryDto', () => {
  it('accepts and transforms supported query parameters', async () => {
    const dto = plainToInstance(ActivityLogsQueryDto, {
      page: '2',
      limit: '50',
      category: 'assets',
      startDate: '2026-01-01',
      actorId: 'actor-1',
    });

    expect(dto.page).toBe(2);
    expect(dto.limit).toBe(50);
    await expect(validate(dto, { whitelist: true, forbidNonWhitelisted: true })).resolves.toEqual([]);
  });

  it('rejects unsupported query parameters and excessive limits', async () => {
    const dto = plainToInstance(ActivityLogsQueryDto, { limit: '1001', unexpected: 'value' });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });

    expect(errors.length).toBeGreaterThanOrEqual(2);
  });
});
