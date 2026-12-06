import { inject } from '@angular/core';
import { CanActivateFn, CanDeactivateFn, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { PermissionsService } from '../services/permissions.service';
import { AuthSessionService } from '../services/auth-session.service';
import { logoutSuccess } from '../store/auth/auth.actions';
import { AuthState } from '../store/auth/auth.reducer';
import { clearStoredAuth, isValidJwt } from '../utils/auth-token.util';

interface AuthRootState {
  auth: AuthState;
}

export const authGuard: CanActivateFn = () => {
  const router = inject(Router);
  const store = inject(Store<AuthRootState>);
  const authSession = inject(AuthSessionService);
  const token = store.selectSignal(state => state.auth.token)();

  if (isValidJwt(token)) return true;

  clearStoredAuth();
  void authSession.clear();
  store.dispatch(logoutSuccess());
  router.navigate(['/login']);
  return false;
};

function roleGuard(allowedRoles: string[], fallbackUrl: string): CanActivateFn {
  return () => {
    const router = inject(Router);
    const permissions = inject(PermissionsService);

    if (permissions.hasRole(...allowedRoles)) return true;

    router.navigate([fallbackUrl]);
    return false;
  };
}

export const adminGuard = roleGuard(['admin'], '/dashboard');
export const assetWriteGuard = roleGuard(['admin', 'technician'], '/assets');

export interface CanComponentDeactivate {
  canDeactivate: () => boolean | Promise<boolean>;
}

export const unsavedChangesGuard: CanDeactivateFn<CanComponentDeactivate> = component =>
  component?.canDeactivate ? component.canDeactivate() : true;
