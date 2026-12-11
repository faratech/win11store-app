import React, { useEffect, useLayoutEffect, useState } from 'react'
import { applyThemeMode, resolveActualMode, ThemeContext } from './theme'

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState(resolveActualMode)

  useEffect(() => {
    const update = () => setMode(resolveActualMode())

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    mediaQuery.addEventListener('change', update)

    // Our own `.dark` write re-fires this observer once; it resolves to the
    // same mode and the same-value setState settles, so there is no loop.
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-variation', 'data-color-scheme', 'class'],
    })

    return () => {
      mediaQuery.removeEventListener('change', update)
      observer.disconnect()
    }
  }, [])

  useLayoutEffect(() => applyThemeMode(mode), [mode])

  return <ThemeContext.Provider value={mode}>{children}</ThemeContext.Provider>
}
