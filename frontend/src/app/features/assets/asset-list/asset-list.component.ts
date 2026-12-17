import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, OnInit, ViewChild, NgZone, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AgGridModule, ICellEditorAngularComp, ICellRendererAngularComp } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, ICellRendererParams } from 'ag-grid-community';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { Observable, Subject, Subscription, combineLatest, forkJoin } from 'rxjs';
import { debounceTime, distinctUntilChanged, take } from 'rxjs/operators';
import { Asset, AssetService } from '../../../core/services/asset.service';
import { AssignmentService } from '../../../core/services/assignment.service';
import { escapeHtml } from '../../../core/utils/escape-html';
import { DIRECT_LAPTOP_TRANSFER_MESSAGE, isDirectLaptopTransfer, isLaptopAssignmentFromStock, isLaptopCategory } from '../../../core/utils/asset-rules';
import { getStatusBadgeClass, getStatusDotClass, getStatusOrder, getStatusTone } from '../../../core/utils/status-colors';
import { Location, MasterDataService, Status } from '../../../core/services/master-data.service';
import { User, UserService } from '../../../core/services/user.service';
import { PermissionsService } from '../../../core/services/permissions.service';
import { ConfirmationModalComponent } from '../../../shared/components/confirmation-modal/confirmation-modal.component';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { AssetImportComponent } from '../asset-import/asset-import.component';
import { UserDetailDialogComponent } from '../../users/user-detail-dialog/user-detail-dialog.component';
import { AssetDrawerComponent } from '../../../shared/components/asset-drawer/asset-drawer.component';
import { UserHoverCardComponent } from '../../../shared/components/user-hover-card/user-hover-card.component';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule],
  template: `
    <div class="flex items-center justify-between w-full h-full group pr-2">
      <div class="flex items-center space-x-2.5 truncate">
        <div *ngIf="params?.data?.category" class="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-600 border border-indigo-100 shadow-2xs"
             [title]="params.data.category.name">
          <lucide-icon [name]="params.data.category.icon || 'laptop'" [size]="14"></lucide-icon>
        </div>
        <a *ngIf="permissions.canManageAssets" [routerLink]="['/assets', params?.data?.id, 'edit']"
           class="text-slate-800 hover:text-primary hover:underline font-bold transition-all truncate text-left cursor-pointer outline-none"
           title="Edit Asset">
          {{ params.value }}
        </a>
        <span *ngIf="!permissions.canManageAssets" class="text-slate-800 font-bold truncate">{{ params.value }}</span>
      </div>
      <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button 
          type="button"
          (click)="openDrawer($event)"
          class="p-1 hover:bg-indigo-50 rounded text-slate-400 hover:text-primary transition-all cursor-pointer"
          title="Quick Inspect Drawer"
          aria-label="Quick inspect asset">
          <lucide-icon name="panel-right" [size]="13"></lucide-icon>
        </button>
        <button 
          type="button"
          (click)="copyName($event)" 
          class="p-1 rounded transition-all cursor-pointer" 
          [ngClass]="copied ? 'bg-emerald-50 text-emerald-600' : 'hover:bg-slate-100 text-slate-400 hover:text-primary'"
          [title]="copied ? 'Copied!' : 'Copy Name'"
          aria-label="Copy asset name"
        >
          <lucide-icon [name]="copied ? 'check' : 'copy'" [size]="13"></lucide-icon>
        </button>
      </div>
    </div>
  `
})
export class AssetNameRenderer implements ICellRendererAngularComp {
  params: any;
  copied = false;
  private copyTimeout: any;
  private toastr = inject(ToastrService);
  private cdr = inject(ChangeDetectorRef);
  readonly permissions = inject(PermissionsService);

  agInit(params: ICellRendererParams): void { this.params = params; }
  refresh(params: ICellRendererParams): boolean { this.params = params; return true; }

  openDrawer(event: MouseEvent) {
    event.stopPropagation();
    event.preventDefault();
    if (this.params?.data?.id && this.params?.context?.componentParent) {
      this.params.context.componentParent.openAssetDrawer(this.params.data.id);
    }
  }

