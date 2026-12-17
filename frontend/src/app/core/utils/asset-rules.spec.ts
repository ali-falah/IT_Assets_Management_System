import { isDirectLaptopTransfer, isLaptopAssignmentFromStock } from './asset-rules';

describe('asset assignment UI rules', () => {
  const assignedLaptop = { assignedUserId: 'user-1', category: { name: 'Laptops' } };
  const stockLaptop = { assignedUserId: null, category: { name: 'Laptop' } };

  it('blocks direct laptop transfers before the API call', () => {
    expect(isDirectLaptopTransfer(assignedLaptop, 'user-2')).toBeTrue();
    expect(isDirectLaptopTransfer(assignedLaptop, 'user-1')).toBeFalse();
    expect(isDirectLaptopTransfer(assignedLaptop, null)).toBeFalse();
  });

  it('allows the stock-laptop duplicate warning flow', () => {
    expect(isLaptopAssignmentFromStock(stockLaptop, 'user-1')).toBeTrue();
    expect(isLaptopAssignmentFromStock(assignedLaptop, 'user-2')).toBeFalse();
    expect(isLaptopAssignmentFromStock({ assignedUserId: null, category: { name: 'Monitor' } }, 'user-1')).toBeFalse();
  });
});
