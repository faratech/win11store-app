import { createContext, useContext } from 'react'

/**
 * XenForo owns the theme; the store only mirrors it. Detection order is
 * data-color-scheme → data-variation → xf style_variation cookie →
 * prefers-color-scheme. The resolved mode is written back to <html> as a `.dark`
 * class so the token overrides (and the portaled modal) follow along.
 *
 * That class is output only, never read back: the template's boot script and
 * this module both write it, so reading it would pin the first mode seen and
 * ignore later system changes. The boot script in
 * addon/Win11Store/_data/templates.xml mirrors this order; keep them in step.
 */

type Mode = 'light' | 'dark'

export const ThemeContext = createContext<Mode>('light')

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

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export const applyThemeMode = (mode: Mode): void => {
  const root = document.documentElement
  root.classList.toggle('dark', mode === 'dark')
  // The boot script sets this inline before first paint, so it has to be kept
  // current here or native controls keep the old scheme after a switch.
  root.style.colorScheme = mode
}

export const useThemeMode = (): Mode => useContext(ThemeContext)
