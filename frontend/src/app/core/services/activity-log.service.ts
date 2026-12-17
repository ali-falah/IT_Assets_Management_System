import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';

export type ActivityAction =
  | 'asset_created'
  | 'asset_updated'
  | 'asset_deleted'
  | 'asset_assigned'
  | 'asset_returned'
  | 'asset_bulk_updated'
  | 'asset_imported'
  | 'asset_attachment_added'
  | 'asset_attachment_deleted'
  | 'user_created'
  | 'user_updated'
  | 'user_imported'
  | 'user_deleted'
  | 'document_generated'
  | 'document_regenerated'
  | 'document_signed_uploaded'
  | 'document_signed_deleted'
  | 'document_deleted'
  | 'document_template_updated';

export interface ActivityLog {
  id: string;
  action: ActivityAction;
  message: string;
  entityId: string;
  entityName: string;
  secondaryId?: string;
  secondaryName?: string;
  actorId?: string;
  actorName?: string;
  meta?: {
    serialNumber?: string;
    assignedUser?: string;
    changes?: Record<string, { from?: string; to?: string }>;
    [key: string]: any;
  };
  createdAt: string;
}

export interface ActivityStats {
  totalCount: number;
  assetEventsCount: number;
  assignmentEventsCount: number;
  userEventsCount: number;
  last24hCount: number;
}

export interface ActivityLogsResponse {
  data: ActivityLog[];
  total: number;
  page: number;
  limit: number;
}

@Injectable({ providedIn: 'root' })
export class ActivityLogService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/activity-logs`;

  getAll(limit = 300): Observable<ActivityLog[]> {
    return this.http.get<any>(`${this.api}?limit=${limit}`).pipe(
      catchError(() => of([])),
      map(res => {
        const logs = (Array.isArray(res) ? res : res?.data || [])
          .filter((log: ActivityLog) => !log.action.startsWith('maintenance_'));
        return this.removeLegacyAssignmentUpdateDuplicates(logs);
      })
    );
  }

  getLogs(params: Record<string, any> = {}): Observable<ActivityLogsResponse> {
    return this.http.get<any>(this.api, { params }).pipe(
      catchError(() => of({ data: [], total: 0, page: 1, limit: 50 })),
      map(res => {
        if (Array.isArray(res)) {
          const data = res.filter(log => !log.action.startsWith('maintenance_'));
          return { data, total: data.length, page: 1, limit: data.length };
        }
        if (!res) return { data: [], total: 0, page: 1, limit: 50 };
        const data = (res.data || []).filter((log: ActivityLog) => !log.action.startsWith('maintenance_'));
        return {
          ...res,
          data,
          total: typeof res.total === 'number' ? res.total : data.length,
          page: Number(res.page) || 1,
          limit: Number(res.limit) || (data.length || 50),
        };
      })
    );
  }

  getAllPages(batchSize = 1000): Observable<ActivityLog[]> {
    const size = Math.min(Math.max(batchSize, 1), 1000);
    const fetchPage = (page: number) => this.getLogs({ page, limit: size });
    return fetchPage(1).pipe(
      switchMap(first => {
        const totalPages = Math.max(1, Math.ceil(first.total / size));
        if (totalPages === 1) return of(first.data);
        const remainingPages = Array.from({ length: totalPages - 1 }, (_, index) => fetchPage(index + 2));
        return forkJoin(remainingPages).pipe(
          map(pages => [...first.data, ...pages.flatMap(page => page.data)])
        );
      }),
      map(logs => this.removeLegacyAssignmentUpdateDuplicates(logs)),
      catchError(() => of([]))
    );
  }

  /**
   * Older builds logged both an `asset_updated` row and an `asset_assigned`/
   * `asset_returned` row for the same assignment change. Hide only those legacy
   * duplicates; standalone legacy updates without an assignment log stay visible.
   */
  private removeLegacyAssignmentUpdateDuplicates(logs: ActivityLog[]): ActivityLog[] {
    const assignmentLogs = logs.filter(log =>
      (log.action === 'asset_assigned' || log.action === 'asset_returned') && log.entityId
    );
    return logs.filter(log => {
      if (log.action !== 'asset_updated' || !log.meta?.changes) return true;
      const fields = Object.keys(log.meta.changes);
      if (!fields.length || !fields.every(field => field === 'assignedUser' || field === 'status')) return true;
      const timestamp = new Date(log.createdAt).getTime();
      return !assignmentLogs.some(assignment =>
        assignment.entityId === log.entityId
        && Math.abs(new Date(assignment.createdAt).getTime() - timestamp) <= 10_000
      );
    });
  }

  getStats(): Observable<ActivityStats> {
    return this.http.get<ActivityStats>(`${this.api}/stats`).pipe(
      catchError(() => of({
        totalCount: 0,
        assetEventsCount: 0,
        assignmentEventsCount: 0,
        userEventsCount: 0,
        last24hCount: 0,
      }))
    );
  }
}
