import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { adminGuard, assetWriteGuard, authGuard } from './auth.guard';
import { AuthSessionService } from '../services/auth-session.service';

function makeToken(exp: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '');
  const payload = btoa(JSON.stringify({ exp, sub: 'user-1', role: 'admin' })).replace(/=/g, '');
  return `${header}.${payload}.signature`;
}

describe('auth guards', () => {
  let router: jasmine.SpyObj<Router>;
  let store: { selectSignal: jasmine.Spy; dispatch: jasmine.Spy };
  let authState: { token: string | null; user: any };
  let authSession: { clear: jasmine.Spy };

  beforeEach(() => {
    authState = { token: null, user: null };
    store = {
      selectSignal: jasmine.createSpy().and.callFake((selector: any) => signal(selector({ auth: authState }))),
      dispatch: jasmine.createSpy('dispatch')
    };
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.returnValue(Promise.resolve(true));
    authSession = { clear: jasmine.createSpy('clear').and.returnValue(Promise.resolve()) };
    TestBed.configureTestingModule({ providers: [
      { provide: Store, useValue: store },
      { provide: Router, useValue: router },
      { provide: AuthSessionService, useValue: authSession }
    ] });
  });

  afterEach(() => localStorage.clear());

  function runGuard(guard: any, token: string | null, role = 'viewer'): boolean {
    authState.token = token;
    authState.user = role ? { role: { name: role } } : null;
    return TestBed.runInInjectionContext(() => guard({} as any, {} as any)) as boolean;
  }

  it('rejects a missing token', () => {
    expect(runGuard(authGuard, null)).toBeFalse();
    expect(authSession.clear).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('rejects malformed and expired tokens', () => {
    expect(runGuard(authGuard, 'not-a-jwt')).toBeFalse();
    expect(runGuard(authGuard, makeToken(Math.floor(Date.now() / 1000) - 60))).toBeFalse();
  });

  it('accepts a well-formed token with a future expiry', () => {
    expect(runGuard(authGuard, makeToken(Math.floor(Date.now() / 1000) + 3600))).toBeTrue();
  });

  it('enforces admin and asset-write roles', () => {
    const token = makeToken(Math.floor(Date.now() / 1000) + 3600);
    expect(runGuard(adminGuard, token, 'viewer')).toBeFalse();
    expect(runGuard(adminGuard, token, 'admin')).toBeTrue();
    expect(runGuard(assetWriteGuard, token, 'viewer')).toBeFalse();
    expect(runGuard(assetWriteGuard, token, 'technician')).toBeTrue();
  });
});
