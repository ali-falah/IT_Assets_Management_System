import { AssetsService } from './assets.service';

describe('AssetsService', () => {
  function createService(repo: any) {
    return new AssetsService(
      repo,
      { get: jest.fn().mockResolvedValue(null), set: jest.fn().mockResolvedValue(undefined), keys: jest.fn().mockResolvedValue([]) } as any,
      {} as any,
      {} as any,
      {} as any,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
    );
  }

  it('caps asset page size at 1000', async () => {
    const qb: any = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    const repo = { createQueryBuilder: jest.fn().mockReturnValue(qb) };
    const service = createService(repo);

    const result = await service.findAll({ limit: '10000' });

    expect(result.limit).toBe(1000);
    expect(qb.take).toHaveBeenCalledWith(1000);
  });

  it('normalizes serial lookup to uppercase', async () => {
    const repo = { findOne: jest.fn().mockResolvedValue({ id: 'a1', serialNumber: 'ABC-1' }) };
    const service = createService(repo);

    await expect(service.findBySerial(' abc-1 ')).resolves.toMatchObject({ serialNumber: 'ABC-1' });
    expect(repo.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { serialNumber: 'ABC-1' },
    }));
  });

  it('blocks direct transfer of an assigned laptop', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'a1',
        name: 'Laptop',
        serialNumber: 'ABC-1',
        category: { name: 'Laptops' },
        assignedUserId: 'user1',
      }),
    };
    const service = createService(repo);

    await expect(service.update('a1', { assignedUserId: 'user2' })).rejects.toThrow(/returned to stock/);
  });
});
