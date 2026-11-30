import { TestBed } from '@angular/core/testing';
import { ApiRequestPolicyService } from './api-request-policy.service';
import { ServerConfigService } from './server-config.service';

describe('ApiRequestPolicyService', () => {
  let base: string;

  beforeEach(() => {
    base = 'https://api.example.com/api';
    TestBed.configureTestingModule({
      providers: [
        ApiRequestPolicyService,
        { provide: ServerConfigService, useValue: { getApiUrl: () => base } }
      ]
    });
  });

  it('allows only the configured API origin and path', () => {
    const policy = TestBed.inject(ApiRequestPolicyService);
    expect(policy.isConfiguredApiUrl('https://api.example.com/api/files/content/image.png')).toBeTrue();
    expect(policy.isConfiguredApiUrl('https://evil.example/api/files/content/image.png')).toBeFalse();
    expect(policy.isConfiguredApiUrl('https://api.example.com/other/files/content/image.png')).toBeFalse();
  });

  it('supports the relative web API base without trusting other origins', () => {
    base = '/api';
    const policy = TestBed.inject(ApiRequestPolicyService);
    expect(policy.isConfiguredApiUrl('/api/files/content/image.png')).toBeTrue();
    expect(policy.isConfiguredApiUrl(`${window.location.origin}/api/assets`)).toBeTrue();
    expect(policy.isConfiguredApiUrl('https://evil.example/api/assets')).toBeFalse();
  });
});
