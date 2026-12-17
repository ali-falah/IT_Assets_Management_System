export interface AssetStatusLike {
  slug?: string | null;
  name?: string | null;
}

export interface AssignmentAssetLike {
  assignedUserId?: string | null;
  category?: { name?: string | null } | null;
}

function statusText(status?: AssetStatusLike | null): string {
  return `${status?.slug || ''} ${status?.name || ''}`.toLowerCase();
}

/** UI classification only; assignment/status enforcement remains on the backend. */
export function isLaptopCategory(categoryName?: string | null): boolean {
  const name = (categoryName || '').toLowerCase();
  return name === 'laptop' || name === 'laptops' || name.includes('laptop');
}

export const DIRECT_LAPTOP_TRANSFER_MESSAGE = 'This laptop is currently assigned and must be returned to stock before transferring.';

/** Mirrors the backend guard for immediate UI feedback; the API still enforces it. */
export function isDirectLaptopTransfer(asset: AssignmentAssetLike | null | undefined, newUserId?: string | null): boolean {
  return !!asset?.assignedUserId
    && !!newUserId
    && newUserId !== asset.assignedUserId
    && isLaptopCategory(asset.category?.name);
}

export function isLaptopAssignmentFromStock(asset: AssignmentAssetLike | null | undefined, newUserId?: string | null): boolean {
  return !asset?.assignedUserId && !!newUserId && isLaptopCategory(asset?.category?.name);
}

export function isStockStatus(status?: AssetStatusLike | null): boolean {
  const text = statusText(status);
  return text.includes('available') || text.includes('stock');
}

export function isDamagedStatus(status?: AssetStatusLike | null): boolean {
  const text = statusText(status);
  return text.includes('damaged') || text.includes('broken');
}

export function isRemovedStatus(status?: AssetStatusLike | null): boolean {
  const text = statusText(status);
  return text.includes('removed') || text.includes('retired') || text.includes('disposed');
}
