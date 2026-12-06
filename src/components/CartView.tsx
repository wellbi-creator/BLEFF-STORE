import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { ShoppingBag, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { CartItem } from '../lib/cart'

interface Props {
  items: CartItem[]
  total: number
  onRemove: (id: string) => void
  onClear: () => void
  onReplace: (items: CartItem[]) => void
  onPay: (item: CartItem) => void
  onCatalog: () => void
}

export function CartView({ items, total, onRemove, onClear, onReplace, onPay, onCatalog }: Props) {
  // On open, refresh prices from the server and drop items that can no longer be bought.
  useEffect(() => {
    if (!supabase || items.length === 0) return
    let off = false
    const games = [...new Set(items.map(i => i.game))]
    void Promise.all(games.map(g => supabase!.rpc('get_store_products', { p_game_name: g }))).then(results => {
      if (off || results.some(r => r.error)) return
      const live = new Map<string, number>()
      for (const r of results) for (const p of (r.data ?? []) as { id: string; price_stars: number }[]) live.set(p.id, p.price_stars)
      onReplace(items.filter(i => live.has(i.id)).map(i => ({ ...i, price: live.get(i.id)! })))
    })
    return () => { off = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (items.length === 0) {
    return (
      <motion.section className="panel-screen empty-state" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="empty-art"><ShoppingBag size={38} /></div>
        <h2>Корзина пуста</h2>
        <p>Добавь товары из каталога — они сохранятся, даже если закрыть приложение.</p>
        <button className="primary-button" onClick={onCatalog}>Перейти в каталог</button>
      </motion.section>
    )
  }
  return (
    <motion.section className="panel-screen" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="section-heading"><div><span className="eyebrow">BLEFF STORE</span><h2>Корзина</h2></div>
        <button className="ghost-button" onClick={onClear}><Trash2 size={14} /> Очистить</button></div>
      <div className="cart-list">
        {items.map(item => (
          <div className="cart-row glass" key={item.id}>
            <div className="cart-thumb">{item.image ? <img src={item.image} alt="" onError={e => { e.currentTarget.style.display = 'none' }} /> : '◆'}</div>
            <div className="cart-info"><small>{item.game}</small><b>{item.name}</b><span>{item.price} ⭐</span></div>
            <div className="cart-actions">
              <button className="primary-button small" onClick={() => onPay(item)}>Оплатить</button>
              <button className="icon-button" aria-label="Удалить" onClick={() => onRemove(item.id)}><X size={15} /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="cart-total glass"><span>Итого</span><b>{total} ⭐</b></div>
      <p className="cart-note">Каждый товар оплачивается отдельным счётом Telegram Stars: у разных игр разные данные аккаунта. Итоговую цену подтверждает сервер.</p>
    </motion.section>
  )
}
