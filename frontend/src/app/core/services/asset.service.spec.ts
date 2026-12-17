import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AssetService } from './asset.service';

describe('AssetService.getAssetBySerial', () => {
  let service: AssetService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AssetService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('requests the exact serial endpoint with a normalized code', async () => {
    const result = firstValueFrom(service.getAssetBySerial(' 2l4dnh2 '));
    const req = httpMock.expectOne('/api/assets/serial/2L4DNH2');
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, data: { id: 'a1', serialNumber: '2L4DNH2' } });
    expect((await result).id).toBe('a1');
  });

  it('propagates a 404 so the scanner can show not found', async () => {
    const result = firstValueFrom(service.getAssetBySerial('2L4')).catch(err => err);
    httpMock.expectOne('/api/assets/serial/2L4').flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    expect((await result).status).toBe(404);
  });
});
