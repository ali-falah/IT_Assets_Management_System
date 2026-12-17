import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiRequestPolicyService } from '../../../core/services/api-request-policy.service';
import { AuthenticatedAssetImageComponent } from './authenticated-asset-image.component';

describe('AuthenticatedAssetImageComponent', () => {
  let httpMock: HttpTestingController;
  let policy: { isConfiguredApiUrl: jasmine.Spy };

  beforeEach(() => {
    policy = { isConfiguredApiUrl: jasmine.createSpy('isConfiguredApiUrl').and.returnValue(false) };
    TestBed.configureTestingModule({
      imports: [AuthenticatedAssetImageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiRequestPolicyService, useValue: policy }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('does not fetch attacker-hosted file URLs', () => {
    const fixture = TestBed.createComponent(AuthenticatedAssetImageComponent);
    fixture.componentRef.setInput('src', 'https://evil.example/files/content/image.png');
    fixture.detectChanges();
    expect(policy.isConfiguredApiUrl).toHaveBeenCalled();
    expect(fixture.componentInstance.imageSrc).toBeNull();
    httpMock.expectNone(() => true);
  });

  it('fetches configured API file URLs through authenticated HttpClient', () => {
    policy.isConfiguredApiUrl.and.returnValue(true);
    const fixture = TestBed.createComponent(AuthenticatedAssetImageComponent);
    fixture.componentRef.setInput('src', '/files/content/image.png');
    fixture.detectChanges();
    httpMock.expectOne('/api/files/content/image.png').flush(new Blob(['image'], { type: 'image/png' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.imageSrc).toMatch(/^blob:/);
  });
});
