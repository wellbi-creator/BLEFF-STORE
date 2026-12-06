import { useEffect } from 'react'
import { ArrowUpRight, Gamepad2, Gem, ShieldCheck, Sparkles } from 'lucide-react'
import { motion } from 'framer-motion'
import { initializeTelegram } from './lib/telegram'

const categories = [
  { name: 'Brawl Stars', detail: 'Gems и предложения', icon: '💎' },
  { name: 'PUBG Mobile', detail: 'UC и наборы', icon: '🎯' },
  { name: 'Free Fire', detail: 'Diamonds и membership', icon: '🔥' },
  { name: 'Roblox', detail: 'Robux и подарки', icon: '🧊' },
  { name: 'Standoff 2', detail: 'Gold', icon: '⚡' },
  { name: 'Mobile Legends', detail: 'Diamonds и пропуски', icon: '🛡️' },
  { name: 'Clash of Clans', detail: 'Gems и Gold Pass', icon: '🏰' },
  { name: 'Genshin Impact', detail: 'Genesis Crystals', icon: '✨' },
  { name: 'Telegram Premium', detail: 'Официальная подписка', icon: '⭐' },
]

export default function App() {
  useEffect(() => { initializeTelegram() }, [])

  return (
    <main className="store-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="BLEFF STORE">
          <span className="brand-mark">B</span>
          <span>BLEFF<span className="brand-light"> STORE</span></span>
        </a>
        <button className="icon-button" aria-label="Профиль"><span>•••</span></button>
      </header>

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
        <div><span className="eyebrow">ВЫБИРАЙ СВОЁ</span><h2>Популярные категории</h2></div>
        <span className="count-pill">09 категорий</span>
      </section>

      <section className="category-grid">
        {categories.map((category, index) => (
          <motion.button
            className="category-card"
            key={category.name}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.045, duration: 0.35 }}
            whileTap={{ scale: 0.975 }}
          >
            <span className="category-icon">{category.icon}</span>
            <span className="category-copy"><b>{category.name}</b><small>{category.detail}</small></span>
            <ArrowUpRight className="category-arrow" size={16} />
          </motion.button>
        ))}
      </section>

      <footer className="bottom-note"><Gamepad2 size={16} /> BLEFF STORE <span>•</span> Больше игры. Меньше ожидания.</footer>
    </main>
  )
}