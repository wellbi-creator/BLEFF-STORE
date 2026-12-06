import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { getTelegramWebApp } from '../lib/telegram'

interface Order { order_number: string; status: string; total_stars: number; created_at: string; product_name: string | null; game_name: string | null }
const STATUS: Record<string, string> = {
  awaiting_payment: 'Ожидает оплаты', paid: 'Оплачен', processing: 'В обработке',
  completed: 'Выполнен', cancelled: 'Отменён', refunded: 'Возврат',
}
const ACTIVE = ['awaiting_payment', 'paid', 'processing']
type Filter = 'all' | 'active' | 'done'

interface Props { name: string | null; username: string | null; telegramId: number | null; verified: boolean }

export function ProfileView({ name, username, telegramId, verified }: Props) {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [error, setError] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const photo = getTelegramWebApp()?.initDataUnsafe?.user?.photo_url // display-only hint

  useEffect(() => {
    const initData = getTelegramWebApp()?.initData
    if (!verified || !initData) return
    let off = false
    void fetch((import.meta.env.VITE_SUPABASE_URL as string) + '/functions/v1/my-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string },
      body: JSON.stringify({ initData }),
    }).then(r => (r.ok ? r.json() : Promise.reject(new Error('orders'))))
      .then(d => { if (!off) setOrders((d.orders ?? []) as Order[]) })
      .catch(() => { if (!off) setError(true) })
    return () => { off = true }
  }, [verified])

  const shown = (orders ?? []).filter(o => filter === 'all' || (filter === 'active' ? ACTIVE.includes(o.status) : o.status === 'completed'))
  return (
    <motion.section className="panel-screen" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="profile-head glass">
        <div className="avatar">{photo ? <img src={photo} alt="" /> : (name ?? 'B').slice(0, 1).toUpperCase()}</div>
        <div><b>{name ?? 'Гость'}</b><small>{username ? '@' + username : 'username не указан'}</small>{telegramId && <small>ID {telegramId}</small>}</div>
      </div>
      <div className="section-heading"><div><span className="eyebrow">ИСТОРИЯ</span><h2>Мои заказы</h2></div></div>
      <div className="chips">
        {([['all', 'Все'], ['active', 'Активные'], ['done', 'Выполненные']] as const).map(([id, label]) => (
          <button key={id} className={'chip' + (filter === id ? ' is-active' : '')} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      {!verified ? <div className="empty-search">Открой магазин через Telegram, чтобы увидеть заказы.</div>
        : error ? <div className="empty-search">Не удалось загрузить заказы. Попробуй позже.</div>
        : orders === null ? <div className="empty-search">Загружаем заказы…</div>
        : shown.length === 0 ? <div className="empty-search">Здесь пока пусто.</div>
        : shown.map(o => (
          <div className="order-row glass" key={o.order_number}>
            <div><small>{o.game_name ?? '—'} · {new Date(o.created_at).toLocaleDateString('ru-RU')}</small><b>{o.product_name ?? 'Товар'}</b><small>{o.order_number}</small></div>
            <div className="order-side"><b>{o.total_stars} ⭐</b><span className={'status status-' + o.status}>{STATUS[o.status] ?? o.status}</span></div>
          </div>
        ))}
      <div className="info-card glass"><b>О магазине</b><small>Оплата — Telegram Stars. Заказы выполняются вручную, о готовности бот пришлёт сообщение.</small></div>
    </motion.section>
  )
}
