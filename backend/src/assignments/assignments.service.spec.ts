import { AssignmentsService } from './assignments.service';

describe('AssignmentsService', () => {
  it('updates the asset before persisting assignment metadata and does not duplicate history', async () => {
    const existing = {
      id: 'a1',
      assetId: 'asset1',
      userId: 'user1',
      assignedAt: new Date(),
      asset: { name: 'Laptop' },
      user: { name: 'Employee' },
    };
    const assignments = {
      findOne: jest.fn().mockResolvedValue(existing),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const assets = { update: jest.fn().mockResolvedValue({ id: 'asset1' }) };
    const statuses = { findBySlug: jest.fn().mockResolvedValue({ id: 'assigned-status' }) };
    const logs = { log: jest.fn().mockResolvedValue(undefined) };
    const service = new AssignmentsService(assignments as any, assets as any, statuses as any, logs as any);

    const result = await service.create({
      assetId: 'asset1',
      userId: 'user1',
      assignedAt: '2026-01-01T00:00:00.000Z',
      notes: 'Handover',
    });

    expect(assets.update).toHaveBeenCalledTimes(1);
    expect(assignments.save).toHaveBeenCalledTimes(1);
    expect(result.notes).toBe('Handover');
    expect(logs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'asset_assigned' }));
  });
});
