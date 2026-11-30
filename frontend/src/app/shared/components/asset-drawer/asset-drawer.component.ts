import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, HostListener, inject, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { Observable, Subscription } from 'rxjs';
import { Asset, AssetService } from '../../../core/services/asset.service';
import { Assignment, AssignmentService } from '../../../core/services/assignment.service';
import { DIRECT_LAPTOP_TRANSFER_MESSAGE, isDamagedStatus, isDirectLaptopTransfer, isLaptopAssignmentFromStock, isLaptopCategory, isRemovedStatus, isStockStatus } from '../../../core/utils/asset-rules';
import { Location, MasterDataService, Status } from '../../../core/services/master-data.service';
import { User, UserService } from '../../../core/services/user.service';
import { PermissionsService } from '../../../core/services/permissions.service';
import { ConfirmationModalComponent } from '../confirmation-modal/confirmation-modal.component';
import { AssetLabelModalComponent } from '../asset-label-modal/asset-label-modal.component';
import { AssetAttachmentsComponent } from '../asset-attachments/asset-attachments.component';
import { AuthenticatedAssetImageComponent } from '../authenticated-asset-image/authenticated-asset-image.component';

@Component({
  selector: 'app-asset-drawer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, LucideAngularModule, ConfirmationModalComponent, AssetLabelModalComponent, AssetAttachmentsComponent, AuthenticatedAssetImageComponent],
  templateUrl: './asset-drawer.component.html',
  styleUrls: ['./asset-drawer.component.css']
})
export class AssetDrawerComponent implements OnInit, OnChanges, OnDestroy {
  @Input() assetId: string | null = null;
  @Input() isOpen = false;
  @Output() close = new EventEmitter<void>();
  @Output() updated = new EventEmitter<void>();
  @Output() openUserDetail = new EventEmitter<string>();

  private assetService = inject(AssetService);
  private assignmentService = inject(AssignmentService);
  private cdr = inject(ChangeDetectorRef);
  private masterDataService = inject(MasterDataService);
  private userService = inject(UserService);
  private toastr = inject(ToastrService);
  private router = inject(Router);
  readonly permissions = inject(PermissionsService);

  private assetSub?: Subscription;
  private openTimestamp = 0;

  asset: any | null = null;
  loading = false;
  actionLoading = false;
  @Input() users: User[] = [];
  statuses: Status[] = [];
  locations: Location[] = [];

  // Inline Assignment Form State (No overlapping popup!)
  isAssigning = false;
  selectedNewUserId: string = '';
  userFilterQuery: string = '';

  // Return to Stock Confirmation
  showReturnConfirmModal = false;

  // Assignment / Transfer Confirmation
  showAssignConfirmModal = false;
  assignConfirmTitle = 'Confirm Assignment';
  assignConfirmMessage = '';
  confirmButtonText = 'Confirm Assignment';

  activeTab: 'details' | 'history' = 'details';
  assignments: Assignment[] = [];

