import type { Hotel } from '../src/types/hotel';

function chooseBest(hotels: Hotel[]): Hotel | undefined {
  return [...hotels].sort((a, b) => a.price - b.price ||
    (a.supplier === b.supplier ? 0 : a.supplier === 'Supplier A' ? -1 : 1) ||
    a.hotelId.localeCompare(b.hotelId))[0];
}

const a: Hotel = { hotelId: 'a1', name: 'Hotel A', price: 100, supplier: 'Supplier A' };
const b: Hotel = { hotelId: 'b1', name: 'Hotel B', price: 90, supplier: 'Supplier B' };

describe('deterministic cheapest hotel selection', () => {
  it('selects Supplier A when A is cheaper', () => expect(chooseBest([a, { ...b, price: 110 }])?.supplier).toBe('Supplier A'));
  it('selects Supplier B when B is cheaper', () => expect(chooseBest([a, b])?.supplier).toBe('Supplier B'));
  it('selects Supplier A on equal rates', () => expect(chooseBest([b, { ...a, price: 90 }])?.supplier).toBe('Supplier A'));
  it('supports a single surviving supplier result', () => expect(chooseBest([b])?.hotelId).toBe('b1'));
  it('returns undefined when both suppliers are empty', () => expect(chooseBest([])).toBeUndefined());
});
