import { Injectable, inject } from '@angular/core';
import { ServerConfigService } from './server-config.service';

@Injectable({ providedIn: 'root' })
export class ApiRequestPolicyService {
  private serverConfig = inject(ServerConfigService);

  isConfiguredApiUrl(url: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const base = new URL(this.serverConfig.getApiUrl(), window.location.origin);
      const request = new URL(url, window.location.origin);
      const basePath = base.pathname.replace(/\/+$/, '');
      return request.origin === base.origin
        && (request.pathname === basePath || request.pathname.startsWith(`${basePath}/`));
    } catch {
      return false;
    }
  }
}
