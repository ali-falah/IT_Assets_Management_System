import { Injectable, inject } from '@angular/core';
import { OfflineManagerService } from './offline-manager.service';
import { OfflineStorageService } from './offline-storage.service';
import { clearStoredAuth } from '../utils/auth-token.util';

@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private offlineManager = inject(OfflineManagerService);
  private offlineStorage = inject(OfflineStorageService);

  persist(user: any, token: string): void {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  }

  async clear(): Promise<void> {
    clearStoredAuth();
    localStorage.removeItem('preserved_app_path');
    localStorage.removeItem('offline_last_synced_at');
    localStorage.removeItem('offline_last_asset_sync');
    this.offlineManager.clearQueue();

    await Promise.allSettled([
      this.offlineStorage.clearAll(),
      this.clearServiceWorkerCaches()
    ]);
  }

  private async clearServiceWorkerCaches(): Promise<void> {
    if (typeof caches === 'undefined') return;
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)));
  }
}
