/** Danh sách tiện ích cố định, được seed vào MySQL. Frontend và trợ lý AI dùng `code`. */
export const AMENITIES = [
  { code: 'wifi', name: 'Wi-Fi' },
  { code: 'parking', name: 'Chỗ đậu xe' },
  { code: 'pool', name: 'Hồ bơi' },
  { code: 'kitchen', name: 'Bếp' },
  { code: 'bbq', name: 'Khu BBQ' },
  { code: 'mountain_view', name: 'View núi' },
  { code: 'sea_view', name: 'View biển' },
  { code: 'pet_friendly', name: 'Cho phép thú cưng' },
  { code: 'air_conditioning', name: 'Điều hòa' },
  { code: 'breakfast', name: 'Bữa sáng' },
  { code: 'washing_machine', name: 'Máy giặt' },
  { code: 'balcony', name: 'Ban công' },
] as const;

export const AMENITY_CODES: string[] = AMENITIES.map((amenity) => amenity.code);
