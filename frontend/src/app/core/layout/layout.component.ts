import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { NavigationEnd, Router, RouterModule, RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { LucideAngularModule } from 'lucide-angular';
import { Observable, Subject, Subscription, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { filter } from 'rxjs/operators';
import { OfflineManagerService } from '../services/offline-manager.service';
import { NotificationsService } from '../services/notifications.service';
import { PermissionsService } from '../services/permissions.service';
import { PageHeaderService } from '../services/page-header.service';
import { PlatformService } from '../services/platform.service';
import { SearchResult, SearchService } from '../services/search.service';
import { User } from '../services/user.service';
import * as AuthActions from '../store/auth/auth.actions';
import { AuthState } from '../store/auth/auth.reducer';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterModule, LucideAngularModule],
  templateUrl: './layout.component.html',
  styleUrls: ['./layout.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LayoutComponent implements OnInit, OnDestroy {
  public pageHeaderService = inject(PageHeaderService);
  readonly permissions = inject(PermissionsService);
  private store = inject(Store<{ auth: AuthState }>);
  private router = inject(Router);
  private searchService = inject(SearchService);
  private offlineManager = inject(OfflineManagerService);
  private notifications = inject(NotificationsService);
  private platform = inject(PlatformService);
  private cdr = inject(ChangeDetectorRef);
  private routerSubscription?: Subscription;
  private searchSubscription?: Subscription;

  isCollapsed = localStorage.getItem('sidebar_collapsed') !== null
    ? localStorage.getItem('sidebar_collapsed') === 'true'
    : true; // Default closed

  isProfileMenuOpen = false;
  isCommandPaletteOpen = false;
  showNotifications = false;
  notifications$ = this.notifications.notifications$;
  unreadCount$ = this.notifications.unreadCount$;
  isMobile = this.platform.isMobile;

  // Offline / queue state
  isOnline$: Observable<boolean> = this.offlineManager.getOnlineStatus();
  queueCount$: Observable<number> = this.offlineManager.queueCount$;
  lastSyncedAt: Date | null = null;
  showOfflineBanner = false;
  private onlineSubscription?: Subscription;
  
  searchTerms = new Subject<string>();
  searchResults: SearchResult = { assets: [], users: [] };
  isSearching = false;

  user$: Observable<User | null> = this.store.select(state => state.auth.user);
  userInitials$: Observable<string> = this.user$.pipe(
    map(user => {
      if (!user?.name) return '?';
      return user.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2);
    })
  );

  get isAdmin(): boolean {
    return this.permissions.isAdmin;
  }

  ngOnInit() {
    this.notifications.load().subscribe({ error: () => {} });

    // Track online/offline for banner
    const ts = this.offlineManager.getLastSyncedAt();
    this.lastSyncedAt = ts ? new Date(ts) : null;
    this.onlineSubscription = this.isOnline$.subscribe(online => {
      this.showOfflineBanner = !online;
      if (online) {
        // Refresh last sync time after coming back online
        setTimeout(() => {
          const newTs = this.offlineManager.getLastSyncedAt();
          this.lastSyncedAt = newTs ? new Date(newTs) : null;
        }, 3000);
      }
    });

    this.searchSubscription = this.searchTerms.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap(term => {
        if (!term || term.length < 2) {
          return of({ assets: [], users: [] });
        }
        this.isSearching = true;
        return this.searchService.search(term);
      })
    ).subscribe(results => {
      this.searchResults = results;
      this.isSearching = false;
    });

    // Close menus on navigation
    this.routerSubscription = this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      this.isProfileMenuOpen = false;
      this.isCommandPaletteOpen = false;
      this.showNotifications = false;
    });

    this.checkScreenSize();
  }

  ngOnDestroy() {
    this.routerSubscription?.unsubscribe();
    this.searchSubscription?.unsubscribe();
    this.onlineSubscription?.unsubscribe();
  }

  private checkScreenSize() {
    const saved = localStorage.getItem('sidebar_collapsed');
    if (saved !== null) {
      this.isCollapsed = saved === 'true';
    } else {
      this.isCollapsed = true; // Default closed
    }
  }

  toggleSidebar() {
    this.isCollapsed = !this.isCollapsed;
    localStorage.setItem('sidebar_collapsed', String(this.isCollapsed));
    this.cdr.markForCheck();
  }

  toggleProfileMenu(event?: MouseEvent) {
    if (event) event.stopPropagation();
    this.isProfileMenuOpen = !this.isProfileMenuOpen;
    this.cdr.markForCheck();
  }

  logout() {
    this.store.dispatch(AuthActions.logout());
  }

  toggleNotifications(): void {
    this.showNotifications = !this.showNotifications;
    if (this.showNotifications) {
      this.isProfileMenuOpen = false;
      this.notifications.load(true).subscribe({ error: () => {} });
    }
    this.cdr.markForCheck();
  }

  markNotificationRead(id: string): void {
    this.notifications.markRead(id).subscribe({ error: () => {} });
  }

  markAllNotificationsRead(): void {
    this.notifications.markAllRead().subscribe({ error: () => {} });
  }

  openCommandPalette() {
    this.isCommandPaletteOpen = true;
    this.searchResults = { assets: [], users: [] };
  }

  closeCommandPalette() {
    this.isCommandPaletteOpen = false;
  }

  onSearchInput(event: Event) {
    const term = (event.target as HTMLInputElement).value;
    this.searchTerms.next(term);
  }

  navigateToResult(type: string, id: string) {
    this.closeCommandPalette();
    if (type === 'asset') {
      this.router.navigate(this.permissions.canManageAssets ? ['/assets', id, 'edit'] : ['/assets']);
    } else if (type === 'user' && this.permissions.canViewUsers) {
      this.router.navigate(['/users'], { queryParams: { userId: id } });
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.profile-menu-container')) {
      if (this.isProfileMenuOpen) {
        this.isProfileMenuOpen = false;
        this.cdr.markForCheck();
      }
    }
    if (!target.closest('.notification-trigger') && !target.closest('.notification-menu') && this.showNotifications) {
      this.showNotifications = false;
      this.cdr.markForCheck();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
      event.preventDefault();
      this.openCommandPalette();
    } else if (event.key === 'Escape' && (this.isCommandPaletteOpen || this.showNotifications)) {
      event.preventDefault();
      this.isCommandPaletteOpen = false;
      this.showNotifications = false;
    }
  }
}
