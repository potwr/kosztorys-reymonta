import { describe, it, expect } from 'vitest'
import { extractPrice, extractTitle, parsePrice } from './extract.ts'

const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`
const meta = (property: string, content: string) => `<meta property="${property}" content="${content}">`

describe('extractTitle', () => {
  it('prefers the JSON-LD product name over og:title', () => {
    const html = meta('og:title', 'Płytka | Sklep') + ld({ '@type': 'Product', name: 'Płytka Arte 60x60' })
    expect(extractTitle(html)).toBe('Płytka Arte 60x60')
  })

  it('falls back to og:title, decoding entities and collapsing spaces', () => {
    expect(extractTitle(meta('og:title', ' Bateria&#32;&amp;   wylewka '))).toBe('Bateria & wylewka')
  })

  it('returns null without a title', () => {
    expect(extractTitle('<title>Captcha</title>')).toBeNull()
  })
})

describe('parsePrice', () => {
  it('reads numbers and Polish or English formats', () => {
    expect(parsePrice(129.9)).toBe(129.9)
    expect(parsePrice('1 299,99')).toBe(1299.99)
    expect(parsePrice('1,299.99')).toBe(1299.99)
    expect(parsePrice('1.299,99')).toBe(1299.99)
  })

  it('rejects zero, negatives and text', () => {
    expect(parsePrice('0')).toBeNull()
    expect(parsePrice(-5)).toBeNull()
    expect(parsePrice('od 5 zł')).toBeNull()
  })
})

describe('extractPrice', () => {
  it('reads offers of a product nested in @graph', () => {
    const html = ld({ '@graph': [{ '@type': 'Product', offers: [{ price: '89.00', priceCurrency: 'PLN' }] }] })
    expect(extractPrice(html)).toBe(89)
  })

  it('reads lowPrice of an aggregate offer and priceSpecification', () => {
    expect(extractPrice(ld({ '@type': 'Product', offers: { lowPrice: 50 } }))).toBe(50)
    expect(extractPrice(ld({ '@type': 'Product', offers: { priceSpecification: { price: 70 } } }))).toBe(70)
  })

  it('ignores prices outside a product (e.g. shipping)', () => {
    expect(extractPrice(ld({ '@type': 'OfferShippingDetails', offers: { price: 15 } }))).toBeNull()
  })

  it('falls back to product meta tags', () => {
    expect(extractPrice(meta('product:price:amount', '249,00') + meta('product:price:currency', 'PLN'))).toBe(249)
  })

  it('rejects other currencies', () => {
    expect(extractPrice(ld({ '@type': 'Product', offers: { price: 20, priceCurrency: 'EUR' } }))).toBeNull()
    expect(extractPrice(meta('og:price:amount', '20') + meta('og:price:currency', 'EUR'))).toBeNull()
  })
})
