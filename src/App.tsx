import React, { useCallback, useEffect, useState } from 'react'
import { DISCLOSURE_FOOTER } from './lib/affiliate'
import { getCategory, loadCatalog, readInlineCatalog } from './lib/catalog'
import CategoryNav from './components/CategoryNav'
import CategoryPage from './components/CategoryPage'
import ProductQuickView from './components/ProductQuickView'
import StoreHome from './components/StoreHome'
import type { Catalog, Product } from './types/catalog'

interface AppProps {
  /** Section the server rendered, from data-section on the root div. */
  initialSection: string
}

const LANDING_TITLE = 'WindowsForum Store — Curated Windows Hardware & Software'

const sectionFromPath = (): string => {
  const match = window.location.pathname.match(/^\/store\/([a-z0-9-]+)\/?/)
  return match ? match[1] : ''
}

/** Keep <title> and the canonical link in step with client-side navigation. */
const syncDocumentMeta = (catalog: Catalog, slug: string) => {
  const category = slug ? getCategory(catalog, slug) : undefined
  document.title = category?.pageTitle ?? LANDING_TITLE
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (canonical) {
    canonical.href = `https://windowsforum.com/store/${slug ? `${slug}/` : ''}`
  }
}

const App: React.FC<AppProps> = ({ initialSection }) => {
  const [catalog, setCatalog] = useState<Catalog | null>(readInlineCatalog)
  const [loadFailed, setLoadFailed] = useState(false)
  const [activeSection, setActiveSection] = useState(initialSection || sectionFromPath())
  const [quickView, setQuickView] = useState<Product | null>(null)

  // A section that vanished from the catalog after a client-side nav simply
  // falls back to the landing view; the server 301s it on a full load.
  const section = catalog && getCategory(catalog, activeSection) ? activeSection : ''
  const ready = catalog !== null

  useEffect(() => {
    if (ready) return
    loadCatalog().then(setCatalog).catch(() => setLoadFailed(true))
  }, [ready])

  useEffect(() => {
    const onPopState = () => {
      setActiveSection(sectionFromPath())
      setQuickView(null)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (catalog) syncDocumentMeta(catalog, section)
  }, [catalog, section])

  // The JSON-LD links to /store/{section}/#{product-id}, but those ids only
  // exist once the cards render, after the browser has given up on the hash.
  useEffect(() => {
    if (ready && window.location.hash.length > 1) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
    }
  }, [ready])

  const navigate = useCallback((slug: string, event: React.MouseEvent) => {
    // Leave modified clicks (new tab, middle-click) to the real anchor.
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return
    }
    event.preventDefault()
    const path = `/store/${slug ? `${slug}/` : ''}`
    // Re-clicking the current section scrolls up without adding a history entry.
    if (window.location.pathname !== path) window.history.pushState({}, '', path)
    setActiveSection(slug)
    window.scrollTo({ top: 0 })
  }, [])

  if (loadFailed) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-base text-muted">
          The store catalog didn't load. Refresh the page to try again.
        </p>
      </div>
    )
  }

  if (!catalog) return null

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8">
      <div className="mb-8">
        <CategoryNav
          categories={catalog.categories}
          activeSection={section}
          onNavigate={navigate}
        />
      </div>

      {section === '' ? (
        <StoreHome catalog={catalog} onNavigate={navigate} onDetails={setQuickView} />
      ) : (
        <CategoryPage catalog={catalog} slug={section} onDetails={setQuickView} />
      )}

      <ProductQuickView product={quickView} onClose={() => setQuickView(null)} />

      <footer className="mt-16 rounded-lg border border-edge bg-panel/95 p-6 text-center text-xs text-muted shadow-[var(--shadow-depth)] backdrop-blur-md">
        <p>{DISCLOSURE_FOOTER}</p>
        <p className="mt-1">Windows, Surface, and Xbox are trademarks of Microsoft Corporation.</p>
        <p className="mt-1">Catalog last reviewed {catalog.updated}.</p>
      </footer>
    </div>
  )
}

export default App
