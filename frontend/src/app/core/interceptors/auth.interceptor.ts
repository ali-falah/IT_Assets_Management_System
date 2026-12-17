import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { ToastrService } from 'ngx-toastr';
import { throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthSessionService } from '../services/auth-session.service';
import { ApiRequestPolicyService } from '../services/api-request-policy.service';
import { logoutSuccess } from '../store/auth/auth.actions';
import { AuthState } from '../store/auth/auth.reducer';
import { isValidJwt } from '../utils/auth-token.util';

let isHandling401 = false;

interface AuthRootState {
  auth: AuthState;
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const toastr = inject(ToastrService);
  const store = inject(Store<AuthRootState>);
  const authSession = inject(AuthSessionService);
  const apiPolicy = inject(ApiRequestPolicyService);
  const storedToken = store.selectSignal(state => state.auth.token)();
  const token = isValidJwt(storedToken) ? storedToken : null;

  let authReq = req;
  if (token && apiPolicy.isConfiguredApiUrl(req.url)) {
    authReq = req.clone({
      headers: req.headers.set('Authorization', `Bearer ${token}`)
    });
  }

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      // Don't intercept login or register endpoint errors
      if (req.url.includes('/auth/login') || req.url.includes('/auth/register')) {
        return throwError(() => error);
      }

      if (error.status === 401 && apiPolicy.isConfiguredApiUrl(req.url)) {
        if (!isHandling401) {
          isHandling401 = true;
          store.dispatch(logoutSuccess());
          void authSession.clear();
          setTimeout(() => {
            router.navigate(['/login']);
            toastr.error('Session expired. Please login again.');
            isHandling401 = false;
          }, 0);
        }
      }
      return throwError(() => error);
    })
  );
};
