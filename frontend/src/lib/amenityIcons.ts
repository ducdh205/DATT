import { AirVent, CircleParking, Coffee, CookingPot, Fence, Flame, Mountain, PawPrint, WashingMachine, Waves, WavesLadder, Wifi, type LucideIcon } from 'lucide-react'
import type { AmenityCode } from './types'

export const AMENITY_ICONS: Record<AmenityCode, LucideIcon> = {
  wifi: Wifi,
  parking: CircleParking,
  pool: WavesLadder,
  kitchen: CookingPot,
  bbq: Flame,
  mountain_view: Mountain,
  sea_view: Waves,
  pet_friendly: PawPrint,
  air_conditioning: AirVent,
  breakfast: Coffee,
  washing_machine: WashingMachine,
  balcony: Fence,
}
