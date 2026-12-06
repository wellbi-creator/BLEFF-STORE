export type CategoryStatus = 'active' | 'paused' | 'pending-review'

export interface StoreCategory {
  id: string
  name: string
  description: string
  icon: string
  imageUrl?: string
  status: CategoryStatus
}

export interface CatalogProduct {
  id: string
  categoryId: string
  name: string
  description: string
  imageUrl: string | null
  priceStars: number
  isAvailable: boolean
  fields: ProductField[]
}

export interface ProductField {
  key: string
  label: string
  placeholder?: string
  required: boolean
  validation?: 'text' | 'numeric' | 'player-id'
}

export type OrderStatus =
  | 'awaiting_payment'
  | 'paid'
  | 'processing'
  | 'completed'
  | 'cancelled'
  | 'refunded'

export interface StoreOrder {
  id: string
  publicNumber: string
  status: OrderStatus
  totalStars: number
  createdAt: string
}
