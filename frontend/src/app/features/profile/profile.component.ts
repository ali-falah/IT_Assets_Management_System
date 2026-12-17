import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { PageHeaderService } from '../../core/services/page-header.service';
import { ProfileService, UserProfile } from '../../core/services/profile.service';
import { AuthState } from '../../core/store/auth/auth.reducer';
import { Store } from '@ngrx/store';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  templateUrl: './profile.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProfileComponent implements OnInit {
  private store = inject(Store<{ auth: AuthState }>);
  private currentUserSignal = this.store.selectSignal(state => state.auth.user);
  private profileService = inject(ProfileService);
  private pageHeaderService = inject(PageHeaderService);
  private toastr = inject(ToastrService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);

  profile: UserProfile | null = null;
  loading = true;
  saving = false;
  passwordForm = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', Validators.required]
  });

  get currentUser(): any {
    return this.currentUserSignal();
  }

  get displayName(): string {
    return this.profile?.name || this.currentUser?.name || this.profile?.email || this.currentUser?.email || 'User';
  }

  get displayEmail(): string {
    return this.profile?.email || this.currentUser?.email || 'No email address';
  }

  get displayRole(): string {
    const role = this.profile?.role || this.currentUser?.role;
    return typeof role === 'string' ? role : role?.name || 'viewer';
  }

  ngOnInit(): void {
    this.pageHeaderService.setHeader({ title: 'Profile & Security', subtitle: 'Manage your account password' });
    this.profileService.getProfile().subscribe({
      next: profile => {
        this.profile = profile;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  changePassword(): void {
    if (this.passwordForm.invalid || this.saving) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { currentPassword, newPassword, confirmPassword } = this.passwordForm.value;
    if (newPassword !== confirmPassword) {
      this.toastr.error('New password and confirmation do not match.');
      return;
    }

    this.saving = true;
    this.profileService.changePassword(currentPassword!, newPassword!).subscribe({
      next: () => {
        this.saving = false;
        this.passwordForm.reset();
        this.toastr.success('Password changed successfully');
        this.cdr.markForCheck();
      },
      error: error => {
        this.saving = false;
        this.toastr.error(error?.error?.message || 'Failed to change password');
        this.cdr.markForCheck();
      }
    });
  }
}
