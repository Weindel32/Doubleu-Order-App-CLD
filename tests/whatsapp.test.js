import { test } from 'node:test'
import assert from 'node:assert/strict'
import { whatsappUrl, whatsappTarget } from '../src/lib/whatsapp.js'

const mac = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', maxTouchPoints: 0 }
const ipad = { ...mac, maxTouchPoints: 5 }
const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 }
const win = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0 }

test('WhatsApp: sul Mac apre l\'app, senza nuova scheda', () => {
  const u = whatsappUrl('393331234567', 'Ciao & a\ncapo', mac)
  assert.equal(u, 'whatsapp://send?phone=393331234567&text=Ciao%20%26%20a%0Acapo')
  assert.equal(whatsappTarget(u), undefined)
  assert.equal(whatsappUrl('39333', '', mac), 'whatsapp://send?phone=39333')
})

test('WhatsApp: iPhone, iPad e Windows restano su wa.me', () => {
  for (const nav of [ipad, iphone, win]) {
    const u = whatsappUrl('39333', 'Ciao', nav)
    assert.equal(u, 'https://wa.me/39333?text=Ciao')
    assert.equal(whatsappTarget(u), '_blank')
  }
  assert.equal(whatsappUrl('39333', '', iphone), 'https://wa.me/39333')
})
