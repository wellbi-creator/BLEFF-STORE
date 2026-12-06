import { useCallback, useEffect, useState } from 'react'

/** Display snapshot only. Price and availability are always re-checked by the server at checkout. */
export interface CartItem { id: string; name: string; game: string; image: string | null; price: number }

const KEY = 'bleff-cart-v1'

function load(): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw)
      ? raw.filter((i): i is CartItem => !!i && typeof i.id === 'string' && typeof i.name === 'string' && typeof i.game === 'string' && Number.isFinite(i.price))
      : []
  } catch { return [] }
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>(load)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(items)) } catch { /* storage unavailable */ } }, [items])
  const add = useCallback((item: CartItem) => setItems(c => (c.some(i => i.id === item.id) ? c : [...c, item])), [])
  const remove = useCallback((id: string) => setItems(c => c.filter(i => i.id !== id)), [])
  const clear = useCallback(() => setItems([]), [])
  return { items, add, remove, clear, replace: setItems, total: items.reduce((s, i) => s + i.price, 0) }
}
