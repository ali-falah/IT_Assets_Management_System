import { Injectable, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { AuthState } from '../store/auth/auth.reducer';
import { isValidJwt } from '../utils/auth-token.util';

interface AuthRootState {
  auth: AuthState;
}

const WRITE_ROLES = new Set(['admin', 'technician']);

export function getRoleName(user: any): string {
  if (!user) return '';
  const role = typeof user.role === 'string' ? user.role : user.role?.name;
  return typeof role === 'string' ? role.toLowerCase() : '';
}

@Injectable({ providedIn: 'root' })
export class PermissionsService {
  private auth = inject(Store<AuthRootState>).selectSignal(state => state.auth);

  get isAuthenticated(): boolean {
    return isValidJwt(this.auth().token);
  }

  get roleName(): string {
    return getRoleName(this.auth().user);
  }

  get isAdmin(): boolean {
    return this.isAuthenticated && this.roleName === 'admin';
  }

  get canManageAssets(): boolean {
    return this.isAuthenticated && WRITE_ROLES.has(this.roleName);
  }

  get canDeleteAssets(): boolean {
    return this.isAdmin;
  }

  get canManageSettings(): boolean {
    return this.isAuthenticated && WRITE_ROLES.has(this.roleName);
  }

  get canDeleteSettings(): boolean {
    return this.isAdmin;
  }

  get canViewUsers(): boolean {
    return this.isAdmin;
  }

  hasRole(...roles: string[]): boolean {
    return this.isAuthenticated && roles.includes(this.roleName);
  }
}
