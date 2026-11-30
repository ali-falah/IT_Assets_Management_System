import { getStatusBadgeClass, getStatusDotClass, getStatusOrder, getStatusTone } from './status-colors';

describe('status-colors', () => {
  it('maps workflow statuses to the correct tones', () => {
    expect(getStatusTone('Stock')).toBe('stock');
    expect(getStatusTone('In-Use')).toBe('in-use');
    expect(getStatusTone('Out of service')).toBe('service');
    expect(getStatusTone('Damaged')).toBe('damaged');
    expect(getStatusTone('Removed')).toBe('removed');
    expect(getStatusTone('On-Hold')).toBe('default');
  });

  it('orders statuses by workflow rather than alphabetically', () => {
    const statuses = ['Damaged', 'In-Use', 'On-Hold', 'Out of service', 'Removed', 'Stock'];
    const ordered = [...statuses].sort((a, b) => getStatusOrder(a) - getStatusOrder(b));
    expect(ordered).toEqual(['Stock', 'In-Use', 'On-Hold', 'Out of service', 'Damaged', 'Removed']);
  });

  it('keeps badge and dot colors consistent', () => {
    expect(getStatusBadgeClass('Out of service')).toContain('amber');
    expect(getStatusDotClass('Removed')).toContain('slate');
    expect(getStatusDotClass('Stock')).toContain('emerald');
  });
});
