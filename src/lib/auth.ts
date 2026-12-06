import { getTelegramWebApp } from './telegram'

export interface VerifiedTelegramUser {
  id: number
  username: string | null
  firstName: string | null
  lastName: string | null
  languageCode: string | null
}

interface TelegramAuthResponse {
  authenticated: boolean
  user: VerifiedTelegramUser
  profileId: string
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export async function authenticateTelegram(): Promise<TelegramAuthResponse | null> {
  const webApp = getTelegramWebApp()
  if (!webApp?.initData || !supabaseUrl || !supabaseKey) return null

  const response = await fetch(`${supabaseUrl}/functions/v1/telegram-auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: supabaseKey },
    body: JSON.stringify({ initData: webApp.initData }),
  })

  if (!response.ok) {
    throw new Error(`Telegram authentication failed (${response.status})`)
  }

  return await response.json() as TelegramAuthResponse
}
