import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Actions } from '@ngrx/effects';
import { Action } from '@ngrx/store';
import { Subject } from 'rxjs';
import { firstValueFrom, throwError } from 'rxjs';
import { AuthSessionService } from '../../services/auth-session.service';
import { NotificationsService } from '../../services/notifications.service';
import { AuthEffects } from './auth.effects';
import { logout, logoutSuccess } from './auth.actions';

describe('AuthEffects logout cleanup', () => {
  it('clears local session and emits logoutSuccess when the API request fails', async () => {
    const actions$ = new Subject<Action>();
    const clear = jasmine.createSpy('clear').and.returnValue(Promise.resolve());
    TestBed.configureTestingModule({ providers: [
      AuthEffects,
      { provide: Actions, useValue: new Actions(actions$) },
      { provide: HttpClient, useValue: { post: () => throwError(() => ({ status: 0 })) } },
      { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      { provide: AuthSessionService, useValue: { clear } },
      { provide: NotificationsService, useValue: { reset: jasmine.createSpy('reset') } }
    ] });

    const effects = TestBed.inject(AuthEffects);
    const resultPromise = firstValueFrom(effects.logout$);
    actions$.next(logout());
    expect(await resultPromise).toEqual(logoutSuccess());
    expect(clear).toHaveBeenCalledTimes(1);
  });
});
