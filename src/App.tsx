import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Gamepad2, Gem, Search, ShieldCheck, Sparkles, X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { initializeTelegram } from './lib/telegram'
import { authenticateTelegram } from './lib/auth'
import { STORE_CATEGORIES } from './data/catalog'
import type { StoreCategory } from './types/store'

export default function App() {
  const [selectedCategory, setSelectedCategory] = useState<StoreCategory | null>(null)
  const [search, setSearch] = useState('')
  const [telegramUser, setTelegramUser] = useState<string | null>(null)
  const [authState, setAuthState] = useState<'checking' | 'verified' | 'preview' | 'error'>('checking')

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
              <div><b>Подготовка каталога</b><small>Товары появятся после проверки поставки и условий региона.</small></div>
            </div>
            <p className="detail-footnote">Покупка пока недоступна. Мы не показываем неподтверждённые товары и цены.</p>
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
