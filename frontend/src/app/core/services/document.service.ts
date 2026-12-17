import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export type DocumentStatus = 'generated' | 'signed' | 'void';

export interface DocumentTemplate {
  id: string;
  type: string;
  name: string;
  content: Record<string, string>;
  logoUrl?: string | null;
  logoObjectKey?: string | null;
  signatureUrl?: string | null;
  signatureObjectKey?: string | null;
  updatedAt?: string;
}

export interface GeneratedDocument {
  id: string;
  documentType: string;
  status: DocumentStatus;
  version: number;
  dataSnapshot: Record<string, any>;
  pdfFileName: string;
  signedFileName?: string | null;
  generatedAt: string;
  signedAt?: string | null;
  asset?: any;
  employee?: any;
  generatedBy?: any;
  signedBy?: any;
}

function unwrap<T>(response: any): T {
  return response?.data ?? response;
}

@Injectable({ providedIn: 'root' })
export class DocumentService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/documents`;
  private templateUrl = `${environment.apiUrl}/document-templates`;

  getTemplate(type = 'asset_delivery'): Observable<DocumentTemplate> {
    return this.http.get<any>(`${this.templateUrl}/${type}`).pipe(map(res => unwrap<DocumentTemplate>(res)));
  }

  updateTemplate(type: string, content: Record<string, string>, name?: string): Observable<DocumentTemplate> {
    return this.http.put<any>(`${this.templateUrl}/${type}`, { content, name }).pipe(map(res => unwrap<DocumentTemplate>(res)));
  }

  previewTemplate(type: string, content: Record<string, string>): Observable<Blob> {
    return this.http.post(`${this.templateUrl}/${type}/preview`, { content }, { responseType: 'blob' });
  }

  uploadLogo(type: string, file: File): Observable<DocumentTemplate> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<any>(`${this.templateUrl}/${type}/logo`, formData).pipe(map(res => unwrap<DocumentTemplate>(res)));
  }

  removeLogo(type: string): Observable<DocumentTemplate> {
    return this.http.delete<any>(`${this.templateUrl}/${type}/logo`).pipe(map(res => unwrap<DocumentTemplate>(res)));
  }

  uploadSignature(type: string, file: File): Observable<DocumentTemplate> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<any>(`${this.templateUrl}/${type}/signature`, formData).pipe(map(res => unwrap<DocumentTemplate>(res)));
  }

  removeSignature(type: string): Observable<DocumentTemplate> {
    return this.http.delete<any>(`${this.templateUrl}/${type}/signature`).pipe(map(res => unwrap<DocumentTemplate>(res)));
  }

  generateDefaults(assetId?: string): Observable<{ employeeName: string; itRepresentativeName: string }> {
    let params = new HttpParams();
    if (assetId) params = params.set('assetId', assetId);
    return this.http.get<any>(`${this.baseUrl}/generate-defaults`, { params }).pipe(
      map(res => unwrap<{ employeeName: string; itRepresentativeName: string }>(res))
    );
  }

  preview(payload: {
    assetId: string;
    employeeId?: string;
    deliveryDate?: string;
    manufacturer?: string;
    model?: string;
    deviceName?: string;
    chargerIncluded?: boolean;
    accessories?: string;
    employeeName?: string;
    itRepresentativeName?: string;
  }): Observable<Blob> {
    return this.http.post(`${this.baseUrl}/preview`, payload, { responseType: 'blob' });
  }

  generate(payload: {
    assetId: string;
    employeeId?: string;
    deliveryDate?: string;
    manufacturer?: string;
    model?: string;
    deviceName?: string;
    chargerIncluded?: boolean;
    accessories?: string;
    employeeName?: string;
    itRepresentativeName?: string;
  }): Observable<GeneratedDocument> {
    return this.http.post<any>(`${this.baseUrl}/generate`, payload).pipe(map(res => unwrap<GeneratedDocument>(res)));
  }

  regenerate(id: string): Observable<GeneratedDocument> {
    return this.http.post<any>(`${this.baseUrl}/${id}/regenerate`, {}).pipe(map(res => unwrap<GeneratedDocument>(res)));
  }

  list(filters: { assetId?: string; employeeId?: string } = {}): Observable<GeneratedDocument[]> {
    let params = new HttpParams();
    if (filters.assetId) params = params.set('assetId', filters.assetId);
    if (filters.employeeId) params = params.set('employeeId', filters.employeeId);
    return this.http.get<any>(this.baseUrl, { params }).pipe(map(res => {
      const data = unwrap<GeneratedDocument[]>(res);
      return Array.isArray(data) ? data : [];
    }));
  }

  download(id: string, kind: 'generated' | 'signed' = 'generated'): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${id}/download`, {
      params: { kind },
      responseType: 'blob',
    });
  }

  uploadSigned(id: string, file: File): Observable<GeneratedDocument> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<any>(`${this.baseUrl}/${id}/signed`, formData).pipe(map(res => unwrap<GeneratedDocument>(res)));
  }

  deleteSigned(id: string): Observable<GeneratedDocument> {
    return this.http.delete<any>(`${this.baseUrl}/${id}/signed`).pipe(map(res => unwrap<GeneratedDocument>(res)));
  }

  deleteDocument(id: string): Observable<{ success: boolean }> {
    return this.http.delete<any>(`${this.baseUrl}/${id}`).pipe(map(res => unwrap<{ success: boolean }>(res)));
  }
}
