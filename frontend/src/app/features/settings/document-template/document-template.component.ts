import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { DocumentService, DocumentTemplate } from '../../../core/services/document.service';
import { PageHeaderService } from '../../../core/services/page-header.service';
import { AuthenticatedAssetImageComponent } from '../../../shared/components/authenticated-asset-image/authenticated-asset-image.component';
import { PageHeaderActionsDirective } from '../../../shared/directives/page-header-actions.directive';

@Component({
  selector: 'app-document-template',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, AuthenticatedAssetImageComponent, PageHeaderActionsDirective],
  templateUrl: './document-template.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentTemplateComponent implements OnInit {
  private documentService = inject(DocumentService);
  private pageHeaderService = inject(PageHeaderService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  template: DocumentTemplate | null = null;
  content: Record<string, string> = {};
  logoUrl: string | null = null;
  signatureUrl: string | null = null;
  loading = true;
  saving = false;
  uploading = false;
  uploadingSignature = false;
  previewing = false;

  readonly tokens = [
    '{{company_name}}',
    '{{employee_name}}',
    '{{employee_id}}',
    '{{department}}',
    '{{serial_number}}',
    '{{asset_name}}',
    '{{manufacturer}}',
    '{{hardware_type}}',
    '{{model}}',
    '{{device_name}}',
    '{{charger_included}}',
    '{{assigned_to}}',
    '{{accessories}}',
    '{{delivery_date}}',
    '{{it_representative}}',
  ];

  ngOnInit(): void {
    this.pageHeaderService.setHeader({
      title: 'Document Template',
      subtitle: 'Edit the delivery confirmation and usage policy text',
    });
    this.load();
  }

  load(): void {
    this.loading = true;
    this.documentService.getTemplate('asset_delivery').subscribe({
      next: template => {
        this.template = template;
        this.content = { ...template.content };
        this.logoUrl = template.logoUrl || null;
        this.signatureUrl = template.signatureUrl || null;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.toastr.error('Failed to load the document template');
        this.cdr.markForCheck();
      },
    });
  }

  save(): void {
    this.saving = true;
    this.documentService.updateTemplate('asset_delivery', this.content, this.template?.name).subscribe({
      next: template => {
        this.template = template;
        this.content = { ...template.content };
        this.saving = false;
        this.toastr.success('Document template saved');
        this.cdr.markForCheck();
      },
      error: error => {
        this.saving = false;
        this.toastr.error(error?.error?.message || 'Failed to save the document template');
        this.cdr.markForCheck();
      },
    });
  }

  preview(): void {
    const previewWindow = window.open('', '_blank');
    this.previewing = true;
    this.documentService.previewTemplate('asset_delivery', this.content).subscribe({
      next: blob => {
        this.previewing = false;
        const url = URL.createObjectURL(blob);
        if (previewWindow) {
          previewWindow.location.href = url;
        } else {
          const link = document.createElement('a');
          link.href = url;
          link.download = 'document-template-preview.pdf';
          link.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        this.cdr.markForCheck();
      },
      error: error => {
        this.previewing = false;
        previewWindow?.close();
        this.toastr.error(error?.error?.message || 'Failed to generate a preview');
        this.cdr.markForCheck();
      },
    });
  }

  uploadLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploading = true;
    this.documentService.uploadLogo('asset_delivery', file).subscribe({
      next: template => {
        this.logoUrl = template.logoUrl || null;
        this.uploading = false;
        input.value = '';
        this.toastr.success('Company logo uploaded');
        this.cdr.markForCheck();
      },
      error: error => {
        this.uploading = false;
        input.value = '';
        this.toastr.error(error?.error?.message || 'Failed to upload the logo');
        this.cdr.markForCheck();
      },
    });
  }

  removeLogo(): void {
    if (!this.logoUrl || !confirm('Remove the company logo from the template?')) return;
    this.documentService.removeLogo('asset_delivery').subscribe({
      next: () => {
        this.logoUrl = null;
        this.toastr.success('Company logo removed');
        this.cdr.markForCheck();
      },
      error: () => {
        this.toastr.error('Failed to remove the logo');
        this.cdr.markForCheck();
      },
    });
  }

  uploadSignature(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingSignature = true;
    this.documentService.uploadSignature('asset_delivery', file).subscribe({
      next: template => {
        this.signatureUrl = template.signatureUrl || null;
        this.uploadingSignature = false;
        input.value = '';
        this.toastr.success('IT representative signature uploaded');
        this.cdr.markForCheck();
      },
      error: error => {
        this.uploadingSignature = false;
        input.value = '';
        this.toastr.error(error?.error?.message || 'Failed to upload the signature');
        this.cdr.markForCheck();
      },
    });
  }

  removeSignature(): void {
    if (!this.signatureUrl || !confirm('Remove the IT representative signature from the template?')) return;
    this.documentService.removeSignature('asset_delivery').subscribe({
      next: () => {
        this.signatureUrl = null;
        this.toastr.success('IT representative signature removed');
        this.cdr.markForCheck();
      },
      error: () => {
        this.toastr.error('Failed to remove the signature');
        this.cdr.markForCheck();
      },
    });
  }
}
