import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, LoaderCircle, Printer, RefreshCw, X } from 'lucide-react'
import { getTelegramWebApp } from '../lib/telegram'

interface Receipt {
  order_number: string
  game_name: string
  product_name: string
  total_stars: number
  payment_method: string
  transaction_id: string
  paid_at: string
  status: string
}
interface Props { orderNumber: string | null; onClose: () => void }

export function ReceiptModal({ orderNumber, onClose }: Props) {
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!orderNumber) { setReceipt(null); setError(false); setAttempt(0); return }
    let cancelled = false
    const initData = getTelegramWebApp()?.initData
    const base = import.meta.env.VITE_SUPABASE_URL as string | undefined
    const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
    if (!initData || !base || !apiKey) { setError(true); return }

    setLoading(true)
    setError(false)
    setReceipt(null)
    void (async () => {
      try {
        for (let i = 0; i < 20; i++) {
          const response = await fetch(base.replace(/\/$/, '') + '/functions/v1/my-receipt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: apiKey },
            body: JSON.stringify({ initData, orderNumber }),
          })
          const payload = await response.json().catch(() => null) as { receipt?: Receipt; pending?: boolean } | null
          if (!response.ok && response.status !== 202) throw new Error('receipt_unavailable')
          if (payload?.receipt) {
            if (!cancelled) setReceipt(payload.receipt)
            return
          }
          if (i < 19) await new Promise(resolve => window.setTimeout(resolve, 2000))
        }
        if (!cancelled) setError(true)
      } catch {
        if (!cancelled) setError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [orderNumber, attempt])

  const paidDate = receipt?.paid_at ? new Date(receipt.paid_at) : null
  const dateLabel = paidDate && !Number.isNaN(paidDate.getTime())
    ? paidDate.toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' })
    : '—'

  return (
    <AnimatePresence>
      {orderNumber && (
        <motion.div className="receipt-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.section className="receipt-sheet" role="dialog" aria-modal="true" aria-label="Электронный чек" initial={{ y: 28, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} onClick={event => event.stopPropagation()}>
            <div className="receipt-handle" />
            <button className="receipt-close" onClick={onClose} aria-label="Закрыть"><X size={19} /></button>
            <div className="receipt-brand">BLEFF <span>STORE</span></div>
            {loading && !receipt ? (
              <div className="receipt-state"><LoaderCircle className="receipt-spinner" size={32} /><h2>Готовим твой чек</h2><p>Платёж подтверждён. Получаем подтверждение от Telegram…</p></div>
            ) : error && !receipt ? (
              <div className="receipt-state"><h2>Чек пока не загрузился</h2><p>Заказ {orderNumber} сохранён. Попробуй получить чек ещё раз.</p><button className="receipt-action" onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} /> Повторить</button></div>
            ) : receipt ? (
              <>
                <div className="receipt-paid"><CheckCircle2 size={18} /> ОПЛАЧЕНО</div>
                <h2 className="receipt-title">Спасибо за покупку! 💙</h2>
                <p className="receipt-subtitle">Электронный чек об оплате</p>
                <div className="receipt-order-number">{receipt.order_number}</div>
                <div className="receipt-details">
                  <div><span>Игра</span><b>{receipt.game_name || '—'}</b></div>
                  <div><span>Товар</span><b>{receipt.product_name || '—'}</b></div>
                  <div><span>Способ оплаты</span><b>{receipt.payment_method}</b></div>
                  <div><span>ID транзакции</span><b className="receipt-transaction">{receipt.transaction_id || '—'}</b></div>
                  <div><span>Дата оплаты</span><b>{dateLabel}</b></div>
                </div>
                <div className="receipt-total"><span>Итого</span><b>{receipt.total_stars} ⭐</b></div>
                <div className="receipt-actions"><button className="receipt-action" onClick={() => window.print()}><Printer size={16} /> Сохранить чек</button><button className="receipt-secondary" onClick={onClose}>Готово</button></div>
                <p className="receipt-disclaimer">Это электронное подтверждение оплаты BLEFF STORE, а не фискальный кассовый чек.</p>
              </>
            ) : null}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
