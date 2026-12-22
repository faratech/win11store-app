import assert from 'node:assert/strict'
import test from 'node:test'
import { applyThemeMode, resolveActualMode } from '../src/contexts/theme.ts'

/** Minimal <html>, cookie and media query; `page` is mutated by the tests. */
const withPage = (run, { classes = [], cookie = '', attributes = {}, systemDark = true } = {}) => {
  const page = { classes: new Set(classes), attributes, systemDark, style: {} }
  globalThis.document = {
    cookie,
    documentElement: {
      style: page.style,
      getAttribute: name => page.attributes[name] ?? null,
      classList: {
        contains: name => page.classes.has(name),
        toggle: (name, on) => on ? page.classes.add(name) : page.classes.delete(name),
      },
    },
  }
  globalThis.window = { matchMedia: () => ({ matches: page.systemDark }) }
  try {
    run(page)
  } finally {
    delete globalThis.document
    delete globalThis.window
  }
}

test('follows a system change even though the boot script already added .dark', () => {
  withPage(page => {
    applyThemeMode(resolveActualMode())
    assert.ok(page.classes.has('dark'))
    page.systemDark = false
    assert.equal(resolveActualMode(), 'light')
    applyThemeMode(resolveActualMode())
    assert.ok(!page.classes.has('dark'))
  }, { classes: ['dark'] })
})

test('keeps the inline color-scheme from the boot script in step', () => {
  withPage(page => {
    page.style.colorScheme = 'dark'
    page.attributes = { 'data-variation': 'default', 'data-color-scheme': 'light' }
    applyThemeMode(resolveActualMode())
    assert.equal(page.style.colorScheme, 'light')
  }, { classes: ['dark'] })
})

test('a site preference wins over the system, and an unreadable cookie is skipped', () => {
  withPage(() => {
    assert.equal(resolveActualMode(), 'light')
    document.cookie = 'xf_style_variation=alternate'
    window.matchMedia = () => ({ matches: false })
    assert.equal(resolveActualMode(), 'dark')
  }, { cookie: 'xf_style_variation=%ZZ; style_variation=%64efault' })
})
