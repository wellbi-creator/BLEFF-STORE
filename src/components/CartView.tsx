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
  // Refresh known prices when the cart is opened. Never silently delete a saved item:
  // a missing row can also mean the catalog RPC is temporarily out of sync.
  useEffect(() => {
    if (!supabase || items.length === 0) return
    let cancelled = false
    const games = [...new Set(items.map(item => item.game))]

    void Promise.all(games.map(game => supabase!.rpc('get_store_products', { p_game_name: game })))
      .then(results => {
        if (cancelled || results.some(result => result.error)) return

        const livePrices = new Map<string, number>()
        for (const result of results) {
          for (const product of (result.data ?? []) as { id: string; price_stars: number }[]) {
            if (typeof product.id === 'string' && Number.isFinite(product.price_stars)) {
              livePrices.set(product.id, product.price_stars)
            }
          }
        }

        const refreshed = items.map(item => {
          const currentPrice = livePrices.get(item.id)
          return currentPrice === undefined ? item : { ...item, price: currentPrice }
        })
        if (refreshed.some((item, index) => item.price !== items[index]?.price)) onReplace(refreshed)
      })
      .catch(() => {
        // Keep the locally saved cart intact; checkout will validate against the server.
      })

    return () => { cancelled = true }
    // Refresh once per CartView mount (the view remounts when the tab is opened).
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
      <div className="section-heading">
        <div><span className="eyebrow">BLEFF STORE</span><h2>Корзина</h2></div>
        <button className="ghost-button" onClick={onClear}><Trash2 size={14} /> Очистить</button>
      </div>

      <div className="cart-list">
        {items.map(item => (
          <div className="cart-row glass" key={item.id}>
            <div className="cart-thumb">
              {item.image ? <img src={item.image} alt="" onError={event => { event.currentTarget.style.display = 'none' }} /> : '◆'}
            </div>
            <div className="cart-info">
              <small>{item.game}</small>
              <b>{item.name}</b>
              <span>{item.price} ⭐</span>
            </div>
            <div className="cart-actions">
              <button className="primary-button small" onClick={() => onPay(item)}>Оплатить</button>
              <button className="icon-button" aria-label={`Удалить ${item.name} из корзины`} onClick={() => onRemove(item.id)}><X size={15} /></button>
            </div>
          </div>
        ))}
      </div>

      <div className="cart-total glass"><span>Итого</span><b>{total} ⭐</b></div>
      <p className="cart-note">Каждый товар оплачивается отдельным счётом Telegram Stars. Перед созданием счёта сервер повторно проверяет товар и актуальную цену.</p>
    </motion.section>
  )
}
