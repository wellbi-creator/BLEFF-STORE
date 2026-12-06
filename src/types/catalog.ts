export type CategorySlug =
  | 'brawl-stars'
  | 'pubg-mobile'
  | 'free-fire'
  | 'roblox'
  | 'standoff-2'
  | 'mobile-legends'
  | 'clash-of-clans'
  | 'genshin-impact'
  | 'telegram-premium'

export interface Category {
  id: string
  slug: CategorySlug
  name: string
  description: string
  imageUrl: string | null
  isActive: boolean
  sortOrder: number
}

export interface Product {
  id: string
  categoryId: string
  slug: string
  name: string
  description: string
  imageUrl: string | null
  isActive: boolean
  sortOrder: number
}

export interface ProductVariant {
  id: string
  productId: string
  name: string
  priceStars: number
  isAvailable: boolean
}

export interface OrderSummary {
  id: string
  publicNumber: string
  status: 'pending_payment' | 'paid' | 'processing' | 'completed' | 'cancelled' | 'refunded'
  totalStars: number
  createdAt: string
}