  copyName(event: MouseEvent) {
    event.stopPropagation();
    event.preventDefault();
    if (this.params?.value) {
      const finish = () => {
        this.toastr.success('Asset Name copied to clipboard');
        this.copied = true;
        this.cdr.detectChanges();
        if (this.copyTimeout) clearTimeout(this.copyTimeout);
        this.copyTimeout = setTimeout(() => {
          this.copied = false;
          this.cdr.detectChanges();
        }, 2000);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(this.params.value).then(finish).catch(() => { this.fallbackCopy(this.params.value); finish(); });
      } else {
        this.fallbackCopy(this.params.value); finish();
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
}

@Component({
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="flex items-center gap-1.5 group/assign w-full h-full">
      <span *ngIf="!params?.data?.assignedUserId" class="text-slate-400 text-xs font-medium">Unassigned</span>
      <button *ngIf="params?.data?.assignedUserId" 
        data-user-hover="true"
        (click)="openDetail($event)"
        (mouseenter)="onHover($event)"
        (mouseleave)="onLeave()"
        class="text-primary hover:underline font-semibold cursor-pointer text-left truncate outline-none"
        title="View User Details"
        aria-label="View user details">
        {{ params.value }}
      </button>
      <span *ngIf="permissions.canManageAssets" class="opacity-0 group-hover/assign:opacity-100 text-[10px] text-slate-400 transition-opacity ml-auto">double-click to edit</span>
    </div>
  `
})
export class AssignedUserRenderer implements ICellRendererAngularComp {
  params: any;
  readonly permissions = inject(PermissionsService);

  agInit(params: ICellRendererParams): void { this.params = params; }
  refresh(params: ICellRendererParams): boolean { this.params = params; return true; }

  openDetail(event: MouseEvent) {
    event.stopPropagation();
    if (this.params?.data?.assignedUserId && this.params?.context?.componentParent) {
      this.params.context.componentParent.openUserDialog(this.params.data.assignedUserId);
    }
  }

  onHover(event: MouseEvent) {
    if (this.params?.data?.assignedUserId && this.params?.context?.componentParent) {
      this.params.context.componentParent.onUserHover(this.params.data.assignedUserId, event);
    }
  }

  onLeave() {
    if (this.params?.context?.componentParent) {
      this.params.context.componentParent.onUserHoverLeave();
    }
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden p-2 w-64 animate-in fade-in zoom-in duration-200"
         (click)="$event.stopPropagation()">
      <div class="relative mb-2">
        <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
          <lucide-icon 
            name="search" 
            [size]="14" 
          ></lucide-icon>
        </div>
        <input 
          #searchInput
          type="text" 
          [(ngModel)]="searchTerm" 
          (ngModelChange)="onSearchChange()"
          (keydown.enter)="onEnterPressed($event)"
          [placeholder]="'Search...'" 
          class="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-white transition-all"
        >
      </div>
      <div class="max-h-48 overflow-y-auto custom-scrollbar py-1">
        <div 
          *ngFor="let item of filteredItems" 
          (click)="selectItem(item)"
          class="px-3 py-2 text-xs hover:bg-indigo-50/50 cursor-pointer flex items-center justify-between transition-colors rounded-md"
          [class.bg-indigo-50]="selectedValue === item"
          [class.text-primary]="selectedValue === item"
          [class.font-semibold]="selectedValue === item"
        >
          <span class="truncate">{{ item }}</span>
          <lucide-icon *ngIf="selectedValue === item" name="check" [size]="12"></lucide-icon>
        </div>
        <div *ngIf="filteredItems.length === 0" class="px-3 py-4 text-center text-xs text-slate-400">
          No results found
        </div>
      </div>
    </div>
  `,
  styles: [`
    .animate-in {
      animation: enter 0.15s ease-out;
    }
    @keyframes enter {
      from { opacity: 0; transform: translateY(-5px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
  `]
})
export class SearchableCellEditorComponent implements ICellEditorAngularComp {
  params: any;
  searchTerm = '';
  values: string[] = [];
  selectedValue: string = '';

  private cdr = inject(ChangeDetectorRef);
  @ViewChild('searchInput', { static: false }) searchInput?: ElementRef;

  agInit(params: any): void {
    this.params = params;
    let vals: string[] = [];
    if (Array.isArray(params.values)) {
      vals = params.values;
    } else if (typeof params.values === 'function') {
      const res = params.values(params);
      vals = Array.isArray(res) ? res : (res?.values || []);
    } else if (typeof params.colDef?.cellEditorParams === 'function') {
      const res = params.colDef.cellEditorParams(params);
      vals = Array.isArray(res) ? res : (res?.values || []);
    } else if (Array.isArray(params.colDef?.cellEditorParams?.values)) {
      vals = params.colDef.cellEditorParams.values;
    }
    this.values = vals;
    this.selectedValue = params.value || '';
    if (!this.selectedValue && this.values.includes('Unassigned')) {
      this.selectedValue = 'Unassigned';
    }
    this.cdr.markForCheck();
    setTimeout(() => {
      if (this.searchInput?.nativeElement) {
        this.searchInput.nativeElement.focus();
      }
    }, 50);
  }

  getValue() {
    return this.selectedValue;
  }

  isPopup() {
    return true;
  }

  get filteredItems() {
    if (!this.searchTerm.trim()) return this.values;
    const term = this.searchTerm.toLowerCase();
    return this.values.filter(v => v.toLowerCase().includes(term));
  }

  onSearchChange() {
    this.cdr.markForCheck();
  }

  selectItem(item: string) {
    this.selectedValue = item;
    this.cdr.markForCheck();
    this.params.stopEditing();
  }

  onEnterPressed(event: any) {
    event.preventDefault();
    event.stopPropagation();
    const filtered = this.filteredItems;
    if (filtered.length > 0) {
      this.selectItem(filtered[0]);
    }
  }
}

import { PageHeaderService } from '../../../core/services/page-header.service';
import { PageHeaderActionsDirective } from '../../../shared/directives/page-header-actions.directive';
import { AssetLabelModalComponent } from '../../../shared/components/asset-label-modal/asset-label-modal.component';
import { DocumentGenerateDialogComponent } from '../../../shared/components/document-generate-dialog/document-generate-dialog.component';
import { DocumentService, GeneratedDocument } from '../../../core/services/document.service';
import { saveAs } from 'file-saver';

@Component({
  selector: 'app-asset-list',
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule, AgGridModule, FormsModule, AssetImportComponent, ConfirmationModalComponent, UserDetailDialogComponent, AssetDrawerComponent, UserHoverCardComponent, PageHeaderActionsDirective, AssetLabelModalComponent, DocumentGenerateDialogComponent],
  templateUrl: './asset-list.component.html',
  styleUrls: ['./asset-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssetListComponent implements OnInit, OnDestroy {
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
    } catch { /* ignore */ }
  }
  private pageHeaderService = inject(PageHeaderService);
  private assetService = inject(AssetService);
  private assignmentService = inject(AssignmentService);
  private excelExportService = inject(ExcelExportService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toastr = inject(ToastrService);
  private masterDataService = inject(MasterDataService);
  private documentService = inject(DocumentService);
  private userService = inject(UserService);
  private ngZone = inject(NgZone);
  private cdr = inject(ChangeDetectorRef);
  readonly permissions = inject(PermissionsService);
  private subs: Subscription[] = [];
  private assetsSub?: Subscription;

  private gridApi!: GridApi;
  gridContext = { componentParent: this };
  private searchSubject = new Subject<string>();

  assets: Asset[] = [];
  selectedCount = 0;
  showImportModal = false;

  // Asset Inspection Drawer State
  selectedAssetIdForDrawer: string | null = null;
  showAssetDrawer = false;

  // Assignee Hover Card State
  hoverUser: User | null = null;
  showHoverCard = false;
  hoverCardPosition = { x: 0, y: 0, triggerTop: 0, triggerBottom: 0 };
  private hoverEnterTimeout: any;
  private hoverTimeout: any;

  // Modal states
  showConfirmDelete = false;
  showUnassignConfirm = false;
  unassignErrorMsg = '';
  deleteType: 'single' | 'bulk' = 'single';
  assetToDelete: Asset | null = null;
  showLaptopWarningModal = false;
  pendingAssignment: { assetId: string; userId: string; userName: string } | null = null;
  laptopWarningMessage = '';
  rowMenu: { x: number; y: number; asset: Asset } | null = null;
  showGenerateDialog = false;
  generateDialogAsset: Asset | null = null;
  showUserDetailDialog = false;
  selectedUserIdForDialog: string | null = null;

  loading = false;
  currentFilters: any = {};
  statuses: Status[] = [];
  locations: Location[] = [];
  users: User[] = [];

  openAssetDrawer(id: string): void {
    this.ngZone.run(() => {
      this.selectedAssetIdForDrawer = id;
      this.showAssetDrawer = true;
      this.cdr.markForCheck();
    });
  }

  closeAssetDrawer(): void {
    this.showAssetDrawer = false;
    this.selectedAssetIdForDrawer = null;
    this.cdr.markForCheck();
  }

  // Asset Label Modal State & Methods
  showPrintLabelModal = false;
  assetForLabel: any = null;

  openPrintLabel(asset: any): void {
    this.ngZone.run(() => {
      this.assetForLabel = asset;
      this.showPrintLabelModal = true;
      this.cdr.markForCheck();
    });
  }

  @HostListener('contextmenu', ['$event'])
  onNativeContextMenu(event: MouseEvent): void {
    if ((event.target as HTMLElement | null)?.closest('ag-grid-angular')) {
      event.preventDefault();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClickForMenu(event: MouseEvent): void {
    if (!this.rowMenu) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('.asset-row-menu')) return;
    this.closeRowMenu();
  }

  @HostListener('document:keydown.escape')
  onEscapeKeyForMenu(): void {
    this.closeRowMenu();
  }

  @HostListener('window:scroll')
  onWindowScrollForMenu(): void {
    this.closeRowMenu();
  }

  onCellContextMenu(event: any): void {
    const mouseEvent = event?.event as MouseEvent | undefined;
    if (!mouseEvent || !event.data) return;
    mouseEvent.preventDefault();
    this.openRowMenu(mouseEvent, event.data);
  }

  openRowMenu(event: MouseEvent | undefined, asset: Asset): void {
    const clientX = event?.clientX || 0;
    const clientY = event?.clientY || 0;
    event?.preventDefault();
    event?.stopPropagation();
    this.rowMenu = {
      x: Math.max(8, Math.min(clientX, window.innerWidth - 250)),
      y: Math.max(8, Math.min(clientY, window.innerHeight - 280)),
      asset,
    };
    this.cdr.markForCheck();
  }

  closeRowMenu(): void {
    if (!this.rowMenu) return;
    this.rowMenu = null;
    this.cdr.markForCheck();
  }

  generateFromRowMenu(): void {
    if (!this.rowMenu?.asset) return;
    this.generateDialogAsset = this.rowMenu.asset;
    this.showGenerateDialog = true;
    this.closeRowMenu();
  }

  editFromRowMenu(asset: Asset): void {
    this.closeRowMenu();
    this.router.navigate(['/assets', asset.id, 'edit']);
  }

  labelFromRowMenu(asset: Asset): void {
    this.closeRowMenu();
    this.openPrintLabel(asset);
  }

  cloneFromRowMenu(asset: Asset): void {
    this.closeRowMenu();
    this.cloneAsset(asset);
  }

  deleteFromRowMenu(asset: Asset): void {
    this.closeRowMenu();
    this.confirmDeleteSingle(asset);
  }

  onGeneratedFromDialog(document?: GeneratedDocument): void {
    this.loadAssets(this.currentFilters);
    if (document?.id) {
      this.documentService.download(document.id).subscribe({
        next: blob => saveAs(blob, document.pdfFileName || 'delivery-document.pdf'),
        error: () => this.notifyError('Document generated, but the PDF download failed'),
      });
    }
  }

  closePrintLabelModal(): void {
    this.showPrintLabelModal = false;
    this.assetForLabel = null;
    this.cdr.markForCheck();
  }

  onDrawerAssetUpdated(): void {
    this.loadAssets(this.currentFilters);
  }

  onCardHoverChange(isHovered: boolean): void {
    if (isHovered) {
      if (this.hoverTimeout) clearTimeout(this.hoverTimeout);
    } else {
      if (this.hoverEnterTimeout) clearTimeout(this.hoverEnterTimeout);
      if (this.hoverTimeout) clearTimeout(this.hoverTimeout);
      this.hoverTimeout = setTimeout(() => {
        this.ngZone.run(() => {
          this.showHoverCard = false;
          this.hoverUser = null;
          this.cdr.markForCheck();
          this.cdr.detectChanges();
        });
      }, 50);
    }
  }

  openUserDialog(userIdentifier?: string): void {
    if (!userIdentifier) return;
    if (this.hoverEnterTimeout) clearTimeout(this.hoverEnterTimeout);
    if (this.hoverTimeout) clearTimeout(this.hoverTimeout);
    this.showHoverCard = false;
    this.hoverUser = null;
    const user = this.users.find(u => u.id === userIdentifier || u.name.toLowerCase() === userIdentifier.toLowerCase());
    this.selectedUserIdForDialog = user ? user.id : userIdentifier;
    this.showUserDetailDialog = true;
    this.cdr.detectChanges();
  }

  onUserHover(userIdentifier: string, event: MouseEvent): void {
    if (!userIdentifier) return;
    if (this.hoverEnterTimeout) clearTimeout(this.hoverEnterTimeout);

    const target = (event.target as HTMLElement).closest('[data-user-hover]') as HTMLElement || (event.target as HTMLElement);
    const rect = target.getBoundingClientRect();

    this.hoverEnterTimeout = setTimeout(() => {
      const user = this.users.find(u => u.id === userIdentifier || u.name.toLowerCase() === userIdentifier.toLowerCase());
      if (user) {
        if (this.hoverTimeout) clearTimeout(this.hoverTimeout);
        this.ngZone.run(() => {
          this.hoverUser = user;
          this.hoverCardPosition = {
            x: Math.min(rect.left, window.innerWidth - 300),
            y: rect.bottom,
            triggerTop: rect.top,
            triggerBottom: rect.bottom
          };
          this.showHoverCard = true;
          this.cdr.detectChanges();
        });
      }
    }, 90);
  }

  onUserHoverLeave(): void {
    if (this.hoverEnterTimeout) {
      clearTimeout(this.hoverEnterTimeout);
      this.hoverEnterTimeout = null;
    }
    if (this.hoverTimeout) clearTimeout(this.hoverTimeout);
    this.hoverTimeout = setTimeout(() => {
      this.ngZone.run(() => {
        this.showHoverCard = false;
        this.hoverUser = null;
        this.cdr.detectChanges();
      });
    }, 60);
  }
  selectedStatusId: string | null = null;
  currentSearchTerm = '';   // tracks the live search keyword
  mobileSearchOpen = false;
  totalAssetsCount = 0;
  statusCounts: Record<string, number> = {};
  mobileVisibleCount = 50;
  private readonly mobilePageSize = 50;
  private skipNextSearchLoad = false;
  private lastSearchLoadTerm = '';
  searchLoading = false;

  toggleMobileSearch(): void {
    this.mobileSearchOpen = !this.mobileSearchOpen;
    this.cdr.markForCheck();
  }

  get mobileAssets(): Asset[] {
    return this.assets.slice(0, this.mobileVisibleCount);
  }

  get hasMoreMobileAssets(): boolean {
    return this.assets.length > this.mobileVisibleCount;
  }

  loadMoreMobileAssets(): void {
    this.mobileVisibleCount = Math.min(this.mobileVisibleCount + this.mobilePageSize, this.assets.length);
    this.cdr.markForCheck();
  }

  trackByAssetId(index: number, asset: Asset): string {
    return asset.id;
  }

  get activeFilterCount(): number {
    let count = 0;
    if (this.currentSearchTerm.trim()) count++;
    if (this.selectedStatusId) count++;
    if (this.currentFilters.userId) count++;
    if (this.currentFilters.categoryId) count++;
    if (this.gridApi) count += Object.keys(this.gridApi.getFilterModel() || {}).length;
    return count;
  }

  clearAllFilters(): void {
    this.skipNextSearchLoad = this.lastSearchLoadTerm !== '';
    this.currentSearchTerm = '';
    this.searchLoading = false;
    this.selectedStatusId = null;
    this.currentFilters = {};
    this.searchSubject.next('');

    this.showFloatingFilters = false;
    if (this.gridApi) {
      this.gridApi.setGridOption('floatingFiltersHeight', 0);
      this.gridApi.setFilterModel(null);
    }
    this.rebuildColumnDefs();
    this.loadAssets({});
    this.saveTableState();
    this.cdr.markForCheck();
  }

  getStatusDotColor(statusName?: string): string {
    return getStatusDotClass(statusName);
  }

  // Inline edit state
  editingCellId: string | null = null;

  gridIcons = {
    filter: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6366f1; opacity: 0.8;"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    sortAscending: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6366f1;"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>',
    sortDescending: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6366f1;"><path d="m19 12-7 7-7-7"/><path d="M12 5v14"/></svg>'
  };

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

  loadAssets(params: any = {}) {
    if (this.assetsSub) {
      this.assetsSub.unsubscribe();
    }
    this.loading = true;
    if (params.search) {
      this.searchLoading = true;
    }
    this.currentFilters = params;
    this.lastSearchLoadTerm = (params.search || '').trim();
    this.cdr.markForCheck();

    this.assetsSub = this.assetService.getAssets(params).subscribe({
      next: (res: any) => {
        this.assets = res.data;
        if (!params.statusId && !params.search) {
          const counts: Record<string, number> = {};
          res.data.forEach((asset: Asset) => {
            counts[asset.statusId] = (counts[asset.statusId] || 0) + 1;
          });
          this.statusCounts = counts;
          this.totalAssetsCount = res.total || res.data.length;
        } else if (this.totalAssetsCount === 0 && res.data) {
          this.totalAssetsCount = res.total || res.data.length;
        }
        this.mobileVisibleCount = this.mobilePageSize;
        this.loading = false;
        this.searchLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.notifyError('Failed to load assets');
        this.loading = false;
        this.searchLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  private rebuildColumnDefs() {
    if (!this.gridApi) return;
    const colDefs = this.buildColumnDefs().map(col => ({ ...col, floatingFilter: this.showFloatingFilters }));
    this.gridApi.setGridOption('columnDefs', colDefs);
  }

  /** Load all master-data in parallel, then do ONE grid rebuild */
  private loadMasterData(): void {
    forkJoin({
      statuses: this.masterDataService.getStatuses().pipe(take(1)),
      locations: this.masterDataService.getLocations().pipe(take(1)),
      users: this.userService.getUsers().pipe(take(1))
    }).subscribe(({ statuses, locations, users }) => {
      this.statuses = [...statuses].sort((a, b) =>
        getStatusOrder(a.name) - getStatusOrder(b.name) || a.name.localeCompare(b.name)
      );
      this.locations = locations;
      this.users = users;
      this.rebuildColumnDefs();
    });
  }

  saveTableState() {
    const state = {
      selectedStatusId: this.selectedStatusId,
      currentSearchTerm: this.currentSearchTerm,
      showFloatingFilters: this.showFloatingFilters,
      gridFilterModel: this.gridApi ? this.gridApi.getFilterModel() : null,
      currentFilters: this.currentFilters
    };
    localStorage.setItem('assets_table_state', JSON.stringify(state));
  }

  onGridReady(params: GridReadyEvent) {
    this.gridApi = params.api;
    this.gridApi.setGridOption('overlayNoRowsTemplate', '<div class="py-12 text-center"><p class="text-slate-500 font-semibold text-sm">No assets match your search criteria</p><p class="text-slate-400 text-xs mt-1">Try searching by name, serial, category, location, or assignee</p></div>');

    // 1. Restore floating filter toggle state
    const savedStateStr = localStorage.getItem('assets_table_state');
    if (savedStateStr) {
      try {
        const state = JSON.parse(savedStateStr);
        this.showFloatingFilters = !!state.showFloatingFilters;
        this.gridApi.setGridOption('floatingFiltersHeight', this.showFloatingFilters ? 50 : 0);
      } catch (e) {
        console.warn('Could not restore floating filter state:', e);
      }
    }

    this.rebuildColumnDefs();

    // 2. Restore AG Grid column filter model
    if (savedStateStr) {
      try {
        const state = JSON.parse(savedStateStr);
        if (state.gridFilterModel && Object.keys(state.gridFilterModel).length > 0) {
          setTimeout(() => {
            this.gridApi.setFilterModel(state.gridFilterModel);
          }, 200);
        }
      } catch (e) {
        console.warn('Could not restore AG Grid filter model:', e);
      }
    }
  }

  onFilterChanged() {
    this.saveTableState();
  }

  onSelectionChanged() {
    this.selectedCount = this.gridApi.getSelectedNodes().length;
  }

  onSearch(event: any) {
    const term = (event?.target?.value || '') as string;
    this.currentSearchTerm = term;
    if (term.trim()) {
      this.searchLoading = true;
    } else {
      this.searchLoading = false;
    }
    this.cdr.markForCheck();
    this.searchSubject.next(term);
  }

  onSearchEnter() {
    this.searchLoading = true;
    this.cdr.markForCheck();
    const params: any = { ...this.currentFilters, search: this.currentSearchTerm.trim() };
    const loadParams: any = {};
    Object.keys(params).forEach(key => { if (params[key]) loadParams[key] = params[key]; });
    this.loadAssets(loadParams);
    this.saveTableState();
  }

  clearSearch() {
    this.currentSearchTerm = '';
    this.searchLoading = false;
    this.searchSubject.next('');
    const loadParams = { ...this.currentFilters };
    delete loadParams.search;
    this.loadAssets(loadParams);
    this.saveTableState();
    this.cdr.markForCheck();
  }

  filterByStatus(statusId: string | null) {
    this.selectedStatusId = statusId;
    this.currentFilters = { ...this.currentFilters, statusId };
    if (!statusId) delete this.currentFilters.statusId;

    const loadParams = { ...this.currentFilters };
    if (this.currentSearchTerm) loadParams.search = this.currentSearchTerm;

    this.loadAssets(loadParams);
    this.saveTableState();
  }

  // ── Delete with Undo ───────────────────────────────────────────────

  /** Desktop Actions column: show confirmation modal */
  confirmDeleteSingle(asset: Asset) {
    if (!this.permissions.canDeleteAssets) return;
    this.assetToDelete = asset;
    this.deleteType = 'single';
    this.showConfirmDelete = true;
    this.cdr.detectChanges();
  }

  /** Mobile card: optimistic remove + 6s undo toast */
  deleteSingleWithUndo(asset: Asset) {
    if (!this.permissions.canDeleteAssets) return;
    // Optimistically remove
    const idx = this.assets.findIndex(a => a.id === asset.id);
    if (idx > -1) this.assets = this.assets.filter(a => a.id !== asset.id);

    let undone = false;

    // Custom undo toast via innerHTML
    const toastRef = this.toastr.warning(
      `<div class="flex items-center justify-between gap-3">
        <span>Asset <strong>${escapeHtml(asset.name)}</strong> deleted.</span>
        <button id="undo-btn-${escapeHtml(asset.id)}"
          style="background:#4f46e5;color:#fff;border:none;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">
          Undo
        </button>
      </div>`,
      '',
      { enableHtml: true, timeOut: 6000, tapToDismiss: false, progressBar: true }
    );

    // Listen for undo click
    const clickHandler = (e: MouseEvent) => {
      const btn = document.getElementById(`undo-btn-${asset.id}`);
      if (btn && (e.target === btn || btn.contains(e.target as Node))) {
        undone = true;
        // Restore asset to list
        const restored = [...this.assets];
        restored.splice(idx, 0, asset);
        this.assets = restored;
        this.toastr.success(`Restored: ${asset.name}`);
        toastRef.toastRef.close();
        document.removeEventListener('click', clickHandler);
      }
    };
    document.addEventListener('click', clickHandler);

    // After toast closes, execute real delete if not undone
    toastRef.onHidden.subscribe(() => {
      document.removeEventListener('click', clickHandler);
      if (!undone) {
        this.assetService.deleteAsset(asset.id, false).subscribe({
          error: (err) => {
            if (err.status === 409) {
              // Restore and show unassign confirm
              const restored = [...this.assets];
              restored.splice(idx, 0, asset);
              this.assets = restored;
              this.assetToDelete = asset;
              this.deleteType = 'single';
              this.unassignErrorMsg = err.error.message;
              this.showUnassignConfirm = true;
            } else {
              this.toastr.error('Failed to delete asset');
              // Restore
              const restored = [...this.assets];
              restored.splice(idx, 0, asset);
              this.assets = restored;
            }
          }
        });
      }
    });
  }

  confirmDeleteBulk() {
    if (!this.permissions.canDeleteAssets || this.selectedCount === 0) return;
    this.deleteType = 'bulk';
    this.showConfirmDelete = true;
    this.cdr.detectChanges();
  }

  cancelDelete() {
    this.showConfirmDelete = false;
    this.showUnassignConfirm = false;
    this.assetToDelete = null;
    this.unassignErrorMsg = '';
  }

  executeDelete(force: boolean = false) {
    if (!this.permissions.canDeleteAssets) return;
    if (this.deleteType === 'single' && this.assetToDelete) {
      this.assetService.deleteAsset(this.assetToDelete.id, force).subscribe({
        next: () => {
          this.toastr.success('Asset deleted successfully');
          this.loadAssets(this.currentFilters);
          this.showConfirmDelete = false;
          this.showUnassignConfirm = false;
          this.assetToDelete = null;
        },
        error: (err) => {
          if (err.status === 409) {
            this.unassignErrorMsg = err.error.message;
            this.showUnassignConfirm = true;
          } else {
            this.toastr.error('Failed to delete asset');
          }
        }
      });
    } else if (this.deleteType === 'bulk') {
      const selectedNodes = this.gridApi.getSelectedNodes();
      const ids = selectedNodes.map(node => node.data.id);

      this.assetService.bulkDeleteAssets(ids, force).subscribe({
        next: (res: any) => {
          if (res.errors && res.errors.length > 0 && !force) {
            this.unassignErrorMsg = `Some selected assets are currently assigned. Do you want to unassign and delete them all?`;
            this.showUnassignConfirm = true;
          } else {
            const deletedCount = res.count || 0;
            const errorCount = res.errors?.length || 0;
            if (deletedCount > 0) this.toastr.success(`${deletedCount} assets deleted successfully`);
            if (errorCount > 0) this.toastr.error(`${errorCount} assets failed to delete.`);
            if (deletedCount > 0 || errorCount === 0) {
              this.loadAssets(this.currentFilters);
              this.selectedCount = 0;
              this.showConfirmDelete = false;
              this.showUnassignConfirm = false;
            }
          }
        },
        error: (err) => {
          if (err.status === 409) {
            this.unassignErrorMsg = err.error.message;
            this.showUnassignConfirm = true;
          } else {
            this.toastr.error('Failed to delete assets');
          }
        }
      });
    }
  }

  deleteAsset(asset: Asset) {
    this.deleteSingleWithUndo(asset);
  }

  deleteSelectedAssets() {
    this.confirmDeleteBulk();
  }

  async exportToExcel() {
    const assetsToExport = this.getAssetsForExport();
    if (assetsToExport.length === 0) {
      this.notifyWarning('No assets to export');
      return;
    }
    try {
      this.notifyInfo('Preparing Excel export...');
      const dataToExport = assetsToExport.map(asset => ({
        'Name': asset.name,
        'Serial Number': asset.serialNumber,
        'Status': asset.status?.name || '',
        'Location': asset.location?.name || '',
        'Assigned To': asset.assignedUser?.name || 'Unassigned',
        'Category': asset.category?.name || '',
        'Notes': asset.notes || ''
      }));
      await this.excelExportService.exportToExcel(dataToExport, 'assets');
      this.notifySuccess('Assets exported to Excel');
    } catch (err: any) {
      console.error('Failed to export assets to Excel:', err);
      this.notifyError('Failed to export assets to Excel');
    }
  }

  private getAssetsForExport(): Asset[] {
    if (!this.gridApi) return [...this.assets];

    const displayedAssets: Asset[] = [];
    for (let index = 0; index < this.gridApi.getDisplayedRowCount(); index++) {
      const rowNode = this.gridApi.getDisplayedRowAtIndex(index);
      if (rowNode?.data) displayedAssets.push(rowNode.data);
    }
    return displayedAssets;
  }

  // ── Clone Asset ────────────────────────────────────────────────────
  cloneAsset(asset: Asset) {
    if (!this.permissions.canManageAssets) return;
    this.router.navigate(['/assets/new'], {
      state: {
        cloneData: {
          name: asset.name,
          categoryId: asset.categoryId,
          statusId: asset.statusId,
          locationId: asset.locationId,
          notes: asset.notes,
          manufacturer: asset.manufacturer,
          model: asset.model,
          deviceName: asset.deviceName,
          chargerIncluded: asset.chargerIncluded,
          accessories: asset.accessories,
          imageUrl: asset.imageUrl
        }
      }
    });
  }

  // ── Inline Status Edit (mobile card) ──────────────────────────────
  onMobileStatusChange(asset: Asset, newStatusId: string) {
    if (!this.permissions.canManageAssets || asset.assignedUserId) return;
    const originalStatusId = asset.statusId;
    asset.statusId = newStatusId;
    const newStatus = this.statuses.find(s => s.id === newStatusId);
    if (newStatus) (asset as any).status = newStatus;

    this.assetService.updateAsset(asset.id, { statusId: newStatusId }).subscribe({
      next: () => this.toastr.success('Status updated'),
      error: () => {
        asset.statusId = originalStatusId;
        this.toastr.error('Failed to update status');
      }
    });
  }

  // ── Column Definitions ─────────────────────────────────────────────
  buildColumnDefs(): ColDef[] {
    return [
      {
        field: 'name',
        headerName: 'Asset Name',
        flex: 2.5,
        cellRenderer: AssetNameRenderer
      },
      {
        field: 'serialNumber',
        headerName: 'Serial No.',
        flex: 1.2,
        cellRenderer: (params: any) => {
          if (!params.value) return '-';
          return `
            <div class="flex items-center justify-between group">
              <span class="truncate font-mono text-xs">${escapeHtml(params.value)}</span>
              <button class="copy-btn opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-primary transition-all ml-2 flex items-center justify-center cursor-pointer" title="Copy" aria-label="Copy serial number">
                <svg class="copy-icon" xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                <svg class="check-icon hidden text-emerald-600" xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </button>
            </div>
          `;
        },
        onCellClicked: (event: any) => {
          const btn = event.event?.target?.closest('.copy-btn') as HTMLElement;
          if (btn) {
            const finish = () => {
              this.toastr.success('Copied to clipboard');
              const copyIcon = btn.querySelector('.copy-icon');
              const checkIcon = btn.querySelector('.check-icon');
              if (copyIcon && checkIcon) {
                copyIcon.classList.add('hidden');
                checkIcon.classList.remove('hidden');
                btn.classList.add('bg-emerald-50', 'text-emerald-600');
                setTimeout(() => {
                  copyIcon.classList.remove('hidden');
                  checkIcon.classList.add('hidden');
                  btn.classList.remove('bg-emerald-50', 'text-emerald-600');
                }, 2000);
              }
            };
            if (navigator.clipboard && window.isSecureContext) {
              navigator.clipboard.writeText(event.value).then(finish).catch(() => {
                this.fallbackCopy(event.value); finish();
              });
            } else {
              this.fallbackCopy(event.value); finish();
            }
          }
        }
      },
      { field: 'category.name', headerName: 'Category', flex: 0.8, cellClass: 'text-slate-500 font-medium' },
      {
        field: 'status.name',
        headerName: 'Status',
        flex: 1,
        headerClass: 'ag-header-center',
        cellClass: 'flex items-center justify-center text-center',
        editable: (params: any) => this.permissions.canManageAssets && !params.data?.assignedUserId,
        cellEditor: 'agSelectCellEditor',
        cellEditorParams: { values: this.statuses.map(s => s.name) },
        cellRenderer: (params: any) => {
          const name = params.value || 'Unknown';
          const tone = getStatusTone(name);
          const badgeCls = getStatusBadgeClass(name);
          const dotCls = getStatusDotClass(name) + (tone === 'stock' ? ' ring-2 ring-emerald-200 animate-pulse' : '');

          return `<div class="flex items-center justify-center w-full">
            <span class="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeCls} border tracking-wide shadow-2xs">
              <span class="inline-block w-1.5 h-1.5 rounded-full ${dotCls} mr-1.5"></span>
              <span>${escapeHtml(name)}</span>
            </span>
          </div>`;
        },
        onCellValueChanged: (params: any) => {
          const newStatus = this.statuses.find(s => s.name === params.newValue);
          if (!newStatus || params.newValue === params.oldValue) return;
          this.assetService.updateAsset(params.data.id, { statusId: newStatus.id }).subscribe({
            next: (updatedAsset: Asset) => {
              this.toastr.success(`Status updated to ${newStatus.name}`);
              this.updateLocalAsset(updatedAsset);
            },
            error: () => {
              this.toastr.error('Failed to update status');
              this.loadAssets(this.currentFilters);
            }
          });
        }
      },
      {
        field: 'location.name',
        headerName: 'Location',
        flex: 1.5,
        editable: this.permissions.canManageAssets,
        cellEditor: SearchableCellEditorComponent,
        cellEditorParams: () => ({ values: this.locations.map(l => l.name) }),
        valueSetter: (params: any) => {
          if (!params.data.location) {
            params.data.location = {};
          }
          params.data.location.name = params.newValue;
          return true;
        },
        cellRenderer: (params: any) => {
          const name = params.value || '-';
          return `<div class="flex items-center gap-1.5 group/loc">
            <span>${escapeHtml(name)}</span>
            ${this.permissions.canManageAssets ? '<span class="opacity-0 group-hover/loc:opacity-100 text-[10px] text-slate-400 transition-opacity">click to edit</span>' : ''}
          </div>`;
        },
        onCellValueChanged: (params: any) => {
          const newLoc = this.locations.find(l => l.name === params.newValue);
          if (!newLoc || params.newValue === params.oldValue) return;
          this.assetService.updateAsset(params.data.id, { locationId: newLoc.id }).subscribe({
            next: (updatedAsset: Asset) => {
              this.toastr.success(`Location updated to ${newLoc.name}`);
              this.updateLocalAsset(updatedAsset);
            },
            error: () => {
              this.toastr.error('Failed to update location');
              this.loadAssets(this.currentFilters);
            }
          });
        }

      },
      {
        field: 'assignedUser.name',
        headerName: 'Assigned To',
        flex: 2.5,
        editable: this.permissions.canManageAssets,
        cellEditor: SearchableCellEditorComponent,
        cellEditorParams: () => ({ values: ['Unassigned', ...this.users.map(u => u.name)] }),
        cellRenderer: AssignedUserRenderer,
        valueSetter: (params: any) => {
          if (!params.data.assignedUser) {
            params.data.assignedUser = {};
          }
          params.data.assignedUser.name = params.newValue;
          return true;
        },
        onCellValueChanged: (params: any) => {
          if (!this.permissions.canManageAssets) return;
          this.ngZone.run(() => {
            const newUserName = params.newValue;
            if (newUserName === (params.oldValue || 'Unassigned')) return;

            let newUserId: string | null = null;
            if (newUserName && newUserName !== 'Unassigned') {
              const foundUser = this.users.find(u => u.name === newUserName);
              if (!foundUser) {
                this.toastr.error('User not found');
                this.loadAssets(this.currentFilters);
                return;
              }
              newUserId = foundUser.id;
            }
            if (isDirectLaptopTransfer(params.data, newUserId)) {
              this.toastr.error(DIRECT_LAPTOP_TRANSFER_MESSAGE, 'Transfer Blocked', { timeOut: 6000 });
              this.loadAssets(this.currentFilters);
              return;
            }
            if (isLaptopAssignmentFromStock(params.data, newUserId)) {
              this.assetService.getAssets({ assignedUserId: newUserId }).subscribe({
                next: (res: any) => {
                  const existingLaptop = res.data.find((asset: any) => asset.id !== params.data.id && isLaptopCategory(asset.category?.name));
                  if (existingLaptop && newUserId) {
                    this.pendingAssignment = { assetId: params.data.id, userId: newUserId, userName: newUserName };
                    this.laptopWarningMessage = `This employee already has a laptop assigned (Serial: ${existingLaptop.serialNumber || 'N/A'}). Do you want to proceed?`;
                    this.showLaptopWarningModal = true;
                    this.cdr.markForCheck();
                  } else {
                    this.executeAssetAssignment(params.data.id, newUserId);
                  }
                },
                error: () => this.executeAssetAssignment(params.data.id, newUserId)
              });
              return;
            }
            this.executeAssetAssignment(params.data.id, newUserId);
          });
        }
      },
      {
        headerName: 'Actions',
        width: 88,
        sortable: false,
        filter: false,
        resizable: false,
        suppressMovable: true,
        pinned: 'right' as const,
        cellRenderer: () => `
          <div class="flex items-center justify-center h-full">
            <button class="action-menu-btn p-2 rounded-lg text-slate-400 hover:text-primary hover:bg-indigo-50 transition-all cursor-pointer"
                    title="Asset actions" aria-label="Asset actions">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>
              </svg>
            </button>
          </div>
        `,
        onCellClicked: (params: any) => {
          const target = params.event?.target as HTMLElement;
          if (target?.closest('.action-menu-btn')) this.openRowMenu(params.event, params.data);
        }
      }
    ];
  }

  columnDefs: ColDef[] = this.buildColumnDefs();

  defaultColDef: ColDef = {
    sortable: true,
    filter: true,
    resizable: true,
    floatingFilter: false,
  };

  rowSelection: 'single' | 'multiple' = 'multiple';
  showFloatingFilters = false;

  ngOnInit() {
    this.pageHeaderService.setHeader({ title: 'IT Assets', subtitle: 'Manage and track physical equipment' });
    // Load master data first (statuses, locations, users) in ONE parallel call
    this.loadMasterData();

    // Restore table state from local storage on load
    const savedStateStr = localStorage.getItem('assets_table_state');
    if (savedStateStr) {
      try {
        const state = JSON.parse(savedStateStr);
        this.selectedStatusId = state.selectedStatusId || null;
        this.currentSearchTerm = state.currentSearchTerm || '';
        this.showFloatingFilters = !!state.showFloatingFilters;
        if (state.currentFilters) {
          this.currentFilters = { ...state.currentFilters };
        }
      } catch (e) {
        console.warn('Could not restore asset table state:', e);
      }
    }

    // Subscribe to query params — load assets with any URL-provided filters
    const qpSub = this.route.queryParams.subscribe(params => {
      const queryUserId = params['userId'];
      const queryStatusId = params['statusId'];
      const queryCategoryId = params['categoryId'];

      if (queryUserId !== undefined || queryStatusId !== undefined || queryCategoryId !== undefined) {
        this.currentFilters = {
          userId: queryUserId || null,
          statusId: queryStatusId || null,
          categoryId: queryCategoryId || null
        };
        this.selectedStatusId = this.currentFilters.statusId;
      } else {
        if (!this.currentFilters) {
          this.currentFilters = {};
        }
      }

      const loadParams: any = {};
      Object.keys(this.currentFilters).forEach(key => {
        if (this.currentFilters[key]) loadParams[key] = this.currentFilters[key];
      });
      if (this.currentSearchTerm) {
        loadParams['search'] = this.currentSearchTerm;
      }

      this.loadAssets(loadParams);
      this.saveTableState();
    });
    this.subs.push(qpSub);

    const searchSub = this.searchSubject.pipe(debounceTime(300), distinctUntilChanged()).subscribe(searchTerm => {
      this.currentSearchTerm = searchTerm;
      if (this.skipNextSearchLoad) {
        this.skipNextSearchLoad = false;
        this.lastSearchLoadTerm = '';
        this.saveTableState();
        return;
      }
      const params: any = { ...this.currentFilters, search: searchTerm.trim() };
      const loadParams: any = {};
      Object.keys(params).forEach(key => { if (params[key]) loadParams[key] = params[key]; });
      this.loadAssets(loadParams);
      this.saveTableState();
    });
    this.subs.push(searchSub);
  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
  }

  toggleFilters() {
    this.showFloatingFilters = !this.showFloatingFilters;
    this.gridApi.setGridOption('floatingFiltersHeight', this.showFloatingFilters ? 50 : 0);
    const newColDefs = this.buildColumnDefs().map(col => ({ ...col, floatingFilter: this.showFloatingFilters }));
    this.gridApi.setGridOption('columnDefs', newColDefs);
    this.saveTableState();
  }

  getRowId = (params: any) => params.data.id;

  updateLocalAsset(updatedAsset: Asset) {
    const idx = this.assets.findIndex(a => a.id === updatedAsset.id);
    if (idx > -1) {
      this.assets[idx] = updatedAsset;
    }
    if (this.gridApi) {
      const rowNode = this.gridApi.getRowNode(updatedAsset.id);
      if (rowNode) {
        rowNode.setData(updatedAsset);
        this.gridApi.refreshCells({ rowNodes: [rowNode] });
      }
    }
  }

  executeAssetAssignment(assetId: string, userId: string | null) {
    if (!this.permissions.canManageAssets) return;
    const targetUser = this.users.find(user => user.id === userId);
    const request: Observable<any> = userId
      ? this.assignmentService.createAssignment({ assetId, userId, assignedAt: new Date().toISOString() })
      : this.assetService.updateAsset(assetId, { assignedUserId: null });

    request.subscribe({
      next: () => {
        this.toastr.success(userId ? `Assigned to ${targetUser?.name || 'User'}` : 'Asset unassigned');
        this.loadAssets(this.currentFilters);
      },
      error: (error: any) => {
        this.toastr.error(error?.error?.message || 'Failed to update assignment');
        this.loadAssets(this.currentFilters);
      }
    });
  }

  confirmLaptopAssignment(): void {
    this.showLaptopWarningModal = false;
    if (this.pendingAssignment) {
      this.executeAssetAssignment(this.pendingAssignment.assetId, this.pendingAssignment.userId);
      this.pendingAssignment = null;
    }
  }

  cancelLaptopAssignment(): void {
    this.showLaptopWarningModal = false;
    this.pendingAssignment = null;
    this.toastr.info('Assignment cancelled');
    this.loadAssets(this.currentFilters);
  }
}
