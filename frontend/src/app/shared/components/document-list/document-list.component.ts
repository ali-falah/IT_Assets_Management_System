import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { saveAs } from 'file-saver';
import { DocumentService, GeneratedDocument } from '../../../core/services/document.service';
import { PermissionsService } from '../../../core/services/permissions.service';
import { DocumentGenerateDialogComponent } from '../document-generate-dialog/document-generate-dialog.component';

@Component({
  selector: 'app-document-list',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, DocumentGenerateDialogComponent],
  templateUrl: './document-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentListComponent implements OnChanges {
  @Input() asset: any | null = null;
  @Input() employee: any | null = null;
  @Input() assets: any[] = [];
  @Output() generated = new EventEmitter<GeneratedDocument>();

  private documentService = inject(DocumentService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);
  readonly permissions = inject(PermissionsService);

  documents: GeneratedDocument[] = [];
  loading = false;
  showGenerate = false;
  uploadingId: string | null = null;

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
      next: blob => saveAs(blob, kind === 'signed'
        ? document.signedFileName || 'signed-delivery-document.pdf'
        : document.pdfFileName),
      error: () => setTimeout(() => this.toastr.error('Failed to download the document'), 0),
    });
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
