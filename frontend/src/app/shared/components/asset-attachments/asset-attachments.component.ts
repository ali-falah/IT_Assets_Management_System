import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { AssetAttachment, AssetAttachmentService, MAX_ATTACHMENT_SIZE } from '../../../core/services/asset-attachment.service';
import { PermissionsService } from '../../../core/services/permissions.service';
import { ConfirmationModalComponent } from '../confirmation-modal/confirmation-modal.component';

@Component({
  selector: 'app-asset-attachments',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, ConfirmationModalComponent],
  template: `
    <section class="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
      <div class="flex items-center justify-between gap-3">
        <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
          <lucide-icon name="paperclip" [size]="14" class="text-primary"></lucide-icon>
          Attachments
        </h3>
        <button *ngIf="assetId && permissions.canManageAssets" type="button" (click)="fileInput.click()" [disabled]="uploading"
          class="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-primary border border-indigo-200 rounded-lg text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1.5">
          <lucide-icon name="upload" [size]="13"></lucide-icon>
          {{ uploading ? 'Uploading...' : 'Upload' }}
        </button>
        <input #fileInput type="file" class="hidden" (change)="onFileSelected($event)">
      </div>

      <p *ngIf="!assetId" class="text-xs text-slate-500">Save the asset before adding attachments.</p>
      <p *ngIf="assetId && permissions.canManageAssets" class="text-[11px] text-slate-400">Any document, up to 10 MB per file.</p>

      <div *ngIf="loading" class="flex items-center justify-center py-5 text-slate-400">
        <lucide-icon name="loader" [size]="18" class="animate-spin mr-2"></lucide-icon>
        Loading attachments...
      </div>
      <div *ngIf="!loading && attachments.length === 0 && assetId" class="text-center py-5 text-xs text-slate-400">
        No attachments yet.
      </div>

      <div *ngFor="let attachment of attachments" class="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-100 rounded-lg">
        <div class="p-2 bg-white rounded-lg border border-slate-200 text-slate-500 shrink-0">
          <lucide-icon name="file" [size]="16"></lucide-icon>
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold text-slate-800 truncate" [title]="attachmentName(attachment)">{{ attachmentName(attachment) }}</p>
          <p class="text-[10px] text-slate-400">{{ attachmentSize(attachment) }}<span *ngIf="attachment.uploadedAt || attachment.createdAt"> • {{ (attachment.uploadedAt || attachment.createdAt) | date:'mediumDate' }}</span></p>
        </div>
        <button type="button" (click)="openAttachment(attachment)" title="Open" class="p-1.5 text-slate-400 hover:text-primary hover:bg-indigo-50 rounded-lg transition-colors">
          <lucide-icon name="external-link" [size]="15"></lucide-icon>
        </button>
        <button type="button" (click)="downloadAttachment(attachment)" title="Download" class="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">
          <lucide-icon name="download" [size]="15"></lucide-icon>
        </button>
        <button *ngIf="permissions.canManageAssets" type="button" (click)="confirmDelete(attachment)" title="Delete" class="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors">
          <lucide-icon name="trash-2" [size]="15"></lucide-icon>
        </button>
      </div>
    </section>

    <app-confirmation-modal
      [show]="showDeleteConfirm"
      title="Delete Attachment?"
      [message]="'Delete ' + (attachmentToDelete ? attachmentName(attachmentToDelete) : 'this attachment') + '? This cannot be undone.'"
      confirmText="Delete"
      (confirm)="deleteAttachment()"
      (cancel)="showDeleteConfirm = false">
    </app-confirmation-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssetAttachmentsComponent implements OnChanges {
  @Input() assetId: string | null = null;

  readonly permissions = inject(PermissionsService);
  private attachmentsService = inject(AssetAttachmentService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  attachments: AssetAttachment[] = [];
  loading = false;
  uploading = false;
  showDeleteConfirm = false;
  attachmentToDelete: AssetAttachment | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['assetId']) this.loadAttachments();
  }

  attachmentName(attachment: AssetAttachment): string {
    return attachment.fileName || attachment.originalName || attachment.name || 'Attachment';
  }

  attachmentSize(attachment: AssetAttachment): string {
    const bytes = attachment.fileSize ?? attachment.size ?? 0;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  loadAttachments(): void {
    if (!this.assetId) {
      this.attachments = [];
      return;
    }
    this.loading = true;
    this.attachmentsService.list(this.assetId).subscribe({
      next: items => {
        this.attachments = items;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.assetId || !this.permissions.canManageAssets) return;
    if (file.size > MAX_ATTACHMENT_SIZE) {
      this.toastr.error('Attachments must be 10 MB or smaller.');
      return;
    }

    this.uploading = true;
    this.attachmentsService.upload(this.assetId, file).subscribe({
      next: attachment => {
        this.attachments = [attachment, ...this.attachments];
        this.uploading = false;
        this.toastr.success('Attachment uploaded');
        this.cdr.markForCheck();
      },
      error: (error) => {
        this.uploading = false;
        this.toastr.error(error?.error?.message || error?.message || 'Failed to upload attachment');
        this.cdr.markForCheck();
      }
    });
  }

  openAttachment(attachment: AssetAttachment): void {
    if (!this.assetId) return;
    const mimeType = attachment.mimeType || '';
    const safeInlineTypes = ['application/pdf', 'text/plain', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!safeInlineTypes.includes(mimeType)) {
      this.downloadAttachment(attachment);
      return;
    }

    const previewWindow = window.open('', '_blank');
    if (!previewWindow) {
      this.toastr.error('Allow pop-ups to open this attachment, or download it instead.');
      return;
    }
    previewWindow.opener = null;
    this.attachmentsService.download(this.assetId, attachment.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        previewWindow.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      error: () => {
        previewWindow.close();
        this.toastr.error('Failed to open attachment');
      }
    });
  }

  downloadAttachment(attachment: AssetAttachment): void {
    if (!this.assetId) return;
    this.attachmentsService.download(this.assetId, attachment.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = this.attachmentName(attachment);
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => this.toastr.error('Failed to download attachment')
    });
  }

  confirmDelete(attachment: AssetAttachment): void {
    if (!this.permissions.canManageAssets) return;
    this.attachmentToDelete = attachment;
    this.showDeleteConfirm = true;
  }

  deleteAttachment(): void {
    if (!this.attachmentToDelete || !this.assetId || !this.permissions.canManageAssets) return;
    const id = this.attachmentToDelete.id;
    this.attachmentsService.delete(this.assetId, id).subscribe({
      next: () => {
        this.attachments = this.attachments.filter(item => item.id !== id);
        this.showDeleteConfirm = false;
        this.attachmentToDelete = null;
        this.toastr.success('Attachment deleted');
        this.cdr.markForCheck();
      },
      error: (error) => {
        this.showDeleteConfirm = false;
        this.toastr.error(error?.error?.message || 'Failed to delete attachment');
        this.cdr.markForCheck();
      }
    });
  }
}
