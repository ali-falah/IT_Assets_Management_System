import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { saveAs } from 'file-saver';
import { DocumentService, GeneratedDocument } from '../../../core/services/document.service';
import { PermissionsService } from '../../../core/services/permissions.service';
import { DocumentGenerateDialogComponent } from '../document-generate-dialog/document-generate-dialog.component';
import { ConfirmationModalComponent } from '../confirmation-modal/confirmation-modal.component';

@Component({
  selector: 'app-document-list',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, DocumentGenerateDialogComponent, ConfirmationModalComponent],
  templateUrl: './document-list.component.html',
  styles: [`
    .doc-menu > summary {
      list-style: none;
    }
    .doc-menu > summary::-webkit-details-marker {
      display: none;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentListComponent implements OnChanges {
  @Input() asset: any | null = null;
  @Input() employee: any | null = null;
  @Input() assets: any[] = [];
  @Input() hideHeader = false;
  @Output() generated = new EventEmitter<GeneratedDocument>();

  private documentService = inject(DocumentService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);
  readonly permissions = inject(PermissionsService);

  documents: GeneratedDocument[] = [];
  loading = false;
  showGenerate = false;
  uploadingId: string | null = null;
  showDeleteConfirm = false;
  deleteTarget: GeneratedDocument | null = null;
  deleteKind: 'document' | 'signed' = 'document';
  deleting = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['asset'] || changes['employee'] || changes['assets']) {
      this.load();
    }
  }

  get canGenerate(): boolean {
    return this.permissions.canManageAssets && !!(this.asset?.assignedUserId || this.assets.length > 0);
  }

  load(): void {
    const employeeId = this.employee?.id || this.asset?.assignedUserId;
    if (!this.asset?.id && !employeeId) {
      this.documents = [];
      return;
    }
    this.loading = true;
    this.documentService.list({ assetId: this.asset?.id, employeeId }).subscribe({
      next: documents => {
        this.documents = documents;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.toastr.error('Failed to load delivery documents');
        this.cdr.markForCheck();
      },
    });
  }

  download(document: GeneratedDocument, kind: 'generated' | 'signed'): void {
    this.documentService.download(document.id, kind).subscribe({
      next: blob => saveAs(blob, this.fileName(document, kind)),
      error: () => setTimeout(() => this.toastr.error('Failed to download the document'), 0),
    });
  }

  preview(document: GeneratedDocument, kind: 'generated' | 'signed'): void {
    const previewWindow = window.open('', '_blank');
    if (!previewWindow) {
      this.toastr.error('Allow pop-ups to open this document, or download it instead.');
      return;
    }
    previewWindow.opener = null;
    this.documentService.download(document.id, kind).subscribe({
      next: blob => {
        const fileName = this.fileName(document, kind);
        const mimeType = this.previewMimeType(blob, fileName);
        if (!this.isInlinePreviewable(mimeType)) {
          previewWindow.close();
          saveAs(blob, fileName);
          return;
        }
        const url = URL.createObjectURL(new Blob([blob], { type: mimeType }));
        previewWindow.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      error: () => {
        previewWindow.close();
        setTimeout(() => this.toastr.error('Failed to open the document'), 0);
      },
    });
  }

  private fileName(document: GeneratedDocument, kind: 'generated' | 'signed'): string {
    return kind === 'signed'
      ? document.signedFileName || 'signed-delivery-document.pdf'
      : document.pdfFileName;
  }

  private previewMimeType(blob: Blob, fileName: string): string {
    if (this.isInlinePreviewable(blob.type)) return blob.type;
    const extension = fileName.split('.').pop()?.toLowerCase();
    if (extension === 'pdf') return 'application/pdf';
    if (extension === 'png') return 'image/png';
    if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
    return blob.type || 'application/octet-stream';
  }

  private isInlinePreviewable(mimeType: string): boolean {
    return mimeType === 'application/pdf'
      || mimeType === 'text/plain'
      || ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mimeType);
  }

  uploadSigned(document: GeneratedDocument, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingId = document.id;
    this.documentService.uploadSigned(document.id, file).subscribe({
      next: () => {
        this.uploadingId = null;
        input.value = '';
        this.load();
        setTimeout(() => this.toastr.success('Signed copy uploaded'), 0);
        this.cdr.markForCheck();
      },
      error: error => {
        this.uploadingId = null;
        input.value = '';
        setTimeout(() => this.toastr.error(error?.error?.message || 'Failed to upload the signed copy'), 0);
        this.cdr.markForCheck();
      },
    });
  }

  regenerate(document: GeneratedDocument): void {
    if (!this.permissions.canManageAssets) return;
    if (!confirm(`Generate a new version of ${document.pdfFileName}? The previous version will remain available.`)) return;
    this.documentService.regenerate(document.id).subscribe({
      next: () => {
        this.load();
        setTimeout(() => this.toastr.success('New document version generated'), 0);
        this.cdr.markForCheck();
      },
      error: error => {
        setTimeout(() => this.toastr.error(error?.error?.message || 'Failed to regenerate the document'), 0);
        this.cdr.markForCheck();
      },
    });
  }

  get deleteTitle(): string {
    return this.deleteKind === 'signed'
      ? 'Delete Signed Copy?'
      : 'Delete Delivery Document?';
  }

  get deleteMessage(): string {
    const document = this.deleteTarget;
    if (!document) return '';
    if (this.deleteKind === 'signed') {
      const signedName = document.signedFileName ? ` "${document.signedFileName}"` : '';
      return `Delete the signed copy${signedName}? The generated PDF stays and the document returns to Awaiting signature. This cannot be undone.`;
    }
    return `Delete "${document.pdfFileName}" (v${document.version})? This removes the generated PDF and any signed copy for this version. This cannot be undone.`;
  }

  get deleteConfirmText(): string {
    return this.deleteKind === 'signed' ? 'Delete signed copy' : 'Delete document';
  }

  requestDelete(document: GeneratedDocument, kind: 'document' | 'signed'): void {
    if (!this.permissions.canManageAssets) return;
    this.deleteTarget = document;
    this.deleteKind = kind;
    this.showDeleteConfirm = true;
    this.cdr.markForCheck();
  }

  cancelDelete(): void {
    this.showDeleteConfirm = false;
    this.deleteTarget = null;
    this.cdr.markForCheck();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    document.querySelectorAll<HTMLDetailsElement>('details[data-document-menu][open]').forEach(menu => {
      if (!menu.contains(target)) menu.removeAttribute('open');
    });
  }

  @HostListener('document:keydown.escape')
  closeDocumentMenus(): void {
    document.querySelectorAll<HTMLDetailsElement>('details[data-document-menu][open]')
      .forEach(menu => menu.removeAttribute('open'));
  }

  confirmDelete(): void {
    const document = this.deleteTarget;
    if (!document || !this.permissions.canManageAssets || this.deleting) return;
    this.deleting = true;
    const kind = this.deleteKind;
    const request: Observable<unknown> = kind === 'signed'
      ? this.documentService.deleteSigned(document.id)
      : this.documentService.deleteDocument(document.id);
    request.subscribe({
      next: () => {
        this.deleting = false;
        this.showDeleteConfirm = false;
        this.deleteTarget = null;
        this.load();
        setTimeout(() => this.toastr.success(kind === 'signed' ? 'Signed copy deleted' : 'Delivery document deleted'), 0);
        this.cdr.markForCheck();
      },
      error: error => {
        this.deleting = false;
        setTimeout(() => this.toastr.error(error?.error?.message || 'Failed to delete the document'), 0);
        this.cdr.markForCheck();
      },
    });
  }

  statusClass(status: string): string {
    if (status === 'signed') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'void') return 'bg-slate-100 text-slate-500 border-slate-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }

  statusLabel(status: string): string {
    if (status === 'signed') return 'Signed';
    if (status === 'void') return 'Void';
    return 'Awaiting signature';
  }

  trackByDocument(_index: number, document: GeneratedDocument): string {
    return document.id;
  }
}
