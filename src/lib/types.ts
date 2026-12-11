export interface HotelSummary {
  id: number;
  slug: string;
  name: string;
  city: string;
  district: string;
  address: string;
  description: string;
  starRating: number;
  coverImageUrl: string;
  startingPrice: number | null;
  averageRating?: number;
  reviewCount?: number;
}

export interface RoomType {
  id: number;
  name: string;
  description: string;
  capacity: number;
  sizeSqm: number;
  pricePerNight: number;
  availableRooms: number;
  imageUrl: string;
  amenities: string;
}

export interface HotelDetail extends HotelSummary {
  roomTypes: RoomType[];
  averageRating?: number;
  reviewCount?: number;
  reviews?: HotelReview[];
}

export interface HotelReview {
  id: number;
  guestName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Booking {
  id: number;
  bookingCode: string;
  hotelId: number;
  roomTypeId: number;
  hotelName: string;
  city: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalPrice: number;
  pricePerNight?: number;
  discountAmount?: number;
  promoCode?: string | null;
  status: string;
  createdAt?: string;
  guestName?: string;
  guestEmail?: string;
  paymentProof?: string | null;
  paymentExpiredAt?: string | null;
  paymentExpired?: boolean | number;
  guestPhone?: string | null;
  guestIdNumber?: string | null;
  roomNumber?: string | null;
  paymentMethod?: string | null;
  midtransTransactionStatus?: string | null;
  handledByName?: string | null;
  reviewId?: number | null;
  reviewRating?: number | null;
}

export type AppRole = "admin" | "manager" | "staff" | "guest";

export interface AppUser {
  id: string;
  name?: string;
  email: string;
  role: AppRole;
}
