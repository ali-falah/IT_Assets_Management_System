import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, ChangeDetectorRef, NgZone } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent } from 'ag-grid-community';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { PlatformService } from '../../../core/services/platform.service';
import { User, UserRole, UserService } from '../../../core/services/user.service';
import { escapeHtml } from '../../../core/utils/escape-html';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { UserDetailDialogComponent } from '../user-detail-dialog/user-detail-dialog.component';
import { UserImportComponent } from '../user-import/user-import.component';
import { PageHeaderService } from '../../../core/services/page-header.service';
import { PageHeaderActionsDirective } from '../../../shared/directives/page-header-actions.directive';
import { DialogComponent } from '../../../shared/components/dialog/dialog.component';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, LucideAngularModule, AgGridAngular, UserImportComponent, UserDetailDialogComponent, PageHeaderActionsDirective, DialogComponent],
  templateUrl: './user-list.component.html',
  styleUrls: ['./user-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserListComponent implements OnInit {
  private pageHeaderService = inject(PageHeaderService);
  private userService = inject(UserService);
  private excelExportService = inject(ExcelExportService);
  private platform = inject(PlatformService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  openUserDetail(userId: string) {
    this.selectedUserId = userId;
    this.showDetailDialog = true;
    this.cdr.detectChanges();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { userId },
      queryParamsHandling: 'merge'
    });
  }

  closeUserDetail() {
    this.showDetailDialog = false;
    this.selectedUserId = null;
    this.cdr.detectChanges();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { userId: null },
      queryParamsHandling: 'merge'
    });
  }

  private gridApi!: GridApi;

  loading = false;
  users: User[] = [];
  filteredUsers: User[] = [];
  searchTerm = '';
  mobileSearchOpen = false;
  selectedRoleId: string | null = null;
  roles: UserRole[] = [];

  toggleMobileSearch(): void {
    this.mobileSearchOpen = !this.mobileSearchOpen;
    this.cdr.markForCheck();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.applyFilter();
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', '');
    }
    this.saveTableState();
  }

  filterByRole(roleId: string | null): void {
    this.selectedRoleId = roleId;
    this.applyFilter();
    this.saveTableState();
  }

  getUserCountByRole(roleId: string): number {
    return this.users.filter(u => u.role?.id === roleId).length;
  }

  getRoleIcon(roleName?: string): string {
    const name = (roleName || '').toLowerCase();
    if (name.includes('admin')) return 'shield';
    if (name.includes('tech')) return 'wrench';
    return 'user';
  }
  showModal = false;
  showImportModal = false;
  showDetailDialog = false;
  selectedUserId: string | null = null;
  saving = false;
  selectedCount = 0;
  showConfirmDelete = false;
  showUnassignConfirm = false;
  unassignErrorMsg = '';
  deleteType: 'single' | 'bulk' = 'single';
  userIdToDelete: string | null = null;

  newUser = { name: '', email: '', password: '', roleId: '', employeeId: '', department: '' };

  isMobile = this.platform.isMobile;

  gridIcons = {
    filter: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6366f1; opacity: 0.8;"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    sortAscending: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6366f1;"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>',
    sortDescending: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #6366f1;"><path d="m19 12-7 7-7-7"/><path d="M12 5v14"/></svg>'
  };

  columnDefs: ColDef[] = [
    {
      field: 'name',
      headerName: 'Name',
      flex: 2,
      cellClass: 'cursor-pointer font-semibold text-slate-800 hover:underline transition-all',
      onCellClicked: (params: any) => {
        this.openUserDetail(params.data.id);
      }
    },
    {
      field: 'email',
      headerName: 'Email',
      flex: 2,
      cellRenderer: (params: any) => {
        if (!params.value) return '-';
        return `
          <div class="flex items-center justify-between group">
            <span class="truncate">${escapeHtml(params.value)}</span>
            <button class="copy-btn opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-primary transition-all ml-2 flex items-center justify-center cursor-pointer" 
                    title="Copy to clipboard">
              <svg class="copy-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
              <svg class="check-icon hidden text-emerald-600" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
          </div>
        `;
      },
      onCellClicked: (event: any) => {
        const btn = event.event.target.closest('.copy-btn') as HTMLElement;
        if (btn) {
          navigator.clipboard.writeText(event.value);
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
        }
      }
    },
    {
      headerName: 'Assets',
      flex: 0.8,
      valueGetter: (params: any) => params.data.assets?.length || 0,
      cellRenderer: (params: any) => {
        const count = params.value;
        if (count === 0) return `<span class="text-slate-400">0</span>`;
        return `
          <div class="flex items-center">
            <span class="px-2.5 py-1 bg-indigo-50 text-indigo-600 rounded-lg font-bold text-xs border border-indigo-100">
              ${escapeHtml(count)}
            </span>
          </div>
        `;
      }
    },
    {
      field: 'role',
      headerName: 'Role',
      flex: 1,
      headerClass: 'ag-header-center',
      cellClass: 'flex items-center justify-center text-center',
      valueGetter: (params: any) => params.data.role?.name,
      cellRenderer: (params: any) => {
        const role = params.data.role;
        if (!role?.name) return '<span class="text-slate-300 font-medium text-xs">—</span>';
        const name = role.name.toLowerCase().trim();
        const displayName = name.charAt(0).toUpperCase() + name.slice(1);
        let badgeStyle = 'bg-slate-100 text-slate-600 border-slate-200/70';

        if (name.includes('admin')) {
          badgeStyle = 'bg-indigo-50 text-indigo-700 border-indigo-200/70';
        } else if (name.includes('manager') || name.includes('lead')) {
          badgeStyle = 'bg-purple-50 text-purple-700 border-purple-200/70';
        } else if (name.includes('it') || name.includes('tech') || name.includes('support')) {
          badgeStyle = 'bg-sky-50 text-sky-700 border-sky-200/70';
        } else if (name.includes('view') || name.includes('audit')) {
          badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200/70';
        }

        return `<div class="flex items-center justify-center w-full">
          <span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${badgeStyle}">
            ${escapeHtml(displayName)}
          </span>
        </div>`;
      }
    },
    {
      field: 'isActive',
      headerName: 'Status',
      flex: 1,
      headerClass: 'ag-header-center',
      cellClass: 'flex items-center justify-center text-center',
      cellRenderer: (params: any) => {
        return `
          <div class="flex items-center justify-center gap-1.5 w-full">
            <span class="h-2 w-2 rounded-full ${params.value ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.4)]' : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.4)]'}"></span>
            <span class="text-xs font-semibold ${params.value ? 'text-green-700' : 'text-red-700'}">${params.value ? 'Active' : 'Inactive'}</span>
          </div>
        `;
      }
    },
    {
      headerName: 'Actions',
      width: 110,
      sortable: false,
      filter: false,
      resizable: false,
      suppressMovable: true,
      pinned: 'right' as const,
      cellRenderer: (params: any) => {
        return `
          <div class="flex items-center gap-1 h-full">
            <button class="user-view-btn p-1.5 hover:bg-indigo-50 text-slate-400 hover:text-primary rounded-lg transition-all" title="View Details">
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
            <button class="user-delete-btn p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-500 rounded-lg transition-all" title="Delete User">
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
            </button>
          </div>
        `;
      },
      onCellClicked: (params: any) => {
        const target = params.event?.target as HTMLElement;
        if (target?.closest('.user-delete-btn')) {
          this.ngZone.run(() => {
            this.deleteUser(params.data.id);
          });
        } else if (target?.closest('.user-view-btn')) {
          this.ngZone.run(() => {
            this.openUserDetail(params.data.id);
          });
        }
      }
    }
  ];

  defaultColDef: ColDef = {
    sortable: true,
    filter: true,
    resizable: true,
  };

  saveTableState() {
    const state = {
      searchTerm: this.searchTerm,
      gridFilterModel: this.gridApi ? this.gridApi.getFilterModel() : null
    };
    localStorage.setItem('users_table_state', JSON.stringify(state));
  }

  ngOnInit() {
    this.pageHeaderService.setHeader({
      title: 'Users & Staff',
      subtitle: 'Manage system access and asset assignees'
    });

    const savedStateStr = localStorage.getItem('users_table_state');
    if (savedStateStr) {
      try {
        const state = JSON.parse(savedStateStr);
        this.searchTerm = state.searchTerm || '';
      } catch (e) {
        console.warn('Could not restore user table state:', e);
      }
    }

    this.loadUsers();
    this.loadRoles();
    this.checkQueryParams();
  }

  getRoleBadgeConfig(roleName?: string): { badgeClass: string; displayName: string } {
    const name = (roleName || '').toLowerCase().trim();
    const displayName = name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Unassigned';
    if (name.includes('admin')) {
      return { badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/70', displayName };
    }
    if (name.includes('manager') || name.includes('lead')) {
      return { badgeClass: 'bg-purple-50 text-purple-700 border-purple-200/70', displayName };
    }
    if (name.includes('it') || name.includes('tech') || name.includes('support')) {
      return { badgeClass: 'bg-sky-50 text-sky-700 border-sky-200/70', displayName };
    }
    if (name.includes('view') || name.includes('audit')) {
      return { badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/70', displayName };
    }
    return { badgeClass: 'bg-slate-100 text-slate-600 border-slate-200/70', displayName };
  }

  checkQueryParams() {
    this.route.queryParams.subscribe((params: any) => {
      const userId = params['userId'];
      const search = params['search'];

      if (userId) {
        this.selectedUserId = userId;
        this.showDetailDialog = true;
      } else if (search) {
        this.searchTerm = search;
        this.applyFilter();
        if (this.gridApi) {
          this.gridApi.setGridOption('quickFilterText', search);
        }
        this.saveTableState();
      }
    });
  }

  private notifySuccess(msg: string) {
    setTimeout(() => this.toastr.success(msg), 0);
  }

  private notifyError(msg: string) {
    setTimeout(() => this.toastr.error(msg), 0);
  }

  private notifyWarning(msg: string) {
    setTimeout(() => this.toastr.warning(msg), 0);
  }

  private notifyInfo(msg: string) {
    setTimeout(() => this.toastr.info(msg), 0);
  }

  loadUsers(skipCache = false) {
    this.loading = true;
    this.cdr.markForCheck();
    this.userService.getUsers(skipCache).subscribe({
      next: (res: User[]) => {
        this.users = res;
        this.applyFilter();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.notifyError('Failed to load users');
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  loadRoles() {
    this.userService.getRoles().subscribe({
      next: (res: UserRole[]) => {
        this.roles = res;
        if (res.length > 0) this.newUser.roleId = res[res.length - 1].id;
        this.cdr.markForCheck();
      },
      error: () => {
        this.notifyError('Failed to load roles');
        this.cdr.markForCheck();
      }
    });
  }

  openModal() {
    const defaultRoleId = this.roles.length > 0 ? this.roles[this.roles.length - 1].id : '';
    this.newUser = { name: '', email: '', password: '', roleId: defaultRoleId, employeeId: '', department: '' };
    this.showModal = true;
    this.showDetailDialog = false;
    this.selectedUserId = null;
    this.cdr.markForCheck();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { userId: null },
      queryParamsHandling: 'merge'
    });
  }

  closeModal() {
    this.showModal = false;
    this.cdr.markForCheck();
  }

  public deleteSelectedUsers() {
    if (this.selectedCount === 0) {
      this.notifyWarning('Please select users to delete');
      return;
    }
    this.deleteType = 'bulk';
    this.showConfirmDelete = true;
    this.cdr.detectChanges();
  }

  deleteUser(id: string) {
    this.userIdToDelete = id;
    this.deleteType = 'single';
    this.showConfirmDelete = true;
    this.cdr.detectChanges();
  }

  cancelDelete() {
    this.showConfirmDelete = false;
    this.showUnassignConfirm = false;
    this.userIdToDelete = null;
    this.unassignErrorMsg = '';
    this.cdr.detectChanges();
  }

  executeDelete(force: boolean = false) {
    if (this.deleteType === 'single' && this.userIdToDelete) {
      this.userService.deleteUser(this.userIdToDelete, force).subscribe({
        next: () => {
          this.notifySuccess('User deleted successfully');
          this.loadUsers();
          this.showConfirmDelete = false;
          this.showUnassignConfirm = false;
          this.userIdToDelete = null;
          this.cdr.detectChanges();
        },
        error: (err) => {
          if (err.status === 409) {
            this.unassignErrorMsg = err.error.message;
            this.showUnassignConfirm = true;
          } else {
            this.notifyError(err.error?.message || 'Failed to delete user');
            this.showConfirmDelete = false;
          }
          this.cdr.detectChanges();
        }
      });
    } else if (this.deleteType === 'bulk') {
      const selectedNodes = this.gridApi.getSelectedNodes();
      const ids = selectedNodes.map(node => node.data.id);
      this.userService.bulkDeleteUsers(ids, force).subscribe({
        next: (res: any) => {
          if (res.errors && res.errors.length > 0 && !force) {
            this.unassignErrorMsg = `Some selected users have assets assigned. Do you want to unassign assets and delete them?`;
            this.showUnassignConfirm = true;
          } else {
            const deletedCount = res.count || 0;
            const errorCount = res.errors?.length || 0;

            if (deletedCount > 0) {
              this.notifySuccess(`${deletedCount} users deleted successfully`);
            }

            if (errorCount > 0) {
              this.notifyError(`${errorCount} users failed to delete (Check if admin or self).`);
            }

            if (deletedCount > 0 || errorCount === 0) {
              this.loadUsers();
              this.selectedCount = 0;
              this.showConfirmDelete = false;
              this.showUnassignConfirm = false;
            }
          }
          this.cdr.detectChanges();
        },
        error: (err) => {
          if (err.status === 409) {
            this.unassignErrorMsg = err.error.message;
            this.showUnassignConfirm = true;
          } else {
            this.notifyError('Failed to delete users');
          }
          this.cdr.detectChanges();
        }
      });
    }
  }

  createUser() {
    if (!this.newUser.name.trim()) {
      this.notifyWarning('Please enter Full Name');
      return;
    }
    const payload: any = {
      name: this.newUser.name.trim(),
      roleId: this.newUser.roleId || undefined,
    };
    if (this.newUser.employeeId?.trim()) payload.employeeId = this.newUser.employeeId.trim();
    if (this.newUser.department?.trim()) payload.department = this.newUser.department.trim();
    if (this.newUser.email?.trim()) {
      payload.email = this.newUser.email.trim();
    }
    if (this.newUser.password?.trim()) {
      payload.password = this.newUser.password.trim();
    }
    this.saving = true;
    this.cdr.markForCheck();
    this.userService.createUser(payload).subscribe({
      next: () => {
        this.notifySuccess('User created successfully');
        this.showModal = false;
        this.newUser = { name: '', email: '', password: '', roleId: '', employeeId: '', department: '' };
        this.loadUsers(true);
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.notifyError(err?.error?.message || 'Failed to create user');
        this.cdr.markForCheck();
      },
      complete: () => {
        this.saving = false;
        this.cdr.markForCheck();
      }
    });
  }

  onGridReady(params: GridReadyEvent) {
    this.gridApi = params.api;

    // Restore quick filter text
    if (this.searchTerm) {
      this.gridApi.setGridOption('quickFilterText', this.searchTerm);
    }

    // Restore column filter model
    const savedStateStr = localStorage.getItem('users_table_state');
    if (savedStateStr) {
      try {
        const state = JSON.parse(savedStateStr);
        if (state.gridFilterModel && Object.keys(state.gridFilterModel).length > 0) {
          setTimeout(() => {
            this.gridApi.setFilterModel(state.gridFilterModel);
          }, 200);
        }
      } catch (e) {
        console.warn('Could not restore user AG Grid filter model:', e);
      }
    }
  }

  onFilterChanged() {
    this.saveTableState();
  }

  public onSelectionChanged() {
    this.selectedCount = this.gridApi.getSelectedNodes().length;
  }

  async exportToExcel() {
    if (!this.users || this.users.length === 0) {
      this.notifyWarning('No users to export');
      return;
    }
    try {
      this.notifyInfo('Preparing Excel export...');
      const dataToExport = this.users.map(user => ({
        'Name': user.name,
        'Email': user.email,
        'Role': user.role?.name || '',
        'Status': user.isActive ? 'Active' : 'Inactive',
        'Assigned Assets (Serials)': user.assets?.map((a: any) => a.serialNumber).join(', ') || 'None'
      }));
      await this.excelExportService.exportToExcel(dataToExport, 'users');
      this.notifySuccess('Users exported to Excel');
    } catch (err: any) {
      console.error('Failed to export users to Excel:', err);
      this.notifyError('Failed to export users to Excel');
    }
  }

  applyFilter() {
    const term = this.searchTerm.trim().toLowerCase();
    let list = this.users;

    if (this.selectedRoleId) {
      list = list.filter(user => user.role?.id === this.selectedRoleId);
    }

    if (term) {
      list = list.filter(user =>
        (user.name?.toLowerCase().includes(term)) ||
        (user.email?.toLowerCase().includes(term)) ||
        (user.role?.name?.toLowerCase().includes(term))
      );
    }

    this.filteredUsers = list;
    this.cdr.markForCheck();
  }

  onSearch(event: Event) {
    const target = event.target as HTMLInputElement;
    this.searchTerm = target.value;
    this.applyFilter();
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchTerm);
    }
    this.saveTableState();
  }
}
