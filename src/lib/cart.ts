import { useCallback, useEffect, useState } from 'react'

/** A local display snapshot only. The server remains authoritative for price and availability. */
export interface CartItem { id: string; name: string; game: string; image: string | null; price: number }

const KEY = 'bleff-cart-v1'

function normalizeItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const result: CartItem[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Partial<CartItem>
    if (
      typeof item.id !== 'string' || !item.id ||
      typeof item.name !== 'string' || typeof item.game !== 'string' ||
      typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price < 0 ||
      (item.image !== null && typeof item.image !== 'string') ||
      seen.has(item.id)
    ) continue
    seen.add(item.id)
    result.push({
      id: item.id,
      name: item.name,
      game: item.game,
      image: item.image ?? null,
      price: item.price,
    })
  }
  return result.slice(0, 100)
}

function load(): CartItem[] {
  try {
    return normalizeItems(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return []
  }
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>(load)

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(items)) } catch { /* storage unavailable */ }
  }, [items])

  // Adding an item already in the cart refreshes its visible snapshot instead of duplicating it.
  const add = useCallback((item: CartItem) => {
    setItems(current => {
      const exists = current.some(existing => existing.id === item.id)
      return normalizeItems(exists
        ? current.map(existing => existing.id === item.id ? item : existing)
        : [...current, item])
    })
  }, [])

  const remove = useCallback((id: string) => setItems(current => current.filter(item => item.id !== id)), [])
  const clear = useCallback(() => setItems([]), [])
  const replace = useCallback((next: CartItem[]) => setItems(normalizeItems(next)), [])

  return {
    items,
    add,
    remove,
    clear,
    replace,
    total: items.reduce((sum, item) => sum + item.price, 0),
  }
}
