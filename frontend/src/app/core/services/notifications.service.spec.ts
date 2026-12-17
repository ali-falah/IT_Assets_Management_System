import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(NotificationsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('loads notifications and gets unread count from the dedicated endpoint', async () => {
    const loaded = firstValueFrom(service.load());
    httpMock.expectOne('/api/notifications').flush({ data: [{ id: 'n1', title: 'Asset updated', message: 'Laptop updated', isRead: false }], total: 1 });
    await loaded;
    httpMock.expectOne('/api/notifications/unread-count').flush({ data: 4 });
    expect((await firstValueFrom(service.notifications$)).length).toBe(1);
    expect(await firstValueFrom(service.unreadCount$)).toBe(4);
  });

  it('treats a null unread-count response as zero', async () => {
    const loaded = firstValueFrom(service.load());
    httpMock.expectOne('/api/notifications').flush({ data: [], total: 0 });
    await loaded;
    httpMock.expectOne('/api/notifications/unread-count').flush({ data: null });
    expect(await firstValueFrom(service.unreadCount$)).toBe(0);
  });

  it('marks one or all notifications read', async () => {
    const loaded = firstValueFrom(service.load());
    httpMock.expectOne('/api/notifications').flush({ data: [{ id: 'n1', title: 'Asset updated', message: 'Laptop updated', isRead: false }], total: 1 });
    await loaded;
    httpMock.expectOne('/api/notifications/unread-count').flush({ data: 1 });

    const read = firstValueFrom(service.markRead('n1'));
    httpMock.expectOne('/api/notifications/n1/read').flush({ id: 'n1', title: 'Asset updated', message: 'Laptop updated', isRead: true });
    await read;
    httpMock.expectOne('/api/notifications/unread-count').flush({ data: 0 });
    expect(await firstValueFrom(service.unreadCount$)).toBe(0);

    const reload = firstValueFrom(service.load());
    httpMock.expectOne('/api/notifications').flush({ data: [{ id: 'n1', title: 'Asset updated', message: 'Laptop updated', isRead: true }], total: 1 });
    await reload;
    httpMock.expectOne('/api/notifications/unread-count').flush({ data: null });

    const readAll = firstValueFrom(service.markAllRead());
    httpMock.expectOne('/api/notifications/read-all').flush({ updated: 0 });
    await readAll;
    httpMock.expectOne('/api/notifications/unread-count').flush({ data: null });
  });
});
