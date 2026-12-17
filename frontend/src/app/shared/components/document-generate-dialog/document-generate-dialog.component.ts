import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { DocumentService } from '../../../core/services/document.service';
import { DialogComponent } from '../dialog/dialog.component';
import { SearchableSelectComponent } from '../searchable-select/searchable-select.component';

@Component({
  selector: 'app-document-generate-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, DialogComponent, SearchableSelectComponent],
  templateUrl: './document-generate-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentGenerateDialogComponent {
  @Input() asset: any | null = null;
  @Input() employee: any | null = null;
  @Input() assets: any[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() generated = new EventEmitter<any>();

  private documentService = inject(DocumentService);
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);

  selectedAssetId = '';
  generating = false;
  previewing = false;
  form = this.emptyForm();

  get assetOptions(): Array<{ id: string; name: string }> {
    return this.assets.map(asset => ({ id: asset.id, name: `${asset.name} (${asset.serialNumber})` }));
  }

  get selectedAsset(): any | null {
    return this.asset?.id === this.selectedAssetId
      ? this.asset
      : (this.assets.find(asset => asset.id === this.selectedAssetId) || null);
  }

  get selectedEmployee(): any | null {
    return this.employee || this.selectedAsset?.assignedUser || null;
  }

  get selectedEmployeeId(): string | null {
    return this.selectedEmployee?.id || this.selectedAsset?.assignedUserId || null;
  }

  get canSubmit(): boolean {
    return !!this.selectedAsset && !!this.selectedEmployeeId && !this.generating && !this.previewing;
  }

  ngOnInit(): void {
    const preselected = this.asset || (this.assets.length === 1 ? this.assets[0] : null);
    this.selectedAssetId = preselected?.id || '';
    this.applyAssetDefaults(preselected);
    this.loadGenerateDefaults(preselected?.id);
  }

  onAssetChange(): void {
    this.applyAssetDefaults(this.selectedAsset);
    this.loadGenerateDefaults(this.selectedAsset?.id);
  }

  preview(): void {
    if (!this.canSubmit || !this.selectedAsset) return;
    const previewWindow = window.open('', '_blank');
    this.previewing = true;
    this.documentService.preview(this.payload()).subscribe({
      next: blob => {
        this.previewing = false;
        const url = URL.createObjectURL(blob);
        if (previewWindow) {
          previewWindow.location.href = url;
        } else {
          const link = document.createElement('a');
          link.href = url;
          link.download = 'delivery-document-preview.pdf';
          link.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        this.cdr.markForCheck();
      },
      error: error => {
        this.previewing = false;
        previewWindow?.close();
        setTimeout(() => {
          this.toastr.error(error?.error?.message || 'Failed to generate the preview');
          this.cdr.markForCheck();
        }, 0);
      },
    });
  }

  generate(): void {
    if (!this.canSubmit || !this.selectedAsset) return;
    this.generating = true;
    this.documentService.generate(this.payload()).subscribe({
      next: document => {
        this.generating = false;
        // Defer so the toast and parent refresh are not created during the
        // click/HTTP change-detection cycle (ngx-toastr NG0100).
        setTimeout(() => {
          this.toastr.success('Delivery document generated');
          this.generated.emit(document);
          this.close.emit();
          this.cdr.markForCheck();
        }, 0);
      },
      error: error => {
        this.generating = false;
        setTimeout(() => {
          this.toastr.error(error?.error?.message || 'Failed to generate the delivery document');
          this.cdr.markForCheck();
        }, 0);
      },
    });
  }

  trackByAsset(_index: number, option: { id: string }): string {
    return option.id;
  }

  private payload() {
    return {
      assetId: this.selectedAsset!.id,
      employeeId: this.selectedEmployeeId || undefined,
      deliveryDate: this.form.deliveryDate || undefined,
      manufacturer: this.form.manufacturer || undefined,
      model: this.form.model || undefined,
      deviceName: this.form.deviceName || undefined,
      chargerIncluded: this.form.chargerIncluded,
      accessories: this.form.accessories || undefined,
      employeeName: this.form.employeeName?.trim() || undefined,
      itRepresentativeName: this.form.itRepresentativeName?.trim() || undefined,
    };
  }

  private loadGenerateDefaults(assetId?: string): void {
    this.documentService.generateDefaults(assetId).subscribe({
      next: defaults => {
        this.form.employeeName = defaults.employeeName || this.selectedEmployee?.name || '';
        this.form.itRepresentativeName = defaults.itRepresentativeName || '';
        this.cdr.markForCheck();
      },
      error: () => {
        this.form.employeeName = this.selectedEmployee?.name || '';
      },
    });
  }

  private applyAssetDefaults(asset: any | null): void {
    const today = new Date().toISOString().slice(0, 10);
    this.form = {
      deliveryDate: today,
      manufacturer: asset?.manufacturer || (asset?.name ? String(asset.name).split(/\s+/)[0] : ''),
      model: asset?.model || asset?.name || '',
      deviceName: asset?.deviceName || this.defaultDeviceName(asset),
      chargerIncluded: !!asset?.chargerIncluded,
      accessories: asset?.accessories || '',
      employeeName: this.selectedEmployee?.name || '',
      itRepresentativeName: '',
    };
  }

  private defaultDeviceName(asset: any | null): string {
    if (!asset?.serialNumber) return '';
    const category = (asset.category?.name || '').toLowerCase();
    const prefix = category.includes('laptop') ? 'L'
      : category.includes('desktop') ? 'D'
        : category.includes('monitor') ? 'M'
          : 'A';
    return `ICCE-${prefix}-${asset.serialNumber}`;
  }

  private emptyForm() {
    return {
      deliveryDate: '',
      manufacturer: '',
      model: '',
      deviceName: '',
      chargerIncluded: false,
      accessories: '',
      employeeName: '',
      itRepresentativeName: '',
    };
  }
}
