import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const validator = fileURLToPath(new URL('./validate-catalog.mjs', import.meta.url))

const validCatalog = () => ({
  version: 1,
  updated: '2026-01-31',
  categories: [{ slug: 'gear', title: 'Gear', pageTitle: 'Gear', metaDescription: 'Gear', blurb: 'Gear', featured: ['mouse'] }],
  products: [{
    id: 'mouse',
    asin: 'B0AAAAAAAA',
    category: 'gear',
    title: 'Mouse',
    blurb: 'A mouse',
    features: ['Clicks'],
    images: [{ src: 'images/a.webp', thumb: 'images/a-thumb.webp', alt: 'Mouse' }],
  }],
})

const validate = change => {
  const dir = mkdtempSync(join(tmpdir(), 'store-catalog-'))
  try {
    const root = join(dir, 'public')
    mkdirSync(join(root, 'images'), { recursive: true })
    writeFileSync(join(root, 'images/a.webp'), 'a')
    writeFileSync(join(root, 'images/a-copy.webp'), 'a')
    writeFileSync(join(root, 'images/a-thumb.webp'), 'thumb')
    writeFileSync(join(dir, 'outside.webp'), 'outside')
    const catalog = validCatalog()
    change?.(catalog, catalog.products[0])
    writeFileSync(join(root, 'catalog.json'), JSON.stringify(catalog))
    const run = spawnSync(process.execPath, [validator, join(root, 'catalog.json')], { encoding: 'utf8' })
    return { status: run.status, output: run.stdout + run.stderr }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('accepts a valid catalog', () => {
  const { status, output } = validate()
  assert.equal(status, 0, output)
})

const rejected = {
  'a null product': [c => c.products.push(null), /products\[1\]: must be an object/],
  'a null category': [c => c.categories.push(null), /categories\[1\]: must be an object/],
  'categories that are not an array': [c => { c.categories = {} }, /"categories" must be a non-empty array/],
  'notes given as a string': [(c, p) => { p.notes = 'Careful' }, /notes: must be an array of strings/],
  'an object in features': [(c, p) => { p.features = [{ text: 'x' }] }, /features\[0\]: must be a non-empty string/],
  'an object in badges': [(c, p) => { p.badges = [{ text: 'x' }] }, /badges\[0\]: must be a non-empty string/],
  'an absolute image path': [(c, p) => { p.images[0].src = '/images/a.webp' }, /must be a relative path inside public/],
  'an image outside the asset folder': [(c, p) => { p.images[0].src = '../outside.webp' }, /must be a relative path inside public/],
  'a remote image': [(c, p) => { p.images[0].src = 'https://example.com/a.webp' }, /remote image/],
  'a missing thumbnail': [(c, p) => { p.images[0].thumb = 'images/none.webp' }, /images\[0\]\.thumb: file not found/],
  'the same picture twice': [(c, p) => { p.images.push({ src: 'images/a-copy.webp', alt: 'Mouse' }) }, /same picture as images\[0\]/],
  'an impossible date': [c => { c.updated = '2026-02-30' }, /must be a real date/],
  'an id that is not a usable anchor': [(c, p) => { p.id = 'my mouse#1' }, /id must match/],
  'a price in a feature': [(c, p) => { p.features = ['Only $20'] }, /contains a price/],
}

for (const [name, [change, message]] of Object.entries(rejected)) {
  test(`rejects ${name}`, () => {
    const { status, output } = validate(change)
    assert.equal(status, 1)
    assert.match(output, message)
    // A listed failure, not a stack trace.
    assert.match(output, /catalog validation failed/)
  })
}
