import type { Hotel, HotelSearchInput, SupplierName } from '../types/hotel';

const supplierUrls: Record<SupplierName, string> = {
  'Supplier A': process.env.SUPPLIER_A_URL ?? 'http://localhost:4000/supplierA/hotels',
  'Supplier B': process.env.SUPPLIER_B_URL ?? 'http://localhost:4000/supplierB/hotels'
};

async function fetchHotels(supplier: SupplierName, input: HotelSearchInput): Promise<Hotel[]> {
  const url = new URL(supplierUrls[supplier]);
  url.searchParams.set('city', input.city);
  url.searchParams.set('checkIn', input.checkIn);
  url.searchParams.set('checkOut', input.checkOut);

  const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error(`${supplier} returned HTTP ${response.status}`);
  const payload = (await response.json()) as { hotels?: Array<Omit<Hotel, 'supplier'> & { supplier?: SupplierName }> };
  if (!Array.isArray(payload.hotels)) throw new Error(`${supplier} returned an invalid response`);
  return payload.hotels.map((hotel) => ({ ...hotel, supplier }));
}

export async function fetchSupplierA(input: HotelSearchInput): Promise<Hotel[]> {
  return fetchHotels('Supplier A', input);
}

export async function fetchSupplierB(input: HotelSearchInput): Promise<Hotel[]> {
  return fetchHotels('Supplier B', input);
}
