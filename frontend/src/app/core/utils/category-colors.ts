export interface CategoryTone {
  box: string;
  icon: string;
}

const CATEGORY_TONES: Record<string, CategoryTone> = {
  slate: { box: 'bg-slate-50 border-slate-100', icon: 'text-slate-500' },
  indigo: { box: 'bg-indigo-50 border-indigo-100', icon: 'text-indigo-500' },
  blue: { box: 'bg-blue-50 border-blue-100', icon: 'text-blue-500' },
  sky: { box: 'bg-sky-50 border-sky-100', icon: 'text-sky-500' },
  teal: { box: 'bg-teal-50 border-teal-100', icon: 'text-teal-500' },
  emerald: { box: 'bg-emerald-50 border-emerald-100', icon: 'text-emerald-500' },
  green: { box: 'bg-green-50 border-green-100', icon: 'text-green-500' },
  amber: { box: 'bg-amber-50 border-amber-100', icon: 'text-amber-500' },
  orange: { box: 'bg-orange-50 border-orange-100', icon: 'text-orange-500' },
  red: { box: 'bg-red-50 border-red-100', icon: 'text-red-500' },
  rose: { box: 'bg-rose-50 border-rose-100', icon: 'text-rose-500' },
  purple: { box: 'bg-purple-50 border-purple-100', icon: 'text-purple-500' },
};

export function getCategoryTone(color?: string | null): CategoryTone {
  return CATEGORY_TONES[color || ''] ?? CATEGORY_TONES['slate'];
}
