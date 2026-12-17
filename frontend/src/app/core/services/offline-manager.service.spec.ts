import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { OfflineManagerService } from './offline-manager.service';
import { PlatformService } from './platform.service';

describe('OfflineManagerService', () => {
  let httpMock: HttpTestingController;
  let toastr: jasmine.SpyObj<ToastrService>;
  let platform: { isMobile: boolean };

  beforeEach(() => {
    localStorage.clear();
    toastr = jasmine.createSpyObj<ToastrService>('ToastrService', ['success', 'error', 'warning']);
    platform = { isMobile: false };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        OfflineManagerService,
        { provide: ToastrService, useValue: toastr },
        { provide: PlatformService, useValue: platform }
      ]
    });
  });

  afterEach(() => {
    httpMock?.verify();
    localStorage.clear();
  });

  it('purges legacy auth headers and sensitive queued bodies', () => {
    localStorage.setItem('offline_request_queue', JSON.stringify([
      { id: 'safe', url: '/api/assets/1', method: 'PATCH', body: { name: 'Laptop' }, headers: { Authorization: 'Bearer secret' }, timestamp: 1 },
      { id: 'login', url: '/api/auth/login', method: 'POST', body: { password: 'secret' }, timestamp: 2 }
    ]));
    const service = TestBed.inject(OfflineManagerService);
    httpMock = TestBed.inject(HttpTestingController);

    const persisted = localStorage.getItem('offline_request_queue')!;
    expect(persisted).not.toContain('Authorization');
    expect(persisted).not.toContain('secret');
    expect(JSON.parse(persisted).length).toBe(1);
    expect(service).toBeTruthy();
  });

  it('continues replay after a 4xx and reports the failure visibly', () => {
    const service = TestBed.inject(OfflineManagerService);
    httpMock = TestBed.inject(HttpTestingController);
    service.enqueueRequest('/api/assets/1', 'PATCH', { name: 'First' });
    service.enqueueRequest('/api/assets/2', 'PATCH', { name: 'Second' });

    (service as any).syncQueue();
    httpMock.expectOne('/api/assets/1').flush({ message: 'Blocked by server rule' }, { status: 409, statusText: 'Conflict' });
    httpMock.expectOne('/api/assets/2').flush({ id: 'asset-2' });

    expect(JSON.parse(localStorage.getItem('offline_request_queue')!).length).toBe(0);
    expect(toastr.error).toHaveBeenCalledWith('Blocked by server rule', 'Sync Failed', { timeOut: 8000 });
  });

  it('keeps network failures queued without blocking later requests', () => {
    const service = TestBed.inject(OfflineManagerService);
    httpMock = TestBed.inject(HttpTestingController);
    service.enqueueRequest('/api/assets/1', 'PATCH', { name: 'First' });
    service.enqueueRequest('/api/assets/2', 'PATCH', { name: 'Second' });

    (service as any).syncQueue();
    httpMock.expectOne('/api/assets/1').flush({}, { status: 0, statusText: 'Unknown Error' });
    httpMock.expectOne('/api/assets/2').flush({ id: 'asset-2' });

    const queue = JSON.parse(localStorage.getItem('offline_request_queue')!);
    expect(queue.length).toBe(1);
    expect(queue[0].url).toBe('/api/assets/1');
    expect(toastr.warning).toHaveBeenCalled();
  });
});
