import type { Request, Response } from 'express';
import type { Hotel, SupplierName } from '../types/hotel';

type Behavior = 'normal' | 'empty' | 'error' | 'delay' | 'timeout';

export function createMockSupplierHandler(supplier: SupplierName) {
  return async (req: Request, res: Response): Promise<void> => {
    const prefix = supplier === 'Supplier A' ? 'SUPPLIER_A' : 'SUPPLIER_B';
    const behavior = (req.query.behavior as Behavior | undefined) ??
      (process.env[`${prefix}_BEHAVIOR`] as Behavior | undefined) ?? 'normal';
    const delayMs = Number(req.query.delayMs ?? process.env[`${prefix}_DELAY_MS`] ?? (behavior === 'timeout' ? 8000 : 250));

    if (behavior === 'empty') {
      res.json({ hotels: [] });
      return;
    }
    if (behavior === 'error') {
      res.status(503).json({ message: `${supplier} is temporarily unavailable` });
      return;
    }
    if (behavior === 'delay' || behavior === 'timeout') {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    const defaultPrice = supplier === 'Supplier A' ? 125 : 118;
    const price = Number(req.query.price ?? process.env[`${prefix}_PRICE`] ?? defaultPrice);
    const hotels: Hotel[] = [
      { hotelId: 'hotel-001', name: 'The Grand Residency', price, supplier },
      { hotelId: 'hotel-002', name: 'City Comfort Inn', price: price + 35, supplier }
    ];
    res.json({ hotels });
  };
}
