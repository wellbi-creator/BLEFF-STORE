import { Home, LayoutGrid, ShoppingCart, User } from 'lucide-react'

export type Tab = 'home' | 'catalog' | 'cart' | 'profile'
const TABS = [
  { id: 'home', label: 'Главная', Icon: Home },
  { id: 'catalog', label: 'Каталог', Icon: LayoutGrid },
  { id: 'cart', label: 'Корзина', Icon: ShoppingCart },
  { id: 'profile', label: 'Профиль', Icon: User },
] as const

export function BottomNav({ tab, cartCount, onChange }: { tab: Tab; cartCount: number; onChange: (tab: Tab) => void }) {
  return (
    <nav className="bottom-nav" aria-label="Навигация">
      {TABS.map(({ id, label, Icon }) => (
        <button key={id} type="button" className={'nav-item' + (tab === id ? ' is-active' : '')} aria-current={tab === id ? 'page' : undefined} onClick={() => onChange(id)}>
          <span className="nav-icon"><Icon size={21} />{id === 'cart' && cartCount > 0 && <i className="nav-badge">{cartCount}</i>}</span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
