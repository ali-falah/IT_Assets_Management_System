import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, ChangeDetectorRef, NgZone } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { BarcodeFormat } from '@zxing/library';
import { ZXingScannerModule } from '@zxing/ngx-scanner';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { map } from 'rxjs';
import { Asset, AssetService } from '../../core/services/asset.service';
import { Location, MasterDataService, Status } from '../../core/services/master-data.service';
import { OfflineManagerService } from '../../core/services/offline-manager.service';
import { UserService } from '../../core/services/user.service';
import { PermissionsService } from '../../core/services/permissions.service';
import { PlatformService } from '../../core/services/platform.service';
import { isLaptopCategory } from '../../core/utils/asset-rules';
import { getCategoryTone } from '../../core/utils/category-colors';
import { ConfirmationModalComponent } from '../../shared/components/confirmation-modal/confirmation-modal.component';
import { SearchableSelectComponent } from '../../shared/components/searchable-select/searchable-select.component';
import { AuthenticatedAssetImageComponent } from '../../shared/components/authenticated-asset-image/authenticated-asset-image.component';

@Component({
  selector: 'app-scanner',
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule, ZXingScannerModule, SearchableSelectComponent, FormsModule, ReactiveFormsModule, AuthenticatedAssetImageComponent, ConfirmationModalComponent],
  templateUrl: './scanner.component.html',
  styleUrls: ['./scanner.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScannerComponent implements OnInit {
  private assetService = inject(AssetService);
  private userService = inject(UserService);
  private masterDataService = inject(MasterDataService);
  private toastr = inject(ToastrService);
  private router = inject(Router);
  private offlineManager = inject(OfflineManagerService);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);
  private platform = inject(PlatformService);
  readonly permissions = inject(PermissionsService);

  isOffline$ = this.offlineManager.getOnlineStatus().pipe(map(online => !online));

  hasPermission = true;
  cameraError: 'insecure-context' | 'unsupported' | 'permission-denied' | 'not-found' | 'unavailable' | null = null;
  cameras: MediaDeviceInfo[] = [];
  currentDevice: MediaDeviceInfo | undefined = undefined;
  scannerEnabled = true;

  statuses: Status[] = [];
  availableStatusId: string | null = null;
  assignedStatusId: string | null = null;

  locations: any[] = [];
  selectedLocationId: string | null = null;
  selectedStatusId: string | null = null;


  formatsEnabled: BarcodeFormat[] = [
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX
  ];

  videoConstraints: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    facingMode: 'environment'
  };

  zoomLevel = 1;
  minZoom = 1;
  maxZoom = 5;
  zoomSupported = false;
  videoTrack: MediaStreamTrack | null = null;

  torchEnabled = false;
  torchAvailable = false;
  scannedAsset: Asset | null = null;
  notFoundCode: string | null = null;
  loading = false;
  lastScannedCode: string | null = null;
  lastScannedTime: number = 0;

  batchMode = false;
  batchAssets: Asset[] = [];
  isScanningPaused = false;
  scanFlash: 'success' | 'error' | null = null;

  employees: any[] = [];
  selectedEmployeeId: string | null = null;
  batchEmployeeId: string | null = null;
  pendingBulkEmployeeId: string | null = null;
  showLaptopWarningModal = false;
  laptopWarningMessage = '';
  isActionLoading = false;

  private audioCtx: AudioContext | null = null;

  get filteredEmployees() {
    if (!this.scannedAsset?.assignedUserId) return this.employees;
    return this.employees.filter(e => e.id !== this.scannedAsset?.assignedUserId);
  }

  ngOnInit() {
    this.loadEmployees();
    this.loadStatuses();
    this.loadLocations();

    const secureContext = typeof window !== 'undefined' && window.isSecureContext;
    const hasCameraApi = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
    if (!secureContext) {
      this.cameraError = 'insecure-context';
      this.hasPermission = false;
      this.scannerEnabled = false;
    } else if (!hasCameraApi) {
      this.cameraError = 'unsupported';
      this.hasPermission = false;
      this.scannerEnabled = false;
    } else if (!this.platform.isTauri && window.matchMedia?.('(pointer: coarse)').matches) {
      // Mobile browsers commonly require camera access to start from a user gesture.
      this.scannerEnabled = false;
    }
  }

  loadLocations() {
    this.masterDataService.getLocations().subscribe(res => {
      this.locations = res.map((l: any) => ({
        id: l.id,
        name: l.name
      }));
    });
  }

  loadEmployees() {
    this.userService.getUsers().subscribe(users => {
      this.employees = users
        .filter((u: any) => u.role?.name === 'employee' || u.role === 'employee')
        .map((u: any) => ({
          id: u.id,
          name: u.name
        }));
    });
  }

  loadStatuses() {
    this.masterDataService.getStatuses().subscribe(res => {
      this.statuses = res;
      this.availableStatusId = res.find(s => s.slug === 'available' || s.slug === 'stock' || s.name.toLowerCase().includes('available') || s.name.toLowerCase().includes('stock'))?.id || null;
      this.assignedStatusId = res.find(s => s.slug === 'assigned' || s.slug === 'in-use' || s.name.toLowerCase().includes('assigned'))?.id || null;
    });
  }

  toggleScanner() {
    if (this.scannerEnabled) {
      this.scannerEnabled = false;
    } else {
      this.requestPermission();
    }
    if (this.scannerEnabled) {
      this.isScanningPaused = false;
    }
  }

  toggleBatchMode() {
    this.batchMode = !this.batchMode;
    this.resetScanner();
    this.toastr.info(this.batchMode ? 'Batch Mode Enabled' : 'Single Scan Mode Enabled');
  }

  onCodeResult(resultString: string) {
    if (this.isScanningPaused) return;

    const now = Date.now();
    if (resultString === this.lastScannedCode && now - this.lastScannedTime < 2000) return;

    this.lastScannedCode = resultString;
    this.lastScannedTime = now;

    this.isScanningPaused = true;
    this.searchAsset(resultString);
  }

  searchAsset(term: string) {
    this.loading = !this.batchMode;
    const normalizedTerm = term.trim().toUpperCase();
    this.assetService.getAssetBySerial(normalizedTerm).subscribe({
      next: (asset) => {
        this.playBeep('success');
        this.triggerFlash('success');
        this.triggerHaptic('success');

        if (this.batchMode) {
          const exists = this.batchAssets.some(a => a.id === asset.id);
          if (!exists) {
            this.batchAssets.unshift(asset);
            this.toastr.success(`Added: ${asset.name}`);
          } else {
            this.toastr.warning('Asset already in batch');
          }
          this.resumeScanning();
        } else {
          this.scannedAsset = asset;
          this.selectedEmployeeId = asset.assignedUserId || null;
          this.selectedLocationId = asset.locationId || null;
          this.selectedStatusId = asset.statusId || null;
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        if (err?.status === 404) {
          this.playBeep('error');
          this.triggerFlash('error');
          this.triggerHaptic('error');
          if (this.batchMode) {
            this.toastr.error(`Not found: ${normalizedTerm}`);
            this.resumeScanning();
          } else {
            this.notFoundCode = normalizedTerm;
            this.isScanningPaused = true;
          }
        } else {
          this.toastr.error('Error searching for asset');
          if (this.batchMode) {
            this.resumeScanning();
          } else {
            this.isScanningPaused = false;
          }
        }
        this.cdr.detectChanges();
      }
    });
  }

  private resumeScanning() {
    setTimeout(() => {
      this.isScanningPaused = false;
      this.cdr.detectChanges();
    }, 1000);
  }

  private triggerFlash(type: 'success' | 'error') {
    this.scanFlash = type;
    setTimeout(() => {
      this.scanFlash = null;
    }, 500);
  }

  private playBeep(type: 'success' | 'error') {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      const oscillator = this.audioCtx.createOscillator();
      const gainNode = this.audioCtx.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(this.audioCtx.destination);

      if (type === 'success') {
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(880, this.audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
        oscillator.start();
        oscillator.stop(this.audioCtx.currentTime + 0.1);
      } else {
        oscillator.type = 'sawtooth';
        oscillator.frequency.setValueAtTime(220, this.audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
        oscillator.start();
        oscillator.stop(this.audioCtx.currentTime + 0.3);
      }
    } catch (e) {
      console.warn('Audio feedback failed', e);
    }
  }

  private triggerHaptic(type: 'success' | 'error') {
    if ('vibrate' in navigator) {
      if (type === 'success') {
        navigator.vibrate(100);
      } else {
        navigator.vibrate([100, 50, 100]);
      }
    }
  }

  removeFromBatch(index: number) {
    this.batchAssets.splice(index, 1);
  }

  clearBatch() {
    this.batchAssets = [];
  }

  bulkAssign() {
    if (!this.permissions.canManageAssets || !this.batchEmployeeId || this.batchAssets.length === 0 || !this.assignedStatusId) return;
    const employeeId = this.batchEmployeeId;
    const laptops = this.batchAssets.filter(a => isLaptopCategory(a.category?.name));
    if (laptops.length === 0) {
      this.executeBulkAssign(employeeId);
      return;
    }

    const batchIds = this.batchAssets.map(a => a.id);
    this.assetService.getAssets({ assignedUserId: employeeId }).subscribe({
      next: (res) => {
        const existing = res.data.find(a => !batchIds.includes(a.id) && isLaptopCategory(a.category?.name));
        if (existing) {
          this.pendingBulkEmployeeId = employeeId;
          this.laptopWarningMessage = `This employee already has a laptop assigned (Serial: ${existing.serialNumber || 'N/A'}). Do you want to proceed?`;
          this.showLaptopWarningModal = true;
          this.cdr.detectChanges();
        } else {
          this.executeBulkAssign(employeeId);
        }
      },
      error: () => this.executeBulkAssign(employeeId)
    });
  }

  confirmBulkLaptopAssignment() {
    this.showLaptopWarningModal = false;
    if (this.pendingBulkEmployeeId) {
      this.executeBulkAssign(this.pendingBulkEmployeeId);
    }
    this.pendingBulkEmployeeId = null;
  }

  cancelBulkLaptopAssignment() {
    this.showLaptopWarningModal = false;
    this.pendingBulkEmployeeId = null;
    this.toastr.info('Assignment cancelled');
  }

  private executeBulkAssign(employeeId: string) {
    this.runBulkUpdate({ assignedUserId: employeeId, statusId: this.assignedStatusId || undefined }, 'assigned');
  }

  bulkReturn() {
    if (!this.permissions.canManageAssets || this.batchAssets.length === 0 || !this.availableStatusId) return;
    this.runBulkUpdate({ assignedUserId: null, statusId: this.availableStatusId || undefined }, 'returned to stock');
  }

  private runBulkUpdate(data: any, actionLabel: string) {
    this.isActionLoading = true;
    const ids = this.batchAssets.map(a => a.id);
    this.assetService.bulkUpdateAssets(ids, data).subscribe({
      next: (res: any) => {
        const result = res?.data ?? res;
        const failed: string[] = result?.errors || [];
        const updated = result?.updated ?? ids.length - failed.length;
        if (failed.length === 0) {
          this.toastr.success(`${updated} assets ${actionLabel}`);
          this.clearBatch();
        } else {
          this.toastr.warning(`${updated} assets ${actionLabel}, ${failed.length} failed. ${failed[0]}`, '', { timeOut: 8000 });
          this.batchAssets = this.batchAssets.filter(a => failed.some(f => f.includes(a.id)));
        }
        this.isActionLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.toastr.error(err?.error?.message || `Bulk update failed`);
        this.isActionLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  categoryBoxClass(asset: Asset): string {
    return getCategoryTone(asset.category?.color).box;
  }

  categoryIconClass(asset: Asset): string {
    return getCategoryTone(asset.category?.color).icon;
  }

  onTorchCompatible(event: boolean) {
    this.torchAvailable = event;
  }

  toggleTorch() {
    this.torchEnabled = !this.torchEnabled;
  }

  onPermissionResponse(result: boolean) {
    this.hasPermission = result;
    this.cameraError = result ? null : 'permission-denied';
    this.cdr.detectChanges();
  }

  requestPermission() {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      this.cameraError = 'insecure-context';
      this.hasPermission = false;
      this.scannerEnabled = false;
      this.cdr.detectChanges();
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      })
        .then((stream) => {
          this.hasPermission = true;
          this.cameraError = null;
          this.scannerEnabled = true;
          this.cdr.detectChanges();
          stream.getTracks().forEach(t => t.stop());
        })
        .catch(err => {
          console.error('Camera permission request failed:', err);
          this.hasPermission = false;
          this.cameraError = this.cameraErrorFor(err);
          this.cdr.detectChanges();
          if (this.cameraError === 'permission-denied') {
            this.toastr.error('Camera access was denied. Allow camera access for this site in your browser settings.');
          } else if (this.cameraError === 'not-found') {
            this.toastr.error('No camera was found on this device.');
          } else if (this.cameraError === 'unavailable') {
            this.toastr.error('The camera is busy or unavailable. Close other apps using it and try again.');
          }
        });
    } else {
      this.hasPermission = false;
      this.cameraError = 'unsupported';
      this.scannerEnabled = false;
      this.cdr.detectChanges();
    }
  }

  private cameraErrorFor(error: any): 'insecure-context' | 'unsupported' | 'permission-denied' | 'not-found' | 'unavailable' {
    if (typeof window !== 'undefined' && !window.isSecureContext) return 'insecure-context';
    switch (error?.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
      case 'SecurityError':
        return 'permission-denied';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'not-found';
      case 'NotReadableError':
      case 'TrackStartError':
      case 'AbortError':
        return 'unavailable';
      default:
        return 'unsupported';
    }
  }

  onCamerasFound(devices: MediaDeviceInfo[]) {
    this.cameras = devices;
    if (devices && devices.length > 0) {
      this.hasPermission = true;
      if (!this.currentDevice) {
        const backCamera = devices.find(d => /back|rear|environment/i.test(d.label));
        this.currentDevice = backCamera || devices[0];
      }
    }
    this.cdr.detectChanges();
    setTimeout(() => this.checkZoomCapabilities(), 1000);
  }

  onDeviceChange(device: MediaDeviceInfo) {
    this.currentDevice = device;
    this.zoomSupported = false;
    setTimeout(() => this.checkZoomCapabilities(), 2000);
  }

  private checkZoomCapabilities() {
    const videoElement = document.querySelector('zxing-scanner video') as HTMLVideoElement;
    if (!videoElement || !videoElement.srcObject) return;

    const stream = videoElement.srcObject as MediaStream;
    const tracks = stream.getVideoTracks();
    if (tracks.length > 0) {
      this.videoTrack = tracks[0];
      const capabilities = this.videoTrack.getCapabilities() as any;
      if (capabilities && capabilities.zoom) {
        this.zoomSupported = true;
        this.minZoom = capabilities.zoom.min;
        this.maxZoom = capabilities.zoom.max;
        this.zoomLevel = (this.videoTrack.getSettings() as any).zoom || this.minZoom;
      }
    }
  }

  onZoomChange(event: any) {
    const value = parseFloat(event.target.value);
    this.zoomLevel = value;
    if (this.videoTrack) {
      try {
        const constraints: any = {
          advanced: [{ zoom: value }]
        };

        const capabilities = this.videoTrack.getCapabilities() as any;
        if (capabilities.imageStabilizationMode) {
          constraints.advanced.push({ imageStabilizationMode: 'cinematic' });
        }

        if (capabilities.focusMode && capabilities.focusMode.includes('continuous')) {
          constraints.advanced.push({ focusMode: 'continuous' });
        }

        this.videoTrack.applyConstraints(constraints);
      } catch (e) {
        console.error('Failed to apply constraints:', e);
      }
    }
  }

  switchCamera() {
    if (this.cameras.length > 1) {
      const currentIndex = this.currentDevice ? this.cameras.indexOf(this.currentDevice) : 0;
      const nextIndex = (currentIndex + 1) % this.cameras.length;
      this.currentDevice = this.cameras[nextIndex];
    }
  }

  onScanError(error: any) {
    console.warn('Scanner error:', error);
  }

  manualSearch(term: string) {
    if (!term.trim()) return;
    this.searchAsset(term.trim());
  }

  resetScanner() {
    this.scannedAsset = null;
    this.notFoundCode = null;
    this.selectedEmployeeId = null;
    this.selectedLocationId = null;
    this.selectedStatusId = null;
    this.scannerEnabled = true;
    this.isScanningPaused = false;
    this.lastScannedCode = null;
    this.cdr.detectChanges();
  }

  saveScannedAssetChanges() {
    if (!this.permissions.canManageAssets || !this.scannedAsset) return;

    const payload = {
      assignedUserId: this.selectedEmployeeId,
      locationId: this.selectedLocationId,
      statusId: this.selectedStatusId
    };

    this.executeSaveScannedAssetChanges(payload);
  }

  private executeSaveScannedAssetChanges(payload: any) {
    if (!this.scannedAsset) return;
    this.isActionLoading = true;
    this.assetService.updateAsset(this.scannedAsset.id, payload).subscribe({
      next: () => {
        this.ngZone.run(() => {
          this.toastr.success('Asset updated successfully');
          this.reloadAsset();
        });
      },
      error: (err: any) => {
        this.ngZone.run(() => {
          this.toastr.error(err.error?.message || 'Failed to update asset');
          this.isActionLoading = false;
          this.cdr.detectChanges();
        });
      }
    });
  }

  goToEdit() {
    if (this.scannedAsset && this.permissions.canManageAssets) {
      this.router.navigate(['/assets', this.scannedAsset.id, 'edit']);
    }
  }

  private reloadAsset() {
    if (!this.scannedAsset) return;
    this.assetService.getAsset(this.scannedAsset.id).subscribe({
      next: (asset) => {
        this.scannedAsset = asset;
        this.selectedEmployeeId = null;
        this.isActionLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        console.warn('Could not reload asset after action, using existing local data.');
        this.isActionLoading = false;
        this.cdr.detectChanges();
      }
    });
  }
}
