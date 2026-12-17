import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;

export interface AssetAttachment {
  id: string;
  assetId?: string;
  fileName?: string;
  originalName?: string;
  name?: string;
  mimeType?: string;
  fileSize?: number;
  size?: number;
  uploadedAt?: string;
  createdAt?: string;
  uploadedById?: string | null;
  uploadedBy?: any;
}

function unwrapData<T>(response: any): T {
  return response?.data ?? response;
}

@Injectable({ providedIn: 'root' })
export class AssetAttachmentService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  list(assetId: string): Observable<AssetAttachment[]> {
    return this.http.get<any>(`${this.apiUrl}/assets/${assetId}/attachments`).pipe(
      map(response => {
        const items = unwrapData<AssetAttachment[]>(response);
        return Array.isArray(items) ? items : [];
      })
    );
  }

  upload(assetId: string, file: File): Observable<AssetAttachment> {
    if (file.size > MAX_ATTACHMENT_SIZE) {
      return throwError(() => new Error('Attachments must be 10 MB or smaller.'));
    }
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<any>(`${this.apiUrl}/assets/${assetId}/attachments`, formData).pipe(
      map(response => unwrapData<AssetAttachment>(response))
    );
  }

  download(assetId: string, id: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/assets/${assetId}/attachments/${id}/download`, { responseType: 'blob' });
  }

  delete(assetId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/assets/${assetId}/attachments/${id}`);
  }
}
