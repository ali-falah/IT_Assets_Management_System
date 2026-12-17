export type StatusTone = 'stock' | 'in-use' | 'service' | 'damaged' | 'removed' | 'default';

const STATUS_BADGE_CLASSES: Record<StatusTone, string> = {
  stock: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  'in-use': 'bg-blue-50 text-blue-700 border-blue-200/80',
  service: 'bg-amber-50 text-amber-800 border-amber-200/80',
  damaged: 'bg-rose-50 text-rose-700 border-rose-200/80',
  removed: 'bg-slate-100 text-slate-600 border-slate-200 line-through',
  default: 'bg-purple-50 text-purple-700 border-purple-200/80',
};

const STATUS_DOT_CLASSES: Record<StatusTone, string> = {
  stock: 'bg-emerald-500',
  'in-use': 'bg-blue-500',
  service: 'bg-amber-500',
  damaged: 'bg-rose-500',
  removed: 'bg-slate-400',
  default: 'bg-indigo-400',
};

export function getStatusTone(statusName?: string | null): StatusTone {
  const name = (statusName || '').toLowerCase();
  if (name.includes('stock') || name.includes('available') || name.includes('ready')) return 'stock';
  if (name.includes('use') || name.includes('assigned') || name.includes('deploy')) return 'in-use';
  if (name.includes('service') || name.includes('maintenance') || name.includes('repair')) return 'service';
  if (name.includes('damag') || name.includes('broken') || name.includes('lost')) return 'damaged';
  if (name.includes('removed') || name.includes('retir') || name.includes('dispos')) return 'removed';
  return 'default';
}

export function getStatusBadgeClass(statusName?: string | null): string {
  return STATUS_BADGE_CLASSES[getStatusTone(statusName)];
}

export function getStatusDotClass(statusName?: string | null): string {
  return STATUS_DOT_CLASSES[getStatusTone(statusName)];
}

export function getStatusOrder(statusName?: string | null): number {
  const order: Record<string, number> = {
    stock: 0,
    'in-use': 1,
    'in use': 1,
    assigned: 1,
    'on-hold': 2,
    'on hold': 2,
    'out of service': 3,
    service: 3,
    maintenance: 3,
    damaged: 4,
    broken: 4,
    removed: 5,
    retired: 5,
    disposed: 5,
  };
  return order[(statusName || '').toLowerCase()] ?? 99;
}
