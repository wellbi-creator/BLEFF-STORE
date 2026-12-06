import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Gamepad2, Gem, Search, ShieldCheck, Sparkles, X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { initializeTelegram } from './lib/telegram'
import { authenticateTelegram } from './lib/auth'
import { STORE_CATEGORIES } from './data/catalog'
import { supabase } from './lib/supabase'
import type { StoreCategory } from './types/store'

interface DemoProduct {
  id: string
  name: string
  description: string
  image_url: string | null
  price_stars: number
  product_category_name: string | null
  status: string
  is_demo: boolean
}

export default function App() {
  const [selectedCategory, setSelectedCategory] = useState<StoreCategory | null>(null)
  const [search, setSearch] = useState('')
  const [telegramUser, setTelegramUser] = useState<string | null>(null)
  const [authState, setAuthState] = useState<'checking' | 'verified' | 'preview' | 'error'>('checking')
  const [demoProducts, setDemoProducts] = useState<DemoProduct[]>([])
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoError, setDemoError] = useState<string | null>(null)

  useEffect(() => {
    initializeTelegram()
    let cancelled = false
    authenticateTelegram()
      .then(result => {
        if (cancelled) return
        setTelegramUser(result?.user.firstName ?? result?.user.username ?? null)
        setAuthState(result ? 'verified' : 'preview')
      })
      .catch(() => {
        if (!cancelled) setAuthState('error')
      })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!selectedCategory) {
      setDemoProducts([])
      setDemoError(null)
      return
    }
    if (!supabase) {
      setDemoProducts([])
      setDemoError('Каталог пока недоступен.')
      return
    }
    setDemoLoading(true)
    setDemoError(null)
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('get_demo_catalog_products', { p_game_name: selectedCategory.name })
        if (error) throw error
        if (!cancelled) setDemoProducts((data ?? []) as DemoProduct[])
      } catch {
        if (!cancelled) setDemoError('Не удалось загрузить демонстрационные товары. Попробуй обновить страницу.')
      } finally {
        if (!cancelled) setDemoLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [selectedCategory])

  const visibleCategories = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return STORE_CATEGORIES
    return STORE_CATEGORIES.filter(category =>
      [category.name, category.description].some(value => value.toLocaleLowerCase().includes(query)),
    )
  }, [search])

  const openCategory = (category: StoreCategory) => {
    setSelectedCategory(category)
    setSearch('')
  }

  return (
    <main className="store-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setSelectedCategory(null) }} aria-label="BLEFF STORE">
          <span className="brand-mark">B</span>
          <span>BLEFF<span className="brand-light"> STORE</span></span>
        </a>
        <span className="secure-label"><ShieldCheck size={14} /> {authState === 'verified' ? (telegramUser ? `HI, ${telegramUser.toUpperCase()}` : 'TELEGRAM VERIFIED') : authState === 'error' ? 'AUTH RETRY REQUIRED' : authState === 'preview' ? 'PREVIEW MODE' : 'CONNECTING...'}</span>
      </header>

      <AnimatePresence mode="wait">
        {selectedCategory ? (
          <motion.section key={selectedCategory.id} className="category-detail"
            initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}>
            <button className="back-button" onClick={() => setSelectedCategory(null)}><ArrowLeft size={16} /> Все категории</button>
            <div className="detail-emblem">{selectedCategory.imageUrl ? <img src={selectedCategory.imageUrl} alt={`${selectedCategory.name} icon`} /> : selectedCategory.icon}</div>
            <span className="eyebrow">BLEFF STORE / КАТЕГОРИЯ</span>
            <h1>{selectedCategory.name}</h1>
            <p className="detail-description">{selectedCategory.description}</p>
            <div className="availability-panel">
              <span className="availability-dot" />
              <div><b>Каталог товаров</b><small>Здесь отображаются опубликованные товары и отдельные тестовые карточки. К заказу доступны только опубликованные позиции.</small></div>
            </div>
            {demoLoading ? <div className="empty-search">Загружаем товары…</div> : demoError ? <div className="empty-search">{demoError}</div> : (
              <section className="product-grid" aria-label="Демонстрационные товары">
                {demoProducts.map((product, index) => (
                  <article className="product-card" key={product.id}>
                    <div className={`product-cover cover-${index % 8}`}>
                      <div className="cover-topline"><span>BLEFF STORE</span><span className="cover-spark">✦</span></div>
                      <div className="cover-content">
                        <small>{selectedCategory.name}</small>
                        <strong>{product.name.replace(/\s*[·—-]\s*DEMO.*$/i, '').replace(/\s*[·—-]\s*тест.*$/i, '')}</strong>
                      </div>
                      {product.is_demo && <span className="demo-ribbon">ТЕСТ</span>}
                      <div className="cover-orbit" />
                    </div>
                    <div className="product-copy">
                      <small>{product.product_category_name ?? 'Демонстрационный товар'}</small>
                      <b>{product.name}</b>
                      <p>{product.description}</p>
                      <div className="product-price"><span>{product.is_demo ? '1 ⭐' : `${product.price_stars} ⭐`}</span><em>{product.is_demo ? 'НЕ ПРОДАЁТСЯ' : 'ДОСТУПЕН'}</em></div>
                    </div>
                  </article>
                ))}
              </section>
            )}
            {!demoLoading && !demoError && demoProducts.length === 0 && <div className="empty-search">В этой категории пока нет опубликованных товаров.</div>}
            <p className="detail-footnote">Тестовые карточки нельзя заказать. Для публикации товара в Scriptable → Товары установи статус «active» и отметь «Поставщик проверен» только после проверки поставки.</p>
          </motion.section>
        ) : (
          <motion.div key="home" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <section className="hero">
              <div className="hero-orb orb-one" />
              <div className="hero-orb orb-two" />
              <div className="hero-content">
                <span className="eyebrow"><Sparkles size={13} /> DIGITAL GOODS MARKET</span>
                <h1>Твой игровой мир.<br /><span>На полной мощности.</span></h1>
                <p>Игровые пополнения и цифровые товары — в одном месте.</p>
                <button className="primary-button" onClick={() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })}>
                  Открыть каталог <ArrowUpRight size={17} />
                </button>
              </div>
              <div className="hero-art"><div className="hero-ring" /><div className="hero-gem">◆</div><div className="hero-caption">LEVEL UP<br /><b>YOUR GAME</b></div></div>
              <div className="hero-foot"><span><ShieldCheck size={14} /> Безопасное оформление</span><span><Gem size={14} /> Оплата Telegram Stars</span></div>
            </section>

            <section className="section-heading" id="catalog">
              <div><span className="eyebrow">ВЫБИРАЙ СВОЁ</span><h2>Игровые категории</h2></div>
              <span className="count-pill">09 категорий</span>
            </section>

            <label className="catalog-search">
              <Search size={17} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Найти игру или сервис..." />
              {search && <button aria-label="Очистить поиск" onClick={() => setSearch('')}><X size={15} /></button>}
            </label>

            <section className="category-grid">
              {visibleCategories.map((category, index) => (
                <motion.button className="category-card" key={category.id}
                  initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.035, duration: 0.3 }}
                  whileTap={{ scale: 0.975 }} onClick={() => openCategory(category)}>
                  <span className="category-icon">{category.imageUrl ? <img src={category.imageUrl} alt="" loading="lazy" /> : category.icon}</span>
                  <span className="category-copy"><b>{category.name}</b><small>{category.description}</small></span>
                  <ArrowUpRight className="category-arrow" size={16} />
                </motion.button>
              ))}
            </section>
            {visibleCategories.length === 0 && <div className="empty-search">Ничего не найдено. Попробуй другое название.</div>}
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="bottom-note"><Gamepad2 size={16} /> BLEFF STORE <span>•</span> Больше игры. Меньше ожидания.</footer>
    </main>
  )
}
