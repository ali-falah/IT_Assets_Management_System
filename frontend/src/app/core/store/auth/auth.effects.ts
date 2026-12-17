import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { from, of } from 'rxjs';
import { catchError, concatMap, map, mergeMap, tap } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { AuthSessionService } from '../../services/auth-session.service';
import { NotificationsService } from '../../services/notifications.service';
import { isValidJwt } from '../../utils/auth-token.util';
import * as AuthActions from './auth.actions';

@Injectable()
export class AuthEffects {
  private actions$ = inject(Actions);
  private http = inject(HttpClient);
  private router = inject(Router);
  private authSession = inject(AuthSessionService);
  private notifications = inject(NotificationsService);

  login$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.login),
      mergeMap(action =>
        this.http.post<any>(`${environment.apiUrl}/auth/login`, action.credentials).pipe(
          map(response => {
            if (!response?.access_token || !isValidJwt(response.access_token)) {
              return AuthActions.loginFailure({ error: 'The server returned an invalid session token.' });
            }
            this.authSession.persist(response.user, response.access_token);
            return AuthActions.loginSuccess({ user: response.user, token: response.access_token });
          }),
          catchError(error => of(AuthActions.loginFailure({ error: error.error?.message || 'Login failed' })))
        )
      )
    )
  );

  loginSuccess$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.loginSuccess),
        tap(() => {
          this.notifications.reset();
          this.router.navigate(['/dashboard']);
        })
      ),
    { dispatch: false }
  );

  logout$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.logout),
      mergeMap(() =>
        this.http.post(`${environment.apiUrl}/auth/logout`, {}).pipe(
          catchError(() => of(undefined)),
          concatMap(() => from(this.authSession.clear()).pipe(catchError(() => of(undefined)))),
          map(() => AuthActions.logoutSuccess())
        )
      )
    )
  );

  logoutSuccess$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.logoutSuccess),
        tap(() => {
          this.notifications.reset();
          this.router.navigate(['/login']);
        })
      ),
    { dispatch: false }
  );
}
