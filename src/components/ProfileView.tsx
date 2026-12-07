import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronDown, ChevronUp, Package } from 'lucide-react'
import { getTelegramWebApp } from '../lib/telegram'

interface Order {
  order_number: string
  status: string
  total_stars: number
  created_at: string
  product_name: string | null
  game_name: string | null
  product_description?: string | null
  product_category_name?: string | null
  quantity?: number | null
  unit_price_stars?: number | null
  line_total_stars?: number | null
}

const STATUS: Record<string, string> = {
  awaiting_payment: 'Ожидает оплаты',
  paid: 'Оплачен',
  processing: 'В обработке',
  completed: 'Выполнен',
  cancelled: 'Отменён',
  refunded: 'Возврат',
}
const ACTIVE = ['awaiting_payment', 'paid', 'processing']
type Filter = 'all' | 'active' | 'done'

interface Props { name: string | null; username: string | null; telegramId: number | null; verified: boolean }

export function ProfileView({ name, username, telegramId, verified }: Props) {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [filter, setFilter] = useState<Filter>('all')
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null)
  const photo = getTelegramWebApp()?.initDataUnsafe?.user?.photo_url // display-only hint

  useEffect(() => {
    let cancelled = false
    const initData = getTelegramWebApp()?.initData
    const baseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
    const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

    if (!verified || !initData) {
      setOrders(null)
      setLoading(false)
      setError(false)
      return
    }
    if (!baseUrl || !apiKey) {
      setLoading(false)
      setError(true)
      return
    }

    setLoading(true)
    setError(false)
    void fetch(baseUrl.replace(/\/$/, '') + '/functions/v1/my-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: apiKey },
      body: JSON.stringify({ initData }),
    })
      .then(async response => {
        const payload = await response.json().catch(() => null) as { orders?: unknown } | null
        if (!response.ok || !payload || !Array.isArray(payload.orders)) throw new Error('orders_unavailable')
        return payload.orders as Order[]
      })
      .then(data => { if (!cancelled) setOrders(data) })
      .catch(() => { if (!cancelled) setError(true) })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [verified, reloadKey])

  const shown = (orders ?? []).filter(order =>
    filter === 'all' ||
    (filter === 'active' ? ACTIVE.includes(order.status) : order.status === 'completed'),
  )

  return (
    <motion.section className="panel-screen" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="profile-head glass">
        <div className="avatar">{photo ? <img src={photo} alt="" /> : (name ?? 'B').slice(0, 1).toUpperCase()}</div>
        <div>
          <b>{name ?? 'Гость'}</b>
          <small>{username ? '@' + username : 'username не указан'}</small>
          {telegramId && <small>ID {telegramId}</small>}
        </div>
      </div>

      <div className="section-heading"><div><span className="eyebrow">ИСТОРИЯ</span><h2>Мои заказы</h2></div></div>
      <div className="chips">
        {([['all', 'Все'], ['active', 'Активные'], ['done', 'Выполненные']] as const).map(([id, label]) => (
          <button key={id} className={'chip' + (filter === id ? ' is-active' : '')} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>

      {!verified ? <div className="empty-search">Открой магазин через Telegram, чтобы увидеть заказы.</div>
        : loading ? <div className="empty-search">Загружаем заказы…</div>
        : error ? (
          <div className="profile-load-error">
            <span className="empty-search">Не удалось загрузить заказы.</span>
            <button className="ghost-button" onClick={() => setReloadKey(key => key + 1)}>Повторить загрузку</button>
          </div>
        )
        : orders === null ? <div className="empty-search">Здесь пока пусто.</div>
        : shown.length === 0 ? <div className="empty-search">Здесь пока пусто.</div>
        : shown.map(order => {
          const date = new Date(order.created_at)
          const dateLabel = Number.isNaN(date.getTime()) ? 'Дата неизвестна' : date.toLocaleDateString('ru-RU')
          return (
            <div className="order-row-wrap" key={order.order_number}>
              <button
                type="button"
                className="order-row glass order-row-button"
                aria-expanded={expandedOrder === order.order_number}
                onClick={() => setExpandedOrder(current => current === order.order_number ? null : order.order_number)}
              >
                <div className="order-main">
                  <small>{order.game_name ?? '—'} · {dateLabel}</small>
                  <b>{order.product_name ?? 'Товар'}</b>
                  <small>{order.order_number}</small>
                </div>
                <div className="order-side">
                  <b>{Number(order.total_stars) || 0} ⭐</b>
                  <span className={'status status-' + order.status}>{STATUS[order.status] ?? order.status}</span>
                  {expandedOrder === order.order_number ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </div>
              </button>
              {expandedOrder === order.order_number && (
                <div className="order-product-details glass">
                  <div className="order-product-title"><Package size={16} /><b>Информация о товаре</b></div>
                  <div className="order-detail-line"><span>Игра</span><b>{order.game_name ?? '—'}</b></div>
                  <div className="order-detail-line"><span>Категория</span><b>{order.product_category_name ?? '—'}</b></div>
                  <div className="order-detail-line"><span>Название</span><b>{order.product_name ?? '—'}</b></div>
                  <div className="order-detail-description">{order.product_description ?? order.product_name ?? 'Описание товара не указано.'}</div>
                  <div className="order-detail-line"><span>Количество</span><b>{Number(order.quantity) || 1}</b></div>
                  <div className="order-detail-line"><span>Цена за единицу</span><b>{Number(order.unit_price_stars ?? order.total_stars) || 0} ⭐</b></div>
                  <div className="order-detail-line"><span>Сумма заказа</span><b>{Number(order.line_total_stars ?? order.total_stars) || 0} ⭐</b></div>
                </div>
              )}
            </div>
          )
        })}

      <div className="info-card glass"><b>О магазине</b><small>Оплата — Telegram Stars. Заказы выполняются вручную, о готовности бот пришлёт сообщение.</small></div>
    </motion.section>
  )
}
