import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { ToastrService } from 'ngx-toastr';
import { authInterceptor } from './auth.interceptor';
import { ApiRequestPolicyService } from '../services/api-request-policy.service';
import { AuthSessionService } from '../services/auth-session.service';
import { ServerConfigService } from '../services/server-config.service';

function token(): string {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).replace(/=/g, '');
  return `header.${payload}.signature`;
}

describe('authInterceptor API-origin policy', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authToken: string;

  beforeEach(() => {
    authToken = token();
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      { provide: Store, useValue: { selectSignal: () => signal(authToken), dispatch: jasmine.createSpy('dispatch') } },
      { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      { provide: ToastrService, useValue: { error: jasmine.createSpy('error') } },
      { provide: AuthSessionService, useValue: { clear: jasmine.createSpy('clear').and.returnValue(Promise.resolve()) } },
      ApiRequestPolicyService,
      { provide: ServerConfigService, useValue: { getApiUrl: () => '/api' } }
    ] });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('attaches bearer tokens only to configured API requests', () => {
    http.get('https://evil.example/api/files/content/image.png').subscribe();
    httpMock.expectOne('https://evil.example/api/files/content/image.png').flush({});

    http.get('/api/assets').subscribe();
    const apiRequest = httpMock.expectOne('/api/assets');
    expect(apiRequest.request.headers.get('Authorization')).toBe(`Bearer ${authToken}`);
    apiRequest.flush([]);
  });
});
