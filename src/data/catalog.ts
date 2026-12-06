import type { StoreCategory } from '../types/store'

/** Display metadata only. Product availability and prices come from the trusted backend. */
export const STORE_CATEGORIES: StoreCategory[] = [
  { id: 'brawl-stars', name: 'Brawl Stars', description: 'Gems и предложения', icon: '💎', status: 'pending-review' },
  { id: 'pubg-mobile', name: 'PUBG Mobile', description: 'UC и наборы', icon: '🎯', status: 'pending-review' },
  { id: 'free-fire', name: 'Free Fire', description: 'Diamonds и membership', icon: '🔥', status: 'pending-review' },
  { id: 'roblox', name: 'Roblox', description: 'Robux и подарочные продукты', icon: '🧊', status: 'pending-review' },
  { id: 'standoff-2', name: 'Standoff 2', description: 'Gold', icon: '⚡', status: 'pending-review' },
  { id: 'mobile-legends', name: 'Mobile Legends', description: 'Diamonds и пропуски', icon: '🛡️', status: 'pending-review' },
  { id: 'clash-of-clans', name: 'Clash of Clans', description: 'Gems и Gold Pass', icon: '🏰', status: 'pending-review' },
  { id: 'genshin-impact', name: 'Genshin Impact', description: 'Genesis Crystals', icon: '✨', status: 'pending-review' },
  { id: 'telegram-premium', name: 'Telegram Premium', description: 'Официальная подписка', icon: '⭐', status: 'pending-review' },
]
