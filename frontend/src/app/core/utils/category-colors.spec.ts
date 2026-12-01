import { getCategoryTone } from './category-colors';

describe('category-colors', () => {
  it('returns complete class names for known category colours', () => {
    expect(getCategoryTone('emerald')).toEqual({ box: 'bg-emerald-50 border-emerald-100', icon: 'text-emerald-500' });
  });

  it('falls back to slate for unknown or missing colours', () => {
    expect(getCategoryTone(undefined).box).toBe('bg-slate-50 border-slate-100');
    expect(getCategoryTone('not-a-colour').icon).toBe('text-slate-500');
  });
});
