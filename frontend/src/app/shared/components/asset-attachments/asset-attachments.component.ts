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
    <section class="space-y-3" [ngClass]="bordered ? 'bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs' : ''">
      <div class="flex items-center justify-between gap-3" [ngClass]="headingSize === 'lg' ? 'border-b border-slate-100 pb-2' : ''">
        <h3 [ngClass]="headingSize === 'lg'
            ? 'text-lg font-semibold text-slate-800 flex items-center gap-2'
            : 'text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5'">
          <lucide-icon name="paperclip" [size]="headingSize === 'lg' ? 18 : 14" class="text-primary"></lucide-icon>
          Attachments
        </h3>
        <button *ngIf="assetId && permissions.canManageAssets" type="button" (click)="fileInput.click()" [disabled]="uploading"
          class="px-3 py-2 min-h-[36px] bg-indigo-50 hover:bg-indigo-100 text-primary border border-indigo-200 rounded-lg text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1.5">
          <lucide-icon name="upload" [size]="13"></lucide-icon>
          {{ uploading ? 'Uploading...' : 'Upload' }}
        </button>
        <input #fileInput type="file" class="hidden" (change)="onFileSelected($event)">
      </div>

      <p class="sr-only" style="position: fixed; top: 0; left: 0" role="status" aria-live="polite">
        {{ uploading ? 'Uploading attachment' : (attachments.length + (attachments.length === 1 ? ' attachment' : ' attachments')) }}
      </p>
      <p *ngIf="!assetId" class="text-xs text-slate-500">Save the asset before adding attachments.</p>
      <p *ngIf="assetId && permissions.canManageAssets" class="text-xs text-slate-500">
        Any document, up to 10 MB per file. Drag a file here or use Upload.
      </p>

      <div class="space-y-3 rounded-xl transition-colors"
        [ngClass]="dragActive ? 'ring-2 ring-indigo-300 ring-offset-2 bg-indigo-50/40' : ''"
        (dragover)="onDragOver($event)" (dragenter)="onDragEnter($event)"
        (dragleave)="onDragLeave($event)" (drop)="onDrop($event)">
        <div *ngIf="loading" class="flex items-center justify-center py-5 text-slate-400">
          <lucide-icon name="loader" [size]="18" class="animate-spin mr-2"></lucide-icon>
          Loading attachments...
        </div>
        <div *ngIf="!loading && attachments.length === 0 && assetId" class="text-center py-5 text-xs text-slate-500">
          No attachments yet. Drag a file here to add one.
        </div>

        <div *ngFor="let attachment of attachments" class="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-100 rounded-lg">
        <div class="p-2 bg-white rounded-lg border border-slate-200 text-slate-500 shrink-0">
          <lucide-icon name="file" [size]="16"></lucide-icon>
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold text-slate-800 truncate" [title]="attachmentName(attachment)">{{ attachmentName(attachment) }}</p>
          <p class="text-[11px] text-slate-500">{{ attachmentSize(attachment) }}<span *ngIf="attachment.uploadedAt || attachment.createdAt"> • {{ (attachment.uploadedAt || attachment.createdAt) | date:'mediumDate' }}</span></p>
        </div>
        <button type="button" (click)="openAttachment(attachment)" title="Open" aria-label="Open attachment"
          class="w-10 h-10 shrink-0 flex items-center justify-center text-slate-400 hover:text-primary hover:bg-indigo-50 rounded-lg transition-colors">
          <lucide-icon name="external-link" [size]="16"></lucide-icon>
        </button>
        <button type="button" (click)="downloadAttachment(attachment)" title="Download" aria-label="Download attachment"
          class="w-10 h-10 shrink-0 flex items-center justify-center text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">
          <lucide-icon name="download" [size]="16"></lucide-icon>
        </button>
        <button *ngIf="permissions.canManageAssets" type="button" (click)="confirmDelete(attachment)" title="Delete" aria-label="Delete attachment"
          class="w-10 h-10 shrink-0 flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors">
          <lucide-icon name="trash-2" [size]="16"></lucide-icon>
        </button>
        </div>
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
  styles: [`
    :host {
      display: block;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssetAttachmentsComponent implements OnChanges {
  @Input() assetId: string | null = null;
  @Input() headingSize: 'sm' | 'lg' = 'sm';
  @Input() bordered = true;

  readonly permissions = inject(PermissionsService);
  private attachmentsService = inject(AssetAttachmentService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  attachments: AssetAttachment[] = [];
  loading = false;
  uploading = false;
  dragActive = false;
  showDeleteConfirm = false;
  attachmentToDelete: AssetAttachment | null = null;
  private dragDepth = 0;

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

  get canAcceptDrop(): boolean {
    return !!this.assetId && this.permissions.canManageAssets && !this.uploading;
  }

  onDragOver(event: DragEvent): void {
    if (!this.canAcceptDrop) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }

  onDragEnter(event: DragEvent): void {
    if (!this.canAcceptDrop) return;
    event.preventDefault();
    this.dragDepth += 1;
    this.dragActive = true;
    this.cdr.markForCheck();
  }

  onDragLeave(event: DragEvent): void {
    if (!this.canAcceptDrop) return;
    event.preventDefault();
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) {
      this.dragActive = false;
      this.cdr.markForCheck();
    }
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragDepth = 0;
    this.dragActive = false;
    this.cdr.markForCheck();
    if (!this.canAcceptDrop) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) this.uploadFile(file);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.uploadFile(file);
  }

  private uploadFile(file: File): void {
    if (!this.assetId || !this.permissions.canManageAssets || this.uploading) return;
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
