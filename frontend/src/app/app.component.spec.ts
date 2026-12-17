import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { DataSyncService } from './core/services/data-sync.service';
import { ServerConfigService } from './core/services/server-config.service';
import { StatePreservationService } from './core/services/state-preservation.service';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: DataSyncService, useValue: { syncAll: jasmine.createSpy('syncAll') } },
        { provide: ServerConfigService, useValue: { needsSetup: () => false } },
        {
          provide: StatePreservationService,
          useValue: { init: jasmine.createSpy('init'), restorePath: jasmine.createSpy('restorePath') },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it(`should have the 'frontend' title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance.title).toEqual('frontend');
  });

  it('renders the routed application without the mobile setup overlay on web', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
    expect(compiled.querySelector('app-mobile-setup')).toBeNull();
  });
});
