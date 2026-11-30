import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ActivityLogService } from './activity-log.service';

describe('ActivityLogService maintenance filtering', () => {
  let service: ActivityLogService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ActivityLogService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('removes maintenance lifecycle events from activity results', async () => {
    const result = firstValueFrom(service.getAll());
    httpMock.expectOne('/api/activity-logs?limit=300').flush([
      { id: '1', action: 'asset_created', message: 'Asset created' },
      { id: '2', action: 'maintenance_created', message: 'Maintenance created' }
    ]);
    expect((await result).map(log => log.action)).toEqual(['asset_created']);
  });
});
