import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, EMPTY, from, Observable } from 'rxjs';
import { catchError, concatMap, finalize, tap } from 'rxjs/operators';
import { PlatformService } from './platform.service';
import { canQueueOfflineRequest } from '../utils/offline-queue';
import { offlineReplayContext } from '../utils/offline-replay.context';

export const LAST_SYNCED_KEY = 'offline_last_synced_at';

interface QueuedRequest {
  id: string;
  url: string;
  method: string;
  body: any;
  timestamp: number;
}

@Injectable({
  providedIn: 'root'
})
export class OfflineManagerService {
  private readonly QUEUE_KEY = 'offline_request_queue';
  private isOnline = new BehaviorSubject<boolean>(window.navigator.onLine);
  private isSyncing = false;
  private offlineNotificationShown = false;

  /** Emits the current number of pending offline requests */
  private _queueCount = new BehaviorSubject<number>(0);
  queueCount$ = this._queueCount.asObservable();

  constructor(
    private http: HttpClient,
    private toastr: ToastrService,
    private platform: PlatformService
  ) {
    // Purge legacy queue entries that persisted auth headers, passwords or uploads.
    const queue = this.getQueue();
    this.saveQueue(queue);
    this._queueCount.next(queue.length);

    /**
     * On mobile (Tauri), the WebView `online/offline` window events
     * are unreliable. Network detection is delegated to the Rust layer
     * via `PlatformService.isOnline()`. On web, standard browser events
     * are used as before — no behavioural change for the web portal.
     */
    if (!this.platform.isMobile) {
      window.addEventListener('online', () => this.updateOnlineStatus(true));
      window.addEventListener('offline', () => this.updateOnlineStatus(false));
    } else {
      // Mobile: check immediately and then poll every 20 seconds
      this.checkMobileConnection();
      setInterval(() => this.checkMobileConnection(), 20000);
    }
  }

  private async checkMobileConnection() {
    const online = await this.platform.isOnline();
    if (online !== this.isOnline.getValue()) {
      this.updateOnlineStatus(online);
    }
  }

  /** Returns the timestamp (ms) of the last successful full sync, or null */
  getLastSyncedAt(): number | null {
    const val = localStorage.getItem(LAST_SYNCED_KEY);
    return val ? parseInt(val, 10) : null;
  }

  /** Records the current time as the last successful sync timestamp */
  recordSyncTime(): void {
    localStorage.setItem(LAST_SYNCED_KEY, Date.now().toString());
  }

  private updateOnlineStatus(online: boolean) {
    this.isOnline.next(online);
    if (online) {
      this.offlineNotificationShown = false;
      this.syncQueue();
    } else if (!this.offlineNotificationShown) {
      setTimeout(() => {
        this.toastr.warning('Could not contact the backend server', 'Offline Mode', {
          timeOut: 5000,
          progressBar: true
        });
      }, 0);
      this.offlineNotificationShown = true;
    }
  }

  enqueueRequest(url: string, method: string, body: any): boolean {
    if (!canQueueOfflineRequest({ url, method, body })) return false;

    const queue = this.getQueue();
    const newRequest: QueuedRequest = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      url,
      method,
      body,
      timestamp: Date.now()
    };
    queue.push(newRequest);
    this.saveQueue(queue);
    this._queueCount.next(queue.length);

    if (!this.offlineNotificationShown) {
      setTimeout(() => {
        this.toastr.warning('Could not contact the backend server', 'Changes will be synced when online', {
          timeOut: 5000
        });
      }, 0);
      this.offlineNotificationShown = true;
    }
    return true;
  }

  private getQueue(): QueuedRequest[] {
    try {
      const data = localStorage.getItem(this.QUEUE_KEY);
      if (!data || data === 'undefined' || data === 'null') return [];
      const parsed = JSON.parse(data);
      if (!Array.isArray(parsed)) return [];

      return parsed
        .filter((item: any) => item && typeof item.url === 'string' && typeof item.method === 'string')
        .filter((item: QueuedRequest) => canQueueOfflineRequest(item))
        .map((item: QueuedRequest, index: number) => ({
          id: typeof item.id === 'string' ? item.id : `legacy-${item.timestamp || Date.now()}-${index}`,
          url: item.url,
          method: item.method,
          body: item.body,
          timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now()
        }));
    } catch {
      return [];
    }
  }

  private saveQueue(queue: QueuedRequest[]): void {
    localStorage.setItem(this.QUEUE_KEY, JSON.stringify(queue));
  }

  private removeRequest(id: string): void {
    const queue = this.getQueue();
    const remaining = queue.filter(request => request.id !== id);
    if (remaining.length !== queue.length) {
      this.saveQueue(remaining);
      this._queueCount.next(remaining.length);
    }
  }

  clearQueue(): void {
    localStorage.removeItem(this.QUEUE_KEY);
    this._queueCount.next(0);
  }

  private syncQueue(): void {
    const queue = this.getQueue();
    if (queue.length === 0 || this.isSyncing) return;

    this.isSyncing = true;
    let succeeded = 0;
    let failed = 0;
    let networkFailures = 0;

    // Each request handles its own failure so one rejection cannot terminate the queue.
    from(queue).pipe(
      concatMap(request => this.processRequest(request).pipe(
        tap(() => {
          succeeded++;
          this.removeRequest(request.id);
        }),
        catchError((error: HttpErrorResponse) => {
          failed++;
          if (error.status === 0) {
            networkFailures++;
          } else {
            this.removeRequest(request.id);
            this.toastr.error(
              error.error?.message || `${request.method} request failed (${error.status}).`,
              'Sync Failed',
              { timeOut: 8000 }
            );
          }
          return EMPTY;
        })
      )),
      finalize(() => {
        this.isSyncing = false;
        const remaining = this.getQueue();
        this._queueCount.next(remaining.length);

        if (networkFailures > 0) {
          this.toastr.warning(
            `Still unable to reach the server. ${remaining.length} changes remain queued.`,
            'Sync Paused',
            { timeOut: 5000 }
          );
        } else if (remaining.length === 0 && failed === 0 && succeeded > 0) {
          this.recordSyncTime();
          this.toastr.success('All staged operations were sent successfully.', 'Sync Complete');
        }
      })
    ).subscribe();
  }

  private processRequest(request: QueuedRequest): Observable<any> {
    return this.http.request(request.method, request.url, {
      body: request.body,
      headers: { 'Idempotency-Key': request.id },
      context: offlineReplayContext()
    });
  }

  getOnlineStatus(): Observable<boolean> {
    return this.isOnline.asObservable();
  }
}
