import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, SimpleChanges, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { resolveAssetImageUrl } from '../../../core/utils/asset-image-url';
import { ApiRequestPolicyService } from '../../../core/services/api-request-policy.service';

@Component({
  selector: 'app-authenticated-asset-image',
  standalone: true,
  imports: [CommonModule],
  template: `<img *ngIf="imageSrc" [src]="imageSrc" [alt]="alt" [class]="imageClass">`,
  host: { class: 'block h-full w-full' },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AuthenticatedAssetImageComponent implements OnChanges, OnDestroy {
  @Input() src?: string | null;
  @Input() alt = '';
  @Input() imageClass = '';

  imageSrc: string | null = null;
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private apiPolicy = inject(ApiRequestPolicyService);
  private request?: Subscription;
  private objectUrl: string | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['src']) return;
    this.request?.unsubscribe();
    this.revokeObjectUrl();
    const resolved = resolveAssetImageUrl(this.src);
    if (!resolved) {
      this.imageSrc = null;
      return;
    }

    if (/^(data:|blob:)/i.test(resolved)) {
      this.imageSrc = resolved;
      return;
    }

    if (!resolved.includes('/files/content/') || !this.apiPolicy.isConfiguredApiUrl(resolved)) {
      this.imageSrc = null;
      return;
    }

    this.request = this.http.get(resolved, { responseType: 'blob' }).subscribe({
      next: blob => {
        this.objectUrl = URL.createObjectURL(blob);
        this.imageSrc = this.objectUrl;
        this.cdr.markForCheck();
      },
      error: () => {
        this.imageSrc = null;
        this.cdr.markForCheck();
      }
    });
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.revokeObjectUrl();
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}