  // Stock laptop duplicate warning (direct transfers are blocked by shared rule).
  showLaptopWarningModal = false;
  laptopWarningMessage = '';
  pendingAssignUserId = '';

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen) {
      this.close.emit();
    }
  }

  ngOnInit(): void {
    if (this.isOpen) {
      this.ensureMasterData();
      if (this.assetId) {
        this.loadAsset();
      }
    }
  }

  ngOnDestroy(): void {
    if (this.assetSub) {
      this.assetSub.unsubscribe();
      this.assetSub = undefined;
    }
    if (this.copySerialTimeout) {
      clearTimeout(this.copySerialTimeout);
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen']) {
      if (this.isOpen) {
        this.openTimestamp = Date.now();
        this.ensureMasterData();
      } else {
        // Drawer closed — cancel any pending in-flight request
        if (this.assetSub) {
          this.assetSub.unsubscribe();
          this.assetSub = undefined;
        }
        this.loading = false;
        this.asset = null;
      }
    }
    if (this.isOpen && (changes['assetId'] || changes['isOpen']) && this.assetId) {
      this.openTimestamp = Date.now();
      this.isAssigning = false;
      this.selectedNewUserId = '';
      this.userFilterQuery = '';
      this.activeTab = 'details';
      this.assignments = [];
      this.loadAsset();
      this.cdr.markForCheck();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    // Avoid instant backdrop close if click occurred within 250ms of opening
    if (Date.now() - this.openTimestamp < 250) {
      return;
    }
    if (event.target === event.currentTarget) {
      this.close.emit();
    }
  }

  ensureMasterData(): void {
    if (!this.users || this.users.length === 0) {
      this.userService.getUsers().subscribe(u => this.users = u);
    }
    if (!this.statuses || this.statuses.length === 0) {
      this.masterDataService.getStatuses().subscribe(s => this.statuses = s);
    }
    if (!this.locations || this.locations.length === 0) {
      this.masterDataService.getLocations().subscribe(l => this.locations = l);
    }
  }

  loadAsset(): void {
    if (!this.assetId) return;

    // Cancel any previous request still in flight to prevent race conditions
    if (this.assetSub) {
      this.assetSub.unsubscribe();
      this.assetSub = undefined;
    }

    this.loading = true;
    this.asset = null;

    this.assetSub = this.assetService.getAsset(this.assetId).subscribe({
      next: (data: any) => {
        this.asset = (data && data.data) ? data.data : data;
        this.assignments = this.asset?.assignments || [];
        this.loadAssignments();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        const raw = (this.assetId || '').trim();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
        if (raw && !isUuid) {
          this.assetService.getAssets({ search: raw, limit: 1 }).subscribe({
            next: (searchRes) => {
              if (searchRes?.data && searchRes.data.length > 0) {
                this.asset = searchRes.data[0];
                this.loading = false;
                this.cdr.markForCheck();
              } else {
                this.toastr.error('Asset not found');
                this.loading = false;
                this.cdr.markForCheck();
              }
            },
            error: () => {
              this.toastr.error('Failed to load asset details');
              this.loading = false;
              this.cdr.markForCheck();
            }
          });
          return;
        }
        console.error('Failed to load asset in drawer:', err);
        this.toastr.error('Failed to load asset details');
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  private loadAssignments(): void {
    if (!this.assetId) return;
    this.assignmentService.getAssignments(this.assetId).subscribe({
      next: assignments => {
        this.assignments = assignments;
        this.cdr.markForCheck();
      },
      error: () => {
        // Keep the assignments embedded in the asset response when offline.
      }
    });
  }

  copiedSerial = false;
  private copySerialTimeout: any;

  copySerial(): void {
    if (this.asset?.serialNumber) {
      const finish = () => {
        this.toastr.success('Serial Number copied to clipboard');
        this.copiedSerial = true;
        if (this.copySerialTimeout) clearTimeout(this.copySerialTimeout);
        this.copySerialTimeout = setTimeout(() => {
          this.copiedSerial = false;
        }, 2000);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(this.asset.serialNumber).then(finish).catch(() => { this.fallbackCopy(this.asset.serialNumber); finish(); });
      } else {
        this.fallbackCopy(this.asset.serialNumber); finish();
      }
    }
  }

  private fallbackCopy(text: string) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch { this.toastr.error('Failed to copy'); }
  }

  // Status Helpers
  isAvailableStock(): boolean {
    if (this.asset?.assignedUserId) return false;
    return isStockStatus(this.asset?.status);
  }

  isDamaged(): boolean {
    return isDamagedStatus(this.asset?.status);
  }

  isRemoved(): boolean {
    return isRemovedStatus(this.asset?.status);
  }

  getStatusBadgeClass(statusName?: string): string {
    const name = (statusName || this.asset?.status?.name || '').toLowerCase();
    if (name.includes('stock') || name.includes('available')) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (name.includes('use') || name.includes('assigned')) {
      return 'bg-blue-50 text-blue-700 border-blue-200';
    }
    if (name.includes('service') || name.includes('maintenance') || name.includes('repair')) {
      return 'bg-amber-50 text-amber-800 border-amber-200';
    }
    if (name.includes('damaged') || name.includes('broken')) {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    if (name.includes('removed') || name.includes('retired') || name.includes('disposed')) {
      return 'bg-slate-100 text-slate-600 border-slate-200';
    }
    return 'bg-purple-50 text-purple-700 border-purple-200';
  }

  getStatusDotClass(statusName?: string): string {
    const name = (statusName || this.asset?.status?.name || '').toLowerCase();
    if (name.includes('stock') || name.includes('available')) {
      return 'bg-emerald-500 ring-2 ring-emerald-200 animate-pulse';
    }
    if (name.includes('use') || name.includes('assigned')) {
      return 'bg-blue-500';
    }
    if (name.includes('service') || name.includes('maintenance')) {
      return 'bg-amber-500';
    }
    if (name.includes('damaged')) {
      return 'bg-rose-500';
    }
    if (name.includes('removed') || name.includes('retired')) {
      return 'bg-slate-400';
    }
    return 'bg-purple-500';
  }

  // Quick Status Change from Drawer
  onStatusChange(newStatusId: string): void {
    if (!this.permissions.canManageAssets || !this.asset?.id || !newStatusId || newStatusId === this.asset.statusId) return;
    this.actionLoading = true;

    this.assetService.updateAsset(this.asset.id, { statusId: newStatusId }).subscribe({
      next: () => {
        const found = this.statuses.find(s => s.id === newStatusId);
        this.toastr.success(`Status changed to ${found?.name || 'Updated'}`);
        this.actionLoading = false;
        this.loadAsset();
        this.updated.emit();
      },
      error: () => {
        this.toastr.error('Failed to change status');
        this.actionLoading = false;
      }
    });
  }

  // 1-Click Move to Stock (Available)
  moveToStock(): void {
    if (!this.permissions.canManageAssets || !this.asset?.id) return;
    const availableStatus = this.statuses.find(status => isStockStatus(status));
    if (!availableStatus) return;

    this.actionLoading = true;

    this.assetService.updateAsset(this.asset.id, {
      statusId: availableStatus.id,
      assignedUserId: null
    }).subscribe({
      next: () => {
        this.toastr.success(`Asset "${this.asset.name}" is now Available in Stock`);
        this.actionLoading = false;
        this.loadAsset();
        this.updated.emit();
      },
      error: () => {
        this.toastr.error('Failed to move asset to stock');
        this.actionLoading = false;
      }
    });
  }

  // Quick Action: Return to Stock
  confirmReturnToStock(): void {
    if (!this.permissions.canManageAssets || !this.asset?.id) return;
    this.actionLoading = true;
    const activeAssignment = this.assignments.find(assignment => !assignment.returnedAt);
    const request: Observable<any> = activeAssignment
      ? this.assignmentService.updateAssignment(activeAssignment.id, { returnedAt: new Date().toISOString() })
      : this.assetService.updateAsset(this.asset.id, { assignedUserId: null });

    request.subscribe({
      next: () => {
        this.toastr.success(`Asset "${this.asset.name}" returned to stock`);
        this.actionLoading = false;
        this.showReturnConfirmModal = false;
        this.loadAsset();
        this.updated.emit();
      },
      error: (error: any) => {
        this.toastr.error(error?.error?.message || 'Failed to return asset to stock');
        this.actionLoading = false;
      }
    });
  }

  // Inline Quick Assign Handlers
  openInlineAssign(): void {
    if (!this.permissions.canManageAssets) return;
    this.selectedNewUserId = '';
    this.userFilterQuery = '';
    this.isAssigning = true;
  }

  cancelInlineAssign(): void {
    this.isAssigning = false;
    this.selectedNewUserId = '';
    this.userFilterQuery = '';
  }

  get filteredUsers(): User[] {
    if (!this.userFilterQuery) return this.users;
    const q = this.userFilterQuery.toLowerCase();
    return this.users.filter(u => u.name.toLowerCase().includes(q) || (u.email && u.email.toLowerCase().includes(q)));
  }

  submitInlineAssignment(): void {
    if (!this.permissions.canManageAssets || !this.asset?.id || !this.selectedNewUserId) return;
    if (isDirectLaptopTransfer(this.asset, this.selectedNewUserId)) {
      this.toastr.error(DIRECT_LAPTOP_TRANSFER_MESSAGE, 'Transfer Blocked', { timeOut: 6000 });
      return;
    }

    const selectedUser = this.users.find(u => u.id === this.selectedNewUserId);
    if (isLaptopAssignmentFromStock(this.asset, this.selectedNewUserId)) {
      this.actionLoading = true;
      this.assetService.getAssets({ assignedUserId: this.selectedNewUserId }).subscribe({
        next: (res: any) => {
          this.actionLoading = false;
          const existingLaptop = res.data.find((asset: any) => asset.id !== this.asset!.id && isLaptopCategory(asset.category?.name));
          if (existingLaptop) {
            this.pendingAssignUserId = this.selectedNewUserId;
            this.laptopWarningMessage = `${selectedUser?.name || 'This employee'} already has a laptop assigned (Serial: ${existingLaptop.serialNumber || 'N/A'}). Do you want to proceed?`;
            this.showLaptopWarningModal = true;
          } else {
            this.promptAssignConfirm(selectedUser);
          }
          this.cdr.markForCheck();
        },
        error: () => {
          this.actionLoading = false;
          this.promptAssignConfirm(selectedUser);
          this.cdr.markForCheck();
        }
      });
      return;
    }

    this.promptAssignConfirm(selectedUser);
  }

  private promptAssignConfirm(selectedUser?: User): void {
    const isTransfer = !!this.asset?.assignedUserId;
    const isLaptop = isLaptopCategory(this.asset?.category?.name);
    if (isTransfer) {
      this.assignConfirmTitle = isLaptop ? 'Confirm Laptop Transfer' : 'Confirm Asset Transfer';
      this.assignConfirmMessage = `Are you sure you want to transfer "${this.asset.name}" from "${this.asset.assignedUser?.name || 'Current User'}" to "${selectedUser?.name || 'selected employee'}"?`;
      this.confirmButtonText = 'Transfer Asset';
    } else {
      this.assignConfirmTitle = isLaptop ? 'Confirm Laptop Assignment' : 'Confirm Asset Assignment';
      this.assignConfirmMessage = `Are you sure you want to assign "${this.asset.name}" to "${selectedUser?.name || 'selected employee'}"?`;
      this.confirmButtonText = 'Assign Asset';
    }
    this.showAssignConfirmModal = true;
  }

  confirmAssignmentAction(): void {
    if (!this.permissions.canManageAssets) return;
    this.showAssignConfirmModal = false;
    if (this.selectedNewUserId) {
      this.executeAssignUser(this.selectedNewUserId);
    }
  }

  confirmLaptopOverride(): void {
    if (!this.permissions.canManageAssets) return;
    this.showLaptopWarningModal = false;
    if (this.pendingAssignUserId) {
      const selectedUser = this.users.find(u => u.id === this.pendingAssignUserId);
      this.promptAssignConfirm(selectedUser);
      this.pendingAssignUserId = '';
    }
  }

  private executeAssignUser(userId: string): void {
    if (!this.permissions.canManageAssets || !this.asset?.id) return;
    this.actionLoading = true;
    const targetUser = this.users.find(u => u.id === userId);

    this.assignmentService.createAssignment({
      assetId: this.asset.id,
      userId,
      assignedAt: new Date().toISOString()
    }).subscribe({
      next: () => {
        this.toastr.success(`Asset assigned to ${targetUser?.name || 'User'}`);
        this.actionLoading = false;
        this.isAssigning = false;
        this.selectedNewUserId = '';
        this.loadAsset();
        this.updated.emit();
      },
      error: (err: any) => {
        this.toastr.error(err?.error?.message || 'Failed to assign asset');
        this.actionLoading = false;
      }
    });
  }

  showPrintModal = false;

  printLabel(): void {
    if (!this.asset) return;
    this.showPrintModal = true;
  }

  closePrintModal(): void {
    this.showPrintModal = false;
  }

  navigateToEdit(): void {
    if (this.permissions.canManageAssets && this.asset?.id) {
      this.close.emit();
      this.router.navigate(['/assets', this.asset.id, 'edit']);
    }
  }

  onUserClick(userId: string): void {
    this.openUserDetail.emit(userId);
  }
}
