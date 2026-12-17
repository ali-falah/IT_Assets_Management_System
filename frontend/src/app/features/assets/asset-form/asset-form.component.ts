import { Location as AngularLocation, CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, HostListener, inject, OnDestroy, OnInit, ChangeDetectorRef, NgZone, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { forkJoin, Subscription } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { AssetService } from '../../../core/services/asset.service';
import { Category, Location, MasterDataService, Status } from '../../../core/services/master-data.service';
import { User, UserService } from '../../../core/services/user.service';
import { PermissionsService } from '../../../core/services/permissions.service';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { ConfirmationModalComponent } from '../../../shared/components/confirmation-modal/confirmation-modal.component';
import { DIRECT_LAPTOP_TRANSFER_MESSAGE, isDirectLaptopTransfer, isLaptopAssignmentFromStock, isLaptopCategory } from '../../../core/utils/asset-rules';
import { PageHeaderService } from '../../../core/services/page-header.service';
import { PageHeaderActionsDirective } from '../../../shared/directives/page-header-actions.directive';
import { AssetAttachmentsComponent } from '../../../shared/components/asset-attachments/asset-attachments.component';
import { AuthenticatedAssetImageComponent } from '../../../shared/components/authenticated-asset-image/authenticated-asset-image.component';
import { DocumentGenerateDialogComponent } from '../../../shared/components/document-generate-dialog/document-generate-dialog.component';
import { DocumentListComponent } from '../../../shared/components/document-list/document-list.component';

const DRAFT_KEY = 'asset_form_draft';
type AssetFormTab = 'details' | 'documents' | 'history';

@Component({
  selector: 'app-asset-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LucideAngularModule, SearchableSelectComponent, ConfirmationModalComponent, PageHeaderActionsDirective, AssetAttachmentsComponent, AuthenticatedAssetImageComponent, DocumentGenerateDialogComponent, DocumentListComponent],
  templateUrl: './asset-form.component.html',
  styleUrls: ['./asset-form.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssetFormComponent implements OnInit, OnDestroy {
  private pageHeaderService = inject(PageHeaderService);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(AngularLocation);
  private assetService = inject(AssetService);
  private masterDataService = inject(MasterDataService);
  private userService = inject(UserService);
  private toastr = inject(ToastrService);
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);
  readonly permissions = inject(PermissionsService);

  assetForm!: FormGroup;
  isEditMode = false;
  assetId: string | null = null;
  loading = false;
  activeTab: AssetFormTab = 'details';
  
  categories: Category[] = [];
  locations: Location[] = [];
  statuses: Status[] = [];
  users: User[] = [];
  
  selectedFile: File | null = null;
  imageUrl: string | null = null;
  fullAsset: any | null = null;
  showLaptopWarningModal = false;
  pendingSubmission: any = null;
  laptopWarningMessage = '';

  // Draft auto-save
  draftInfo: { savedAt: Date; data: any } | null = null;
  showDraftBanner = false;
  private formSub?: Subscription;
  private statusSub?: Subscription;

  // Drag & Drop
  isDragging = false;

  // Delivery document dialog
  showGenerateDialog = false;
  deliveryExpanded = false;
  private pendingGenerate = false;
  @ViewChild(DocumentListComponent) private documentList?: DocumentListComponent;

  // Unsaved changes handling
  private pendingLeave: ((value: boolean) => void) | null = null;
  showLeaveConfirm = false;

  // Serial availability check
  serialTaken = false;
  serialChecking = false;

  ngOnInit() {
    this.initForm();
    this.loadMasterData();
    this.updateHeader();
    this.statusSub = this.assetForm.get('assignedUserId')?.valueChanges.subscribe(() => this.syncStatusLock());

    this.assetId = this.route.snapshot.paramMap.get('id');
    if (this.assetId) {
      this.isEditMode = true;
      this.updateHeader();
      this.loadAssetData(this.assetId);
    } else {
      // Check for clone data from navigation state (history.state persists after nav)
      const cloneData = history.state?.['cloneData'];
      if (cloneData) {
        this.assetForm.patchValue({
          name: cloneData.name ? `${cloneData.name} (Copy)` : '',
          categoryId: cloneData.categoryId || '',
          statusId: cloneData.statusId || '',
          locationId: cloneData.locationId || '',
          notes: cloneData.notes || '',
          manufacturer: cloneData.manufacturer || '',
          model: cloneData.model || '',
          deviceName: cloneData.deviceName || '',
          chargerIncluded: !!cloneData.chargerIncluded,
          accessories: cloneData.accessories || ''
          // intentionally exclude serialNumber — must be unique
        });
        this.imageUrl = cloneData.imageUrl || null;
        this.clearDraft(); // don't restore old draft when cloning
      } else {
        const serial = this.route.snapshot.queryParamMap.get('serialNumber');
        if (serial) {
          this.assetForm.patchValue({ serialNumber: serial.toUpperCase() });
        }
        // Check for saved draft
        this.checkForDraft();
      }

      // Auto-save draft on form changes (new mode only)
      this.formSub = this.assetForm.valueChanges.pipe(debounceTime(1500)).subscribe(() => {
        if (!this.isEditMode) this.saveDraft();
      });
    }
  }

  ngOnDestroy() {
    this.formSub?.unsubscribe();
    this.statusSub?.unsubscribe();
  }

  private syncStatusLock(): void {
    const control = this.assetForm?.get('statusId');
    if (!control) return;
    if (this.assignedUserId) {
      control.disable({ emitEvent: false });
    } else {
      control.enable({ emitEvent: false });
    }
    this.cdr.markForCheck();
  }

  // ── Draft Management ──────────────────────────────────────────────

  private checkForDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.data && parsed?.savedAt) {
        this.draftInfo = { savedAt: new Date(parsed.savedAt), data: parsed.data };
        this.showDraftBanner = true;
      }
    } catch { /* ignore */ }
  }

  restoreDraft() {
    if (!this.draftInfo) return;
    this.assetForm.patchValue(this.draftInfo.data);
    this.showDraftBanner = false;
  }

  discardDraft() {
    this.clearDraft();
    this.showDraftBanner = false;
    this.draftInfo = null;
  }

  private saveDraft() {
    try {
      const data = { data: this.assetForm.value, savedAt: Date.now() };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    } catch { /* ignore */ }
  }

  private clearDraft() {
    localStorage.removeItem(DRAFT_KEY);
  }

  // ── Drag & Drop ───────────────────────────────────────────────────

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = true;
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging = false;
    const file = event.dataTransfer?.files[0];
    if (file && file.type.startsWith('image/')) {
      this.processFile(file);
    } else if (file) {
      this.notifyWarning('Only image files are supported for asset photos');
    }
  }

  private processFile(file: File) {
    this.selectedFile = file;
    const reader = new FileReader();
    reader.onload = () => { 
      this.imageUrl = reader.result as string; 
      this.cdr.markForCheck();
    };
    reader.readAsDataURL(file);
  }

  // ── Delivery document helpers ────────────────────────────────────

  get assignedUserId(): string | null {
    return this.assetForm?.get('assignedUserId')?.value || null;
  }

  get canGenerateDelivery(): boolean {
    return this.isEditMode
      && !!this.assetId
      && !!this.assignedUserId
      && this.assignedUserId === (this.fullAsset?.assignedUserId || null);
  }

  get manufacturerFallback(): string {
    const name = (this.assetForm?.get('name')?.value || '').trim();
    return name ? name.split(/\s+/)[0] : '';
  }

  get statusLocked(): boolean {
    return !!this.assetForm?.get('statusId')?.disabled;
  }

  get statusName(): string {
    const statusId = this.assetForm?.get('statusId')?.value;
    return this.statuses.find(status => status.id === statusId)?.name
      || this.fullAsset?.status?.name
      || 'Assigned';
  }

  get deliverySummary(): string {
    return [
      this.effectiveManufacturer,
      this.effectiveModel,
      this.effectiveDeviceName,
    ].filter(Boolean).join(' · ');
  }

  get deliveryUsesFallback(): boolean {
    const form = this.assetForm;
    return !form?.get('manufacturer')?.value
      || !form?.get('model')?.value
      || !form?.get('deviceName')?.value;
  }

  get effectiveManufacturer(): string {
    return (this.assetForm?.get('manufacturer')?.value || '').trim() || this.manufacturerFallback;
  }

  get effectiveModel(): string {
    return (this.assetForm?.get('model')?.value || '').trim() || this.modelFallback;
  }

  get effectiveDeviceName(): string {
    return (this.assetForm?.get('deviceName')?.value || '').trim() || this.deviceNameFallback;
  }

  showFieldError(controlName: string): boolean {
    const control = this.assetForm?.get(controlName);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  checkSerial(): void {
    const serial = (this.assetForm?.get('serialNumber')?.value || '').trim().toUpperCase();
    if (!serial || !this.permissions.canManageAssets) {
      this.serialTaken = false;
      this.serialChecking = false;
      return;
    }
    this.serialChecking = true;
    this.assetService.getAssetBySerial(serial).subscribe({
      next: asset => {
        this.serialTaken = !!asset?.id && asset.id !== this.assetId;
        this.serialChecking = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.serialTaken = false;
        this.serialChecking = false;
        this.cdr.markForCheck();
      },
    });
  }

  focusAssignee(): void {
    const field = document.getElementById('assignee-field');
    field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => field?.querySelector<HTMLElement>('[role="combobox"], input, button')?.focus(), 350);
  }

  get modelFallback(): string {
    return (this.assetForm?.get('name')?.value || '').trim();
  }

  get deviceNameFallback(): string {
    const serial = (this.assetForm?.get('serialNumber')?.value || '').trim();
    if (!serial) return '';
    const categoryName = this.categories.find(
      category => category.id === this.assetForm?.get('categoryId')?.value,
    )?.name || '';
    const category = categoryName.toLowerCase();
    const prefix = category.includes('laptop')
      ? 'L'
      : category.includes('desktop')
        ? 'D'
        : category.includes('monitor')
          ? 'M'
          : 'A';
    return `ICCE-${prefix}-${serial}`;
  }

  get deviceNameFallbackText(): string {
    return this.deviceNameFallback || 'ICCE-L-<serial>';
  }

  get deliveryAsset(): any {
    const form = this.assetForm;
    const assignedUserId = this.assignedUserId;
    const category = this.categories.find(
      item => item.id === form?.get('categoryId')?.value,
    ) || this.fullAsset?.category;
    const assignedUser = this.users.find(user => user.id === assignedUserId)
      || this.fullAsset?.assignedUser
      || null;

    return {
      ...(this.fullAsset || {}),
      id: this.assetId,
      name: form?.get('name')?.value || this.fullAsset?.name || '',
      serialNumber: form?.get('serialNumber')?.value || this.fullAsset?.serialNumber || '',
      manufacturer: form?.get('manufacturer')?.value || '',
      model: form?.get('model')?.value || '',
      deviceName: form?.get('deviceName')?.value || '',
      chargerIncluded: !!form?.get('chargerIncluded')?.value,
      accessories: form?.get('accessories')?.value || '',
      category,
      assignedUserId,
      assignedUser,
    };
  }

  refreshDocuments(): void {
    this.showGenerateDialog = false;
    this.documentList?.load();
  }

  openGenerateDialog(): void {
    if (!this.canGenerateDelivery) return;
    // The dialog and the server must read the same asset values, so save
    // pending edits before opening it.
    if (this.assetForm.dirty) {
      if (this.assetForm.invalid) {
        this.assetForm.markAllAsTouched();
        this.notifyError('Fix the highlighted fields before generating a document.');
        return;
      }
      this.pendingGenerate = true;
      void this.onSubmit(false);
      return;
    }
    this.showGenerateDialog = true;
  }

  // ── Unsaved changes ───────────────────────────────────────────────

  canDeactivate(): boolean | Promise<boolean> {
    if (!this.isEditMode || this.canLeavePage()) return true;
    if (this.showLeaveConfirm) return false;
    this.showLeaveConfirm = true;
    this.cdr.markForCheck();
    return new Promise<boolean>(resolve => {
      this.pendingLeave = resolve;
    });
  }

  private canLeavePage(): boolean {
    return !this.assetForm?.dirty || this.loading;
  }

  confirmLeave(): void {
    this.showLeaveConfirm = false;
    this.assetForm?.markAsPristine();
    this.pendingLeave?.(true);
    this.pendingLeave = null;
  }

  cancelLeave(): void {
    this.showLeaveConfirm = false;
    this.pendingLeave?.(false);
    this.pendingLeave = null;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.isEditMode || this.canLeavePage()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    document.querySelectorAll<HTMLDetailsElement>('details[data-asset-menu][open]').forEach(menu => {
      if (!menu.contains(target)) menu.removeAttribute('open');
    });
  }

  @HostListener('document:keydown.escape')
  closeAssetMenus(): void {
    document.querySelectorAll<HTMLDetailsElement>('details[data-asset-menu][open]')
      .forEach(menu => menu.removeAttribute('open'));
  }

  // ── Standard Methods ──────────────────────────────────────────────

  goBack() {
    this.location.back();
  }

  openHistoryDrawer() {
    this.router.navigate(['/activities'], { queryParams: { serial: this.fullAsset?.serialNumber } });
  }

  initForm() {
    this.assetForm = this.fb.group({
      name: ['', Validators.required],
      serialNumber: ['', Validators.required],
      categoryId: ['', Validators.required],
      statusId: ['', Validators.required],
      locationId: ['', Validators.required],
      assignedUserId: [null],
      notes: [''],
      manufacturer: [''],
      model: [''],
      deviceName: [''],
      chargerIncluded: [false],
      accessories: ['']
    });
  }

  loadMasterData() {
    forkJoin({
      categories: this.masterDataService.getCategories(),
      locations: this.masterDataService.getLocations(),
      statuses: this.masterDataService.getStatuses(),
      users: this.userService.getUsers(),
    }).subscribe({
      next: ({ categories, locations, statuses, users }) => {
        this.categories = [...categories];
        this.locations = [...locations];
        this.statuses = [...statuses];
        this.users = [...users];
        if (!this.isEditMode && this.statuses.length > 0 && !this.assetForm.get('statusId')?.value) {
          this.assetForm.patchValue({ statusId: this.statuses[0].id });
        }
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to load master data', err);
      }
    });
  }

  loadAssetData(id: string, onLoaded?: () => void) {
    this.assetService.getAsset(id).subscribe({
      next: (asset) => {
        this.fullAsset = asset;
        this.assetForm.patchValue({
          name: asset.name,
          serialNumber: asset.serialNumber,
          categoryId: asset.categoryId,
          statusId: asset.status?.id || asset.statusId,
          locationId: asset.locationId,
          assignedUserId: asset.assignedUserId || null,
          notes: asset.notes,
          manufacturer: asset.manufacturer || '',
          model: asset.model || '',
          deviceName: asset.deviceName || '',
          chargerIncluded: !!asset.chargerIncluded,
          accessories: asset.accessories || ''
        });
        if (asset.assignedUserId) {
          this.assetForm.get('statusId')?.disable();
        } else {
          this.assetForm.get('statusId')?.enable();
        }
        
        if (asset.imageUrl) {
          this.imageUrl = asset.imageUrl;
        }
        this.assetForm.markAsPristine();
        this.updateHeader();
        this.cdr.markForCheck();
        this.cdr.detectChanges();
        onLoaded?.();
      },
      error: () => {
        this.notifyError('Failed to load asset details');
        this.router.navigate(['/assets']);
      }
    });
  }

  setActiveTab(tab: AssetFormTab): void {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.cdr.markForCheck();
  }

  private updateHeader(): void {
    this.pageHeaderService.setHeader({
      title: this.isEditMode ? 'Edit Asset' : 'New Asset',
      subtitle: this.isEditMode && this.fullAsset?.serialNumber
        ? `Serial: ${this.fullAsset.serialNumber}`
        : (this.isEditMode ? (this.fullAsset?.name || 'Update asset details') : 'Draft auto-saves'),
      backUrl: '/assets'
    });
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) this.processFile(file);
  }

  removeImage() {
    this.selectedFile = null;
    this.imageUrl = null;
    this.cdr.markForCheck();
  }

  async uploadImage(): Promise<string | null> {
    if (!this.selectedFile) return null;
    
    const formData = new FormData();
    formData.append('file', this.selectedFile);
    formData.append('folder', 'assets');
    
    try {
      const response = await this.http.post<{url: string}>(`${environment.apiUrl}/files/upload`, formData).toPromise();
      return response?.url || null;
    } catch (error) {
      this.notifyError('Image upload failed');
      return null;
    }
  }

  /** Navigate to /assets/new pre-filled with current asset's data (minus serial) */
  duplicateAsset() {
    if (!this.permissions.canManageAssets) return;
    const raw = this.assetForm.getRawValue();
    this.router.navigate(['/assets/new'], {
      state: {
        cloneData: {
          name: raw.name,
          categoryId: raw.categoryId,
          statusId: raw.statusId,
          locationId: raw.locationId,
          notes: raw.notes,
          manufacturer: raw.manufacturer,
          model: raw.model,
          deviceName: raw.deviceName,
          chargerIncluded: raw.chargerIncluded,
          accessories: raw.accessories,
          imageUrl: this.imageUrl
        }
      }
    });
  }

  private notifySuccess(msg: string, title?: string, opts?: any) {
    setTimeout(() => this.toastr.success(msg, title, opts), 0);
  }

  private notifyError(msg: string, title?: string, opts?: any) {
    setTimeout(() => this.toastr.error(msg, title, opts), 0);
  }

  private notifyWarning(msg: string, title?: string, opts?: any) {
    setTimeout(() => this.toastr.warning(msg, title, opts), 0);
  }

  private notifyInfo(msg: string, title?: string, opts?: any) {
    setTimeout(() => this.toastr.info(msg, title, opts), 0);
  }

  async onSubmit(navigateAfterSave: boolean = true) {
    if (!this.permissions.canManageAssets) return;
    if (this.assetForm.invalid) {
      this.assetForm.markAllAsTouched();
      return;
    }
    if (this.serialTaken) {
      this.notifyError('This serial number is already used by another asset.', 'Duplicate Serial');
      return;
    }

    const formValue = { 
      ...this.assetForm.getRawValue(),
      __navigateAfterSave: navigateAfterSave
    };
    if (formValue.serialNumber) {
      formValue.serialNumber = formValue.serialNumber.trim().toUpperCase();
    }

    const assignmentAsset = {
      assignedUserId: this.fullAsset?.assignedUserId || null,
      category: { name: this.categories.find(category => category.id === formValue.categoryId)?.name }
    };
    if (isDirectLaptopTransfer(assignmentAsset, formValue.assignedUserId)) {
      this.pendingGenerate = false;
      this.notifyError(DIRECT_LAPTOP_TRANSFER_MESSAGE, 'Transfer Blocked', { timeOut: 6000 });
      return;
    }
    if (isLaptopAssignmentFromStock(assignmentAsset, formValue.assignedUserId)) {
      this.loading = true;
      this.cdr.markForCheck();
      this.assetService.getAssets({ assignedUserId: formValue.assignedUserId }).subscribe({
        next: (res: any) => {
          this.ngZone.run(() => {
            this.loading = false;
            const existingLaptop = res.data.find((asset: any) => asset.id !== this.assetId && isLaptopCategory(asset.category?.name));
            if (existingLaptop) {
              this.pendingSubmission = formValue;
              this.laptopWarningMessage = `This employee already has a laptop assigned (Serial: ${existingLaptop.serialNumber || 'N/A'}). Do you want to proceed?`;
              this.showLaptopWarningModal = true;
            } else {
              this.executeFormSubmit(formValue);
            }
            this.cdr.markForCheck();
          });
        },
        error: () => this.ngZone.run(() => {
          this.loading = false;
          this.executeFormSubmit(formValue);
          this.cdr.markForCheck();
        })
      });
      return;
    }

    this.executeFormSubmit(formValue);
  }
  async executeFormSubmit(formValue: any) {
    if (!this.permissions.canManageAssets) return;
    const navigateAfterSave = formValue.__navigateAfterSave !== false;
    delete formValue.__navigateAfterSave;

    this.loading = true;
    this.cdr.markForCheck();
    try {
      if (this.selectedFile) {
        const uploadedUrl = await this.uploadImage();
        if (uploadedUrl) {
          formValue.imageUrl = uploadedUrl;
        }
      }
      if (!formValue.imageUrl && this.imageUrl) {
        formValue.imageUrl = this.imageUrl;
      }

      if (this.isEditMode && this.assetId) {
        await this.assetService.updateAsset(this.assetId, formValue).toPromise();
        this.notifySuccess('Asset updated successfully');
        this.clearDraft();
        this.assetForm.markAsPristine();
        if (navigateAfterSave) {
          this.router.navigate(['/assets']);
        } else {
          this.selectedFile = null;
          const openGenerate = this.pendingGenerate;
          this.pendingGenerate = false;
          this.loadAssetData(this.assetId, () => {
            if (!openGenerate) return;
            this.showGenerateDialog = true;
            this.cdr.markForCheck();
          });
        }
      } else {
        const created = await this.assetService.createAsset(formValue).toPromise();
        this.notifySuccess('Asset created successfully');
        this.clearDraft();
        if (navigateAfterSave) {
          this.router.navigate(['/assets']);
        } else if (created?.id) {
          this.router.navigate(['/assets', created.id, 'edit']);
        }
      }
    } catch (error: any) {
      this.pendingGenerate = false;
      this.notifyError(error?.error?.message || (this.isEditMode ? 'Failed to update asset' : 'Failed to create asset'));
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  confirmLaptopAssignment(): void {
    this.showLaptopWarningModal = false;
    if (this.pendingSubmission) {
      this.executeFormSubmit(this.pendingSubmission);
      this.pendingSubmission = null;
    }
  }

  cancelLaptopAssignment(): void {
    this.showLaptopWarningModal = false;
    this.pendingSubmission = null;
    this.pendingGenerate = false;
    this.notifyInfo('Assignment cancelled');
  }

  createNewCategory(name: string) {
    if (!this.permissions.canManageSettings) return;
    this.masterDataService.createCategory({ name }).subscribe({
      next: (category) => {
        this.categories = [...this.categories, category];
        this.assetForm.patchValue({ categoryId: category.id });
        this.notifySuccess(`Category "${name}" created`);
      },
      error: () => this.notifyError('Failed to create category')
    });
  }

  createNewLocation(name: string) {
    if (!this.permissions.canManageSettings) return;
    this.masterDataService.createLocation({ name }).subscribe({
      next: (location) => {
        this.locations = [...this.locations, location];
        this.assetForm.patchValue({ locationId: location.id });
        this.notifySuccess(`Location "${name}" created`);
      },
      error: () => this.notifyError('Failed to create location')
    });
  }
}
