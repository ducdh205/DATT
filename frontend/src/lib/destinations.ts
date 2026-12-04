import { Coffee, Flame, Mountain, PawPrint, Waves, WavesLadder, type LucideIcon } from 'lucide-react'
import type { AmenityCode } from './types'

// Photos: Unsplash licence (free for commercial use). Keep the `photo-<id>` form: backend/scripts/check-image-urls.sh scans it.
const img = (photo: string, w = 800) => `https://images.unsplash.com/${photo}?w=${w}&q=80&auto=format&fit=crop`

/** Ha Long bay: the home page hero. */
export const HERO_IMAGE = img('photo-1528127269322-539801943592', 2000)

/** The 8 provinces of the dataset, north to south. */
export const DESTINATIONS: { province: string; image: string; tagline: string }[] = [
  { province: 'Hà Giang', image: img('photo-1728613902676-1d8b4e10eee5'), tagline: 'Đèo Mã Pì Lèng, cao nguyên đá' },
  { province: 'Sa Pa', image: img('photo-1744623592167-0ee592485124'), tagline: 'Ruộng bậc thang, mây núi' },
  { province: 'Mộc Châu', image: img('photo-1694969775491-a36574e54ffd'), tagline: 'Đồi chè, đồng cỏ xanh' },
  { province: 'Ninh Bình', image: img('photo-1557750255-c76072a7aad1'), tagline: 'Tràng An, non nước hữu tình' },
  { province: 'Hội An', image: img('photo-1660562925534-3f6948ac654f'), tagline: 'Phố cổ đèn lồng bên sông Hoài' },
  { province: 'Đà Lạt', image: img('photo-1745348542881-8542e0511635'), tagline: 'Thành phố sương, đồi thông' },
  { province: 'Vũng Tàu', image: img('photo-1713845693881-b120cf5aacc8'), tagline: 'Biển gần Sài Gòn' },
  { province: 'Phú Quốc', image: img('photo-1767553669090-6c21addbf523'), tagline: 'Đảo ngọc, hoàng hôn trên biển' },
]

/** Home page category chips, each tied to an existing amenity filter. */
export const CATEGORIES: { label: string; amenity: AmenityCode; icon: LucideIcon }[] = [
  { label: 'Biển', amenity: 'sea_view', icon: Waves },
  { label: 'Núi', amenity: 'mountain_view', icon: Mountain },
  { label: 'Hồ bơi', amenity: 'pool', icon: WavesLadder },
  { label: 'Ăn sáng', amenity: 'breakfast', icon: Coffee },
  { label: 'Nướng BBQ', amenity: 'bbq', icon: Flame },
  { label: 'Thú cưng', amenity: 'pet_friendly', icon: PawPrint },
]
