export type SupplierName = 'Supplier A' | 'Supplier B';

export interface Hotel {
  hotelId: string;
  name: string;
  price: number;
  supplier: SupplierName;
}

export interface HotelSearchInput {
  city: string;
  checkIn: string;
  checkOut: string;
}

export interface HotelSearchResult {
  bestHotel: Hotel;
  alternatives: Hotel[];
}

export interface SupplierResponse {
  hotels: Hotel[];
}
