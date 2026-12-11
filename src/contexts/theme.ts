import { createContext, useContext } from 'react'

/**
 * XenForo owns the theme; the store only mirrors it. Detection order is
 * data-color-scheme → data-variation → xf style_variation cookie → html classes →
 * prefers-color-scheme. The resolved mode is written back to <html> as a `.dark`
 * class so Tailwind's dark variant (and the portaled modal) follow along.
 */

type Mode = 'light' | 'dark'

export const ThemeContext = createContext<Mode>('light')

// A class added by this app must not override later system preference changes.
let mirroredDark = false

const readXfStyleVariationCookie = (): Mode | null => {
  const html = document.documentElement
  const cookiePrefix = html.getAttribute('data-cookie-prefix') || 'xf_'
  const cookies = document.cookie.split(';').map(part => part.trimStart())
  for (const name of [`${cookiePrefix}style_variation`, 'style_variation']) {
    const pair = cookies.find(part => part.startsWith(`${name}=`))
    if (!pair) continue
    try {
      const variation = decodeURIComponent(pair.slice(name.length + 1))
      if (variation === 'alternate') return 'dark'
      if (variation === 'default') return 'light'
    } catch {
      // Ignore malformed percent escapes and try the next theme source.
    }
  }
  return null
}

export const resolveActualMode = (): Mode => {
  const html = document.documentElement

  const colorScheme = html.getAttribute('data-color-scheme')?.toLowerCase()
  if (colorScheme === 'light' || colorScheme === 'dark') return colorScheme

  const variation = html.getAttribute('data-variation')?.toLowerCase()
  if (variation === 'alternate') return 'dark'
  if (variation === 'default') return 'light'

  const cookie = readXfStyleVariationCookie()
  if (cookie) return cookie

  if (html.classList.contains('litemode')) return 'light'
  if (html.classList.contains('light')) return 'light'
  if (!mirroredDark && html.classList.contains('dark')) return 'dark'

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export const applyThemeMode = (mode: Mode): void => {
  const root = document.documentElement
  const dark = mode === 'dark'
  mirroredDark = dark && (mirroredDark || !root.classList.contains('dark'))
  root.classList.toggle('dark', dark)
}

export const useThemeMode = (): Mode => useContext(ThemeContext)
