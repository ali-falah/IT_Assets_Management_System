import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { PageHeaderService } from './page-header.service';

describe('PageHeaderService', () => {
  let service: PageHeaderService;
  let events: Subject<NavigationStart>;

  beforeEach(() => {
    events = new Subject<NavigationStart>();
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { url: '/users', events: events.asObservable() } },
      ],
    });
    service = TestBed.inject(PageHeaderService);
    service.setHeader({ title: 'Users & Staff', subtitle: 'Manage system access and asset assignees' });
  });

  it('keeps the header when only query parameters change', () => {
    events.next(new NavigationStart(1, '/users?userId=123'));

    expect(service.title()).toBe('Users & Staff');
    expect(service.subtitle()).toBe('Manage system access and asset assignees');
  });

  it('clears the header when navigating to another path', () => {
    events.next(new NavigationStart(1, '/assets'));

    expect(service.title()).toBe('');
    expect(service.subtitle()).toBeNull();
  });
});
