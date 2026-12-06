export type TelegramWebApp = {
  initData: string
  ready: () => void
  expand: () => void
  close: () => void
  openInvoice?: (url: string, callback?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void) => void
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void
  colorScheme?: 'light' | 'dark'
  themeParams?: Record<string, string>
  initDataUnsafe?: {
    user?: { id: number; first_name?: string; username?: string; photo_url?: string }
  }
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp }
  }
}

export function getTelegramWebApp(): TelegramWebApp | undefined {
  return window.Telegram?.WebApp
}

export function initializeTelegram() {
  const webApp = getTelegramWebApp()
  webApp?.ready()
  webApp?.expand()
  return webApp
}

// initDataUnsafe is for display-only hints. Authentication must verify raw initData on the server.
