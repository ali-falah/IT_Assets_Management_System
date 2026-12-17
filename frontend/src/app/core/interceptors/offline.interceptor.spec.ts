import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { offlineInterceptor } from './offline.interceptor';
import { OfflineManagerService } from '../services/offline-manager.service';
import { offlineReplayContext } from '../utils/offline-replay.context';

describe('offlineInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let enqueue: jasmine.Spy;

  beforeEach(() => {
    enqueue = jasmine.createSpy('enqueueRequest').and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([offlineInterceptor])),
        provideHttpClientTesting(),
        { provide: OfflineManagerService, useValue: { enqueueRequest: enqueue } }
      ]
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('never queues login failures as fake success', () => {
    let status: number | undefined;
    http.post('/api/auth/login', { password: 'secret' }).subscribe({ error: error => status = error.status });
    httpMock.expectOne('/api/auth/login').flush({}, { status: 0, statusText: 'Network error' });
    expect(status).toBe(0);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('never queues multipart uploads', () => {
    const body = new FormData();
    body.append('file', new File(['document'], 'document.pdf'));
    http.post('/api/assets/1/attachments', body).subscribe({ error: () => {} });
    httpMock.expectOne('/api/assets/1/attachments').flush({}, { status: 0, statusText: 'Network error' });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('does not re-enqueue an in-memory replay', () => {
    http.patch('/api/assets/1', { name: 'Laptop' }, { context: offlineReplayContext() }).subscribe({ error: () => {} });
    httpMock.expectOne('/api/assets/1').flush({}, { status: 0, statusText: 'Network error' });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('queues an eligible mutation once', async () => {
    const responsePromise = firstValueFrom(http.patch<any>('/api/assets/1', { name: 'Laptop' }, { observe: 'response' }));
    httpMock.expectOne('/api/assets/1').flush({}, { status: 0, statusText: 'Network error' });
    const response = await responsePromise;
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(202);
  });
});
