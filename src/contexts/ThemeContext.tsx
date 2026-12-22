import React, { useEffect, useLayoutEffect, useState } from 'react'
import { applyThemeMode, resolveActualMode, ThemeContext } from './theme'

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState(resolveActualMode)

  useEffect(() => {
    const update = () => setMode(resolveActualMode())

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    mediaQuery.addEventListener('change', update)

    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-variation', 'data-color-scheme'],
    })

    return () => {
      mediaQuery.removeEventListener('change', update)
      observer.disconnect()
    }
  }, [])

  useLayoutEffect(() => applyThemeMode(mode), [mode])

  return <ThemeContext.Provider value={mode}>{children}</ThemeContext.Provider>
}
