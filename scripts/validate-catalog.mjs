#!/usr/bin/env node
/**
 * Catalog gate — runs before every deploy (build-full.sh, update-catalog.sh).
 *
 * Beyond schema shape, this enforces the Amazon Associates ToS posture the
 * store was built around: no prices, discounts, ratings, review counts, or
 * Amazon merchandising claims anywhere in catalog text. Product data that
 * needs those belongs in PA-API, which this store deliberately does not use.
 */
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const catalogPath = process.argv[2] ?? join(appDir, 'public/catalog.json')
const publicDir = dirname(resolve(catalogPath))

const errors = []
const fail = msg => errors.push(msg)

let catalog
try {
  catalog = JSON.parse(readFileSync(catalogPath, 'utf8'))
} catch (e) {
  console.error(`❌ ${catalogPath}: ${e.message}`)
  process.exit(1)
}

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)
const list = value => (Array.isArray(value) ? value : [])

if (!isObject(catalog)) {
  console.error(`❌ ${catalogPath}: the catalog must be a JSON object`)
  process.exit(1)
}

const ASIN_RE = /^B0[A-Z0-9]{8}$/
const SLUG_RE = /^[a-z0-9-]+$/
// Reserved by the controller's legacy 301 map — a category with one of these
// slugs would be unreachable.
const RESERVED_SLUGS = new Set(['home', 'pro', 'm365'])

// Amazon-ToS tripwires. Any hit in any text field fails the run.
const TOS_PATTERNS = [
  [/\$\s?\d/, 'a price ("$N")'],
  [/%\s?off/i, 'a discount ("% off")'],
  [/save\s+\$\s?\d/i, 'a savings claim ("save $N")'],
  [/amazon'?s\s+choice/i, 'an "Amazon\'s Choice" claim'],
  [/best\s*seller/i, 'a "Best Seller" claim'],
  [/\d[\d,]*\s+reviews?/i, 'a review count'],
  [/\d(\.\d)?\s*(out of 5|stars?\b)/i, 'a star rating'],
]

const checkText = (where, value) => {
  if (typeof value !== 'string') return
  for (const [re, what] of TOS_PATTERNS) {
    if (re.test(value)) fail(`${where}: contains ${what}: ${JSON.stringify(value)}`)
  }
}

const checkOptionalString = (where, value) => {
  if (value === undefined) return
  if (typeof value !== 'string') fail(`${where}: must be a string`)
  checkText(where, value)
}

// React throws on an object child, so one bad entry would blank the store.
const checkTextList = (where, value) => {
  if (value === undefined) return
  if (!Array.isArray(value)) {
    fail(`${where}: must be an array of strings`)
    return
  }
  value.forEach((entry, i) => {
    if (typeof entry !== 'string' || !entry.trim()) fail(`${where}[${i}]: must be a non-empty string`)
    checkText(`${where}[${i}]`, entry)
  })
}

const isRealDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

// Browser and server both resolve these against the store's asset folder, so
// anything absolute or climbing out of it 404s even if the file exists here.
const checkImageFile = (where, src) => {
  if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) {
    fail(`${where}: remote image "${src}" — catalog images must be local files under public/`)
    return null
  }
  if (src.startsWith('/') || src.includes('\\') || src.split('/').includes('..')) {
    fail(`${where}: "${src}" must be a relative path inside public/`)
    return null
  }
  const path = join(publicDir, src)
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
    fail(`${where}: file not found: public/${src}`)
    return null
  }
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

const requireString = (where, obj, key) => {
  if (typeof obj[key] !== 'string' || !obj[key].trim()) {
    fail(`${where}: missing or empty "${key}"`)
    return false
  }
  return true
}

if (!Number.isInteger(catalog.version)) fail('catalog: "version" must be an integer')
if (!isRealDate(catalog.updated)) fail('catalog: "updated" must be a real date as YYYY-MM-DD')
if (!Array.isArray(catalog.categories) || !catalog.categories.length) fail('catalog: "categories" must be a non-empty array')
if (!Array.isArray(catalog.products)) fail('catalog: "products" must be an array')

