jest.mock('../files/files.service', () => ({ FilesService: class {} }));
jest.mock('../activity-logs/activity-logs.service', () => ({
  ActivityLogsService: class {},
}));
jest.mock('./document-pdf.service', () => ({ renderDeliveryPdf: jest.fn() }));

import { DocumentsService } from './documents.service';

describe('DocumentsService', () => {
  it('rejects generation for an unassigned asset', async () => {
    const templates = {};
    const documents = {};
    const assets = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'asset-1', assignedUserId: null }),
    };
    const users = {};
    const files = {};
    const activityLogs = {};

    const service = new DocumentsService(
      templates as any,
      documents as any,
      assets as any,
      users as any,
      files as any,
      activityLogs as any,
    );

    await expect(
      service.generate({ assetId: 'asset-1' }, 'user-1'),
    ).rejects.toMatchObject({
      status: 400,
      message:
        'Assign this asset to an employee before generating a delivery document',
    });
  });

  it('rejects generation when the asset belongs to a different employee', async () => {
    const templates = {};
    const documents = {};
    const assets = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'asset-1', assignedUserId: 'employee-1' }),
    };
    const users = {};
    const files = {};
    const activityLogs = {};

    const service = new DocumentsService(
      templates as any,
      documents as any,
      assets as any,
      users as any,
      files as any,
      activityLogs as any,
    );

    await expect(
      service.generate(
        { assetId: 'asset-1', employeeId: 'employee-2' },
        'user-1',
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: 'The asset is not assigned to this employee',
    });
  });
});
