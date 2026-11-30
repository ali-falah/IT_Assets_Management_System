import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AssetAttachmentService, MAX_ATTACHMENT_SIZE } from './asset-attachment.service';

describe('AssetAttachmentService', () => {
  let service: AssetAttachmentService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AssetAttachmentService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('uses nested asset attachment routes for upload, download and delete', async () => {
    const file = new File(['document'], 'document.pdf', { type: 'application/pdf' });
    const upload = firstValueFrom(service.upload('asset-1', file));
    const uploadRequest = httpMock.expectOne('/api/assets/asset-1/attachments');
    expect(uploadRequest.request.method).toBe('POST');
    expect(uploadRequest.request.body instanceof FormData).toBeTrue();
    expect((uploadRequest.request.body as FormData).get('file')).toEqual(file);
    uploadRequest.flush({ id: 'attachment-1', assetId: 'asset-1', fileName: file.name });

    const download = firstValueFrom(service.download('asset-1', 'attachment-1'));
    httpMock.expectOne('/api/assets/asset-1/attachments/attachment-1/download').flush(new Blob(['document']));

    const remove = firstValueFrom(service.delete('asset-1', 'attachment-1'));
    httpMock.expectOne('/api/assets/asset-1/attachments/attachment-1').flush(null);

    await upload;
    await download;
    await remove;
  });

  it('rejects files larger than 10 MB before sending a request', async () => {
    const file = new File([new Uint8Array(MAX_ATTACHMENT_SIZE + 1)], 'large.pdf');
    await expectAsync(firstValueFrom(service.upload('asset-1', file))).toBeRejectedWithError('Attachments must be 10 MB or smaller.');
  });
});
