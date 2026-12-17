jest.mock('minio', () => ({ Client: jest.fn() }));

import { Readable } from 'stream';
import { FilesController } from './files.controller';

describe('FilesController', () => {
  it('joins Express 5 wildcard key segments before download', async () => {
    const filesService = {
      getObject: jest.fn().mockResolvedValue({
        stream: Readable.from('document'),
        stat: { metaData: { 'content-type': 'application/pdf' } },
      }),
    };
    const controller = new FilesController(filesService as any);

    await controller.download(['assets', 'asset-1', 'document.pdf']);

    expect(filesService.getObject).toHaveBeenCalledWith('assets/asset-1/document.pdf');
  });
});
