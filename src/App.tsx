import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Gamepad2, Gem, Check, Plus, Search, ShieldCheck, Sparkles, X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { getTelegramWebApp, initializeTelegram } from './lib/telegram'
import { authenticateTelegram } from './lib/auth'
import { STORE_CATEGORIES } from './data/catalog'
import { supabase } from './lib/supabase'
import type { StoreCategory } from './types/store'
import { useCart } from './lib/cart'
import { BottomNav, type Tab } from './components/BottomNav'
import { CartView } from './components/CartView'
import { ProfileView } from './components/ProfileView'
import { ReceiptModal } from './components/ReceiptModal'

interface DemoProduct {
  id: string
  name: string
  description: string
  image_url: string | null
  price_stars: number
  product_category_name: string | null
  status: string
  is_demo: boolean
  game_name?: string
}

export default function App() {
  const [selectedCategory, setSelectedCategory] = useState<StoreCategory | null>(null)
  const [search, setSearch] = useState('')
  const [telegramUser, setTelegramUser] = useState<string | null>(null)
  const [telegramUsername, setTelegramUsername] = useState<string | null>(null)
  const [authState, setAuthState] = useState<'checking' | 'verified' | 'preview' | 'error'>('checking')
  const [demoProducts, setDemoProducts] = useState<DemoProduct[]>([])
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoError, setDemoError] = useState<string | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<DemoProduct | null>(null)
  const [customerFields, setCustomerFields] = useState<Record<string, string>>({})
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(null)
  const [receiptOrderNumber, setReceiptOrderNumber] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [telegramId, setTelegramId] = useState<number | null>(null)
  const cart = useCart()

  useEffect(() => {
    initializeTelegram()
    let cancelled = false
    authenticateTelegram()
      .then(result => {
        if (cancelled) return
        setTelegramUser(result?.user.firstName ?? result?.user.username ?? null)
        setTelegramUsername(result?.user.username ?? null)
        setTelegramId(result?.user.id ?? null)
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
        const live = await supabase.rpc('get_store_products', { p_game_name: selectedCategory.name })
        const liveItems = (live.error ? [] : live.data ?? []) as DemoProduct[]
        if (!cancelled) setDemoProducts([...liveItems.map(p => ({ ...p, is_demo: false, status: 'active' })), ...((data ?? []) as DemoProduct[])])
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


  const gameFields = (gameName: string) => {
    const name = gameName.toLowerCase()
    if (name === 'brawl stars' || name === 'clash of clans') return [{ key: 'supercell_id_email', label: 'Email Supercell ID', placeholder: 'name@example.com', hint: 'Укажи email, привязанный к Supercell ID. Пароль и коды подтверждения не запрашиваются.' }]
    if (name === 'pubg mobile') return [{ key: 'player_id', label: 'Игровой ID PUBG Mobile', placeholder: 'Например, 5123456789', hint: 'Введи числовой ID своего игрового аккаунта.' }]
    if (name === 'free fire') return [{ key: 'player_uid', label: 'UID Free Fire', placeholder: 'Введи свой UID', hint: 'UID можно посмотреть в профиле игры.' }]
    if (name === 'standoff 2') return [{ key: 'player_id', label: 'ID игрока Standoff 2', placeholder: 'Введи ID профиля', hint: 'Укажи ID игрового профиля, чтобы мы могли выполнить заказ.' }]
    if (name === 'genshin impact') return [
      { key: 'player_uid', label: 'Игровой ID (UID)', placeholder: 'Например, 800123456', hint: 'Введи UID своего аккаунта Genshin Impact.' },
      { key: 'server', label: 'Сервер', placeholder: 'Выбери сервер', hint: 'Сервер обычно указан рядом с игровым UID.', options: ['TW, HK, MO', 'America', 'Asia', 'Europe'] },
    ]
    if (name === 'telegram premium') return [{ key: 'telegram_username', label: 'Telegram username', placeholder: '@username', hint: 'Укажи username аккаунта, на который нужно оформить Premium. Можно вставить свой автоматически.' }]
    if (name === 'mobile legends') return [
      { key: 'user_id', label: 'User ID игрока', placeholder: 'Например, 123456789', hint: 'Найди User ID в игровом профиле.' },
      { key: 'zone_id', label: 'Zone ID (Server ID)', placeholder: 'Например, 1234', hint: 'Укажи Zone ID рядом с User ID.' },
    ]
    return []
  }

  const submitCheckout = async () => {
    if (!selectedProduct) return
    const game = selectedCategory?.name ?? ''
    const fields = gameFields(game)
    const webApp = getTelegramWebApp()
    if (!webApp?.initData) { setCheckoutError('Открой магазин через Telegram, чтобы оформить и оплатить заказ.'); return }
    const submittedFields: Record<string, string> = {}
    for (const field of fields) {
      const value = (customerFields[field.key] ?? '').trim()
      if (!value) { setCheckoutError('Заполни поле «' + field.label + '».'); return }
      submittedFields[field.key] = value
    }
    const onlyDigits = (value: string, min: number, max: number) => new RegExp('^\\d{' + min + ',' + max + '}$').test(value)
    if ((game.toLowerCase() === 'pubg mobile' || game.toLowerCase() === 'free fire') && !onlyDigits(Object.values(submittedFields)[0] ?? '', 5, 20)) {
      setCheckoutError('ID должен содержать от 5 до 20 цифр.'); return
    }
    if (game.toLowerCase() === 'telegram premium') {
      const username = (submittedFields.telegram_username ?? '').replace(/^@/, '')
      if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(username)) { setCheckoutError('Проверь Telegram username: от 5 до 32 символов, латинские буквы, цифры и _.'); return }
      submittedFields.telegram_username = username
    }
    if (game.toLowerCase() === 'genshin impact' && !onlyDigits(submittedFields.player_uid ?? '', 9, 9)) {
      setCheckoutError('UID Genshin Impact должен содержать 9 цифр.'); return
    }
    if (game.toLowerCase() === 'genshin impact' && !['TW, HK, MO', 'America', 'Asia', 'Europe'].includes(submittedFields.server ?? '')) {
      setCheckoutError('Выбери сервер Genshin Impact.'); return
    }
    if (game.toLowerCase() === 'mobile legends') {
      if (!onlyDigits(submittedFields.user_id ?? '', 5, 15)) { setCheckoutError('User ID должен содержать от 5 до 15 цифр.'); return }
      if (!onlyDigits(submittedFields.zone_id ?? '', 1, 6)) { setCheckoutError('Zone ID должен содержать от 1 до 6 цифр.'); return }
    }
    if ((game.toLowerCase() === 'brawl stars' || game.toLowerCase() === 'clash of clans') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedFields.supercell_id_email ?? '')) {
      setCheckoutError('Укажи корректный email Supercell ID.'); return
    }
    setCheckoutBusy(true); setCheckoutError(null); setCheckoutMessage(null)
    try {
      const response = await fetch((import.meta.env.VITE_SUPABASE_URL as string) + '/functions/v1/store-checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string },
        body: JSON.stringify({ initData: webApp.initData, productId: selectedProduct.id, customerFields: submittedFields }),
      })
      const result = await response.json()
      if (!response.ok || !result.invoiceUrl) {
        const messages: Record<string, string> = {
          product_not_available: 'Этот товар сейчас недоступен.',
          customer_field_required: 'Заполни данные игрового аккаунта.',
          customer_id_invalid: 'Проверь игровой ID.',
          supercell_id_invalid: 'Проверь email Supercell ID.',
          telegram_username_invalid: 'Проверь Telegram username.',
          telegram_auth_invalid_or_expired: 'Сессия Telegram устарела. Закрой и снова открой магазин.',
        }
        throw new Error(messages[result.error] ?? 'Не удалось создать счёт. Попробуй ещё раз.')
      }
      setCheckoutMessage('Заказ ' + result.orderNumber + ' создан. Открой оплату Telegram Stars.')
      if (webApp.openInvoice) {
        webApp.openInvoice(result.invoiceUrl, (status) => {
          if (status === 'paid') {
            cart.remove(selectedProduct.id)
            setCheckoutMessage('Оплата заказа ' + result.orderNumber + ' подтверждена. Открываем электронный чек…')
            setSelectedProduct(null)
            setReceiptOrderNumber(result.orderNumber)
          }
          else if (status === 'cancelled') setCheckoutMessage('Оплата отменена. Заказ останется неоплаченным.')
          else if (status === 'failed') setCheckoutError('Telegram не смог обработать оплату. Попробуй ещё раз.')
        })
      } else if (webApp.openLink) {
        webApp.openLink(result.invoiceUrl)
      } else {
        window.location.assign(result.invoiceUrl)
      }
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'Ошибка оформления заказа.')
    } finally { setCheckoutBusy(false) }
  }

  const payFromCart = (item: { id: string; name: string; game: string; image: string | null; price: number }) => {
    const category = STORE_CATEGORIES.find(c => c.name === item.game)
    if (!category) return
    setSelectedCategory(category)
    setSelectedProduct({ id: item.id, name: item.name, description: '', image_url: item.image, price_stars: item.price, product_category_name: null, status: 'active', is_demo: false })
    setCustomerFields({}); setCheckoutError(null); setCheckoutMessage(null); setTab('home')
  }

  const openCategory = (category: StoreCategory) => {
    setSelectedCategory(category)
    setSearch('')
  }

  return (
    <main className="store-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setSelectedCategory(null); setTab('home') }} aria-label="BLEFF STORE">
          <span className="brand-mark">B</span>
          <span>BLEFF<span className="brand-light"> STORE</span></span>
        </a>
        <span className="secure-label"><ShieldCheck size={14} /> {authState === 'verified' ? (telegramUser ? `HI, ${telegramUser.toUpperCase()}` : 'TELEGRAM VERIFIED') : authState === 'error' ? 'AUTH RETRY REQUIRED' : authState === 'preview' ? 'PREVIEW MODE' : 'CONNECTING...'}</span>
      </header>

      <AnimatePresence mode="wait">
        {tab === 'cart' ? (
          <CartView key="cart" items={cart.items} total={cart.total} onRemove={cart.remove} onClear={cart.clear} onReplace={cart.replace} onPay={payFromCart} onCatalog={() => setTab('catalog')} />
        ) : tab === 'profile' ? (
          <ProfileView key="profile" name={telegramUser} username={telegramUsername} telegramId={telegramId} verified={authState === 'verified'} />
        ) : selectedCategory ? (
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
                  <div className="card-wrap" key={product.id}><button type="button" className={"product-card product-card-button " + (product.is_demo ? "is-demo" : "")} disabled={product.is_demo} onClick={() => { setSelectedProduct(product); setCustomerFields({}); setCheckoutError(null); setCheckoutMessage(null) }}>
                    <div className={`product-cover cover-${index % 8}`}>
                      <div className="cover-topline"><span>BLEFF STORE</span><span className="cover-spark">✦</span></div>
                      <div className="cover-content">
                        <small>{selectedCategory.name}</small>
                        <strong>{product.name.replace(/\s*[·—-]\s*DEMO.*$/i, '').replace(/\s*[·—-]\s*тест.*$/i, '')}</strong>
                      </div>
                      {product.is_demo && <span className="demo-ribbon">ТЕСТ</span>}
                      <div className="cover-orbit" />
                      {product.image_url && <img className="cover-img" src={product.image_url} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
                    </div>
                    <div className="product-copy">
                      <small>{product.product_category_name ?? 'Демонстрационный товар'}</small>
                      <b>{product.name}</b>
                      <p>{product.description}</p>
                      <div className="product-price"><span>{product.is_demo ? '1 ⭐' : `${product.price_stars} ⭐`}</span><em>{product.is_demo ? 'НЕ ПРОДАЁТСЯ' : 'ДОСТУПЕН'}</em></div>
                    </div>
                  </button>
                  {!product.is_demo && <button type="button" className={'card-add' + (cart.items.some(i => i.id === product.id) ? ' is-in' : '')} aria-label="В корзину" onClick={() => cart.add({ id: product.id, name: product.name, game: selectedCategory.name, image: product.image_url, price: product.price_stars })}>{cart.items.some(i => i.id === product.id) ? <Check size={16} /> : <Plus size={16} />}</button>}
                </div>
                ))}
              </section>
            )}
            {!demoLoading && !demoError && demoProducts.length === 0 && <div className="empty-search">В этой категории пока нет опубликованных товаров.</div>}
            <p className="detail-footnote">Тестовые карточки нельзя заказать. Для публикации товара в Scriptable → Товары установи статус «active» и отметь «Поставщик проверен» только после проверки поставки.</p>
          </motion.section>
        ) : (
          <motion.div key="home" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <section className={'hero' + (tab === 'catalog' ? ' is-hidden' : '')}>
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


      <AnimatePresence>
        {selectedProduct && selectedCategory && (
          <motion.div className="checkout-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !checkoutBusy && setSelectedProduct(null)}>
            <motion.section className="checkout-sheet" role="dialog" aria-modal="true" aria-label="Оформление заказа" initial={{ y: 35, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 35, opacity: 0 }} onClick={(event) => event.stopPropagation()}>
              <div className="sheet-handle" />
              <button className="sheet-close" onClick={() => setSelectedProduct(null)} aria-label="Закрыть"><X size={18} /></button>
              <span className="eyebrow">BLEFF STORE / ОФОРМЛЕНИЕ</span>
              <h2>{selectedProduct.name}</h2>
              <p className="sheet-game">{selectedCategory.name} · {selectedProduct.product_category_name ?? 'Товар'}</p>
              <div className="sheet-price">{selectedProduct.price_stars} ⭐</div>
              {gameFields(selectedCategory.name).length > 0 ? (
                <div className="checkout-fields">
                  {gameFields(selectedCategory.name).map((field) => (
                    <label className="checkout-field" key={field.key}>
                      <span>{field.label}</span>
                      {field.options ? (
                        <select value={customerFields[field.key] ?? ''} onChange={(event) => setCustomerFields(current => ({ ...current, [field.key]: event.target.value }))}>
                          <option value="">{field.placeholder}</option>
                          {field.options.map(option => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : (
                        <input value={customerFields[field.key] ?? ''} onChange={(event) => setCustomerFields(current => ({ ...current, [field.key]: event.target.value }))} placeholder={field.placeholder} autoComplete="off" type="text" />
                      )}
                      {field.key === 'telegram_username' && (
                        <button type="button" className="username-autofill" onClick={() => {
                          if (telegramUsername) {
                            setCustomerFields(current => ({ ...current, telegram_username: telegramUsername }))
                            setCheckoutError(null)
                          } else {
                            setCheckoutError('У твоего Telegram-аккаунта не указан username. Введи его вручную в поле выше.')
                          }
                        }}>Использовать мой username</button>
                      )}
                      <small>{field.hint}</small>
                    </label>
                  ))}
                </div>
              ) : <div className="checkout-info">Для этого товара дополнительные игровые данные не требуются.</div>}
              {checkoutError && <div className="checkout-error">{checkoutError}</div>}
              {checkoutMessage && <div className="checkout-message">{checkoutMessage}</div>}
              <button className="primary-button checkout-pay" disabled={checkoutBusy || authState !== 'verified'} onClick={submitCheckout}>
                {checkoutBusy ? 'Создаём заказ…' : authState !== 'verified' ? 'Открой через Telegram' : 'Оплатить в Telegram Stars'} <ArrowUpRight size={17} />
              </button>
              <p className="checkout-legal">Заказ поступит в обработку после подтверждения успешной оплаты Telegram.</p>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      <ReceiptModal orderNumber={receiptOrderNumber} onClose={() => setReceiptOrderNumber(null)} />

      <BottomNav tab={tab} cartCount={cart.items.length} onChange={(next) => { setTab(next); setSelectedCategory(null); setSelectedProduct(null) }} />
      <footer className="bottom-note"><Gamepad2 size={16} /> BLEFF STORE <span>•</span> Больше игры. Меньше ожидания.</footer>
    </main>
  )
}
