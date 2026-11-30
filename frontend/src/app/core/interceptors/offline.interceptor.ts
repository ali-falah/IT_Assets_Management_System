import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { of, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { OfflineManagerService } from '../services/offline-manager.service';
import { canQueueOfflineRequest } from '../utils/offline-queue';
import { OFFLINE_REPLAY_CONTEXT } from '../utils/offline-replay.context';

export const offlineInterceptor: HttpInterceptorFn = (req, next) => {
  const offlineManager = inject(OfflineManagerService);
  const isModifyingRequest = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (!req.context.get(OFFLINE_REPLAY_CONTEXT)
        && error.status === 0
        && isModifyingRequest
        && canQueueOfflineRequest(req)) {
        if (offlineManager.enqueueRequest(req.url, req.method, req.body)) {
          return of(new HttpResponse({ status: 202, body: { message: 'Request queued for offline sync' } }));
        }
      }

      return throwError(() => error);
    })
  );
};
