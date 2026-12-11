import assert from 'node:assert/strict'
import test from 'node:test'
import { applyThemeMode, resolveActualMode } from '../src/contexts/theme.ts'

test('mirrored dark mode follows later system changes without ignoring site preferences', () => {
  let dark = true
  const classes = new Set()
  const html = {
    getAttribute: () => null,
    classList: {
      contains: name => classes.has(name),
      toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
    },
  }
  globalThis.document = { documentElement: html, cookie: '' }
  globalThis.window = { matchMedia: () => ({ matches: dark }) }
  try {
    applyThemeMode(resolveActualMode())
    applyThemeMode(resolveActualMode())
    assert.ok(classes.has('dark'))
    dark = false
    assert.equal(resolveActualMode(), 'light')
    applyThemeMode(resolveActualMode())
    assert.ok(!classes.has('dark'))
    classes.add('dark')
    applyThemeMode(resolveActualMode())
    assert.equal(resolveActualMode(), 'dark')
    globalThis.document.cookie = 'xf_style_variation=%ZZ; style_variation=%64efault'
    assert.equal(resolveActualMode(), 'light')
  } finally {
    delete globalThis.document
    delete globalThis.window
  }
})
