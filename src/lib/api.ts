import { getTelegramWebApp } from './telegram'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string | undefined

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

type RequestOptions = Omit<RequestInit, 'headers'> & {
  headers?: Record<string, string>
}

/**
 * Calls the trusted backend. The backend must verify Telegram initData itself.
 * Never send initDataUnsafe.user.id as proof of identity.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!API_BASE_URL) throw new ApiError('Backend API is not configured', 503)

  const initData = getTelegramWebApp()?.initData
  if (!initData) throw new ApiError('Откройте BLEFF STORE через Telegram', 401)

  const response = await fetch(new URL(path, API_BASE_URL), {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Telegram-Init-Data': initData,
      ...options.headers,
    },
  })

  const payload = await response.json().catch(() => null) as
    | { error?: string; message?: string }
    | null

  if (!response.ok) {
    throw new ApiError(payload?.message ?? payload?.error ?? 'Ошибка сервера', response.status)
  }

  return payload as T
}