const slugs = new Set()
for (const [i, cat] of list(catalog.categories).entries()) {
  if (!isObject(cat)) {
    fail(`categories[${i}]: must be an object`)
    continue
  }
  const where = `categories[${i}]${cat.slug ? ` (${cat.slug})` : ''}`
  for (const key of ['slug', 'title', 'pageTitle', 'metaDescription', 'blurb']) {
    if (requireString(where, cat, key)) checkText(`${where}.${key}`, cat[key])
  }
  if (typeof cat.slug === 'string') {
    if (!SLUG_RE.test(cat.slug)) fail(`${where}: slug must match ${SLUG_RE}`)
    if (RESERVED_SLUGS.has(cat.slug)) fail(`${where}: slug "${cat.slug}" is reserved by legacy redirects`)
    if (slugs.has(cat.slug)) fail(`${where}: duplicate slug`)
    slugs.add(cat.slug)
  }
  if (cat.featured !== undefined && !Array.isArray(cat.featured)) fail(`${where}: "featured" must be an array of product ids`)
}

const ids = new Set()
const asins = new Set()
for (const [i, product] of list(catalog.products).entries()) {
  if (!isObject(product)) {
    fail(`products[${i}]: must be an object`)
    continue
  }
  const where = `products[${i}]${product.id ? ` (${product.id})` : ''}`
  for (const key of ['id', 'asin', 'category', 'title', 'blurb']) {
    if (requireString(where, product, key)) checkText(`${where}.${key}`, product[key])
  }
  checkOptionalString(`${where}.description`, product.description)

  if (typeof product.id === 'string') {
    // Used as the DOM anchor in /store/{section}/#{id}.
    if (!SLUG_RE.test(product.id)) fail(`${where}: id must match ${SLUG_RE}`)
    if (ids.has(product.id)) fail(`${where}: duplicate id`)
    ids.add(product.id)
  }
  if (typeof product.asin === 'string') {
    if (!ASIN_RE.test(product.asin)) fail(`${where}: asin "${product.asin}" does not match ${ASIN_RE}`)
    if (asins.has(product.asin)) fail(`${where}: duplicate asin ${product.asin}`)
    asins.add(product.asin)
  }
  if (typeof product.category === 'string' && !slugs.has(product.category)) {
    fail(`${where}: category "${product.category}" matches no category slug`)
  }
  if (!Array.isArray(product.features) || !product.features.length) {
    fail(`${where}: "features" must be a non-empty array`)
  } else {
    checkTextList(`${where}.features`, product.features)
  }
  checkTextList(`${where}.notes`, product.notes)
  checkTextList(`${where}.badges`, product.badges)

  if (!Array.isArray(product.images)) {
    fail(`${where}: "images" must be an array (empty is allowed)`)
  } else {
    const seen = new Map()
    for (const [j, image] of product.images.entries()) {
      const imgWhere = `${where}.images[${j}]`
      if (!isObject(image)) {
        fail(`${imgWhere}: must be an object`)
        continue
      }
      if (!requireString(imgWhere, image, 'src')) continue
      requireString(imgWhere, image, 'alt')
      checkText(`${imgWhere}.alt`, image.alt)
      checkOptionalString(`${imgWhere}.caption`, image.caption)
      if (image.thumb !== undefined && requireString(imgWhere, image, 'thumb')) {
        checkImageFile(`${imgWhere}.thumb`, image.thumb)
      }
      // By content, not name: the gallery would show the same photo twice.
      const hash = checkImageFile(imgWhere, image.src)
      if (hash && seen.has(hash)) fail(`${imgWhere}: same picture as images[${seen.get(hash)}]`)
      if (hash) seen.set(hash, j)
    }
  }
}

// Featured ids must resolve.
for (const cat of list(catalog.categories)) {
  for (const id of list(cat?.featured)) {
    if (!ids.has(id)) fail(`categories (${cat.slug}): featured id "${id}" matches no product`)
  }
}

if (errors.length) {
  console.error(`❌ catalog validation failed (${errors.length} error${errors.length === 1 ? '' : 's'}):`)
  for (const error of errors) console.error(`   • ${error}`)
  process.exit(1)
}

console.log(`✅ catalog OK — ${catalog.products.length} products across ${catalog.categories.length} categories (updated ${catalog.updated})`)
