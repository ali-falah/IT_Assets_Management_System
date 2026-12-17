import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, map, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type?: string;
  read?: boolean;
  isRead?: boolean;
  createdAt?: string;
}

function unwrapData<T>(response: any): T {
  return response?.data ?? response;
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/notifications`;
  private items = new BehaviorSubject<AppNotification[]>([]);
  private unread = new BehaviorSubject<number>(0);

  readonly notifications$ = this.items.asObservable();
  readonly unreadCount$ = this.unread.asObservable();
  private loading$?: Observable<AppNotification[]>;

  load(force = false): Observable<AppNotification[]> {
    if (this.loading$ && !force) return this.loading$;

    const request$ = this.http.get<any>(this.apiUrl).pipe(
      map(response => {
        const items = unwrapData<AppNotification[]>(response);
        return Array.isArray(items) ? items : [];
      }),
      tap(items => {
        this.items.next(items);
        this.refreshUnreadCount();
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    this.loading$ = request$;
    return request$;
  }

  markRead(id: string): Observable<AppNotification | void> {
    return this.http.patch<any>(`${this.apiUrl}/${id}/read`, {}).pipe(
      map(response => {
        const updated = response?.data ?? response;
        this.items.next(this.items.value.map(item => item.id === id
          ? { ...item, read: true, isRead: true, ...(updated?.id ? updated : {}) }
          : item));
        this.loading$ = undefined;
        this.refreshUnreadCount();
        return updated;
      })
    );
  }

  markAllRead(): Observable<void> {
    return this.http.post(`${this.apiUrl}/read-all`, {}).pipe(
      tap(() => {
        this.items.next(this.items.value.map(item => ({ ...item, read: true, isRead: true })));
        this.loading$ = undefined;
        this.refreshUnreadCount();
      }),
      map(() => void 0)
    );
  }

  reset(): void {
    this.loading$ = undefined;
    this.items.next([]);
    this.unread.next(0);
  }

  private refreshUnreadCount(): void {
    this.http.get<any>(`${this.apiUrl}/unread-count`).pipe(
      map(response => {
        const count = unwrapData<number | null>(response);
        return typeof count === 'number' ? count : 0;
      })
    ).subscribe({
      next: count => this.unread.next(count),
      error: () => {},
    });
  }
}
