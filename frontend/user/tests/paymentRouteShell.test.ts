import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const vueRequire = createRequire(require.resolve('vue/package.json'))
const { parse } = vueRequire('@vue/compiler-dom') as { parse: (source: string) => { children: Array<{ type: number; tag?: string }> } }
const { parse: parseSFC } = vueRequire('vue/compiler-sfc') as {
  parse: (source: string, options: { filename: string }) => { descriptor: { template?: { content: string } } }
}

const routeViews = [
  '../src/views/Checkout.vue',
  '../src/views/Payment.vue',
  '../src/templates/vault/Checkout.vue',
  '../src/templates/vault/Payment.vue',
]

test('checkout and payment pages have one root so route transitions cannot stick blank', () => {
  for (const relativePath of routeViews) {
    const path = fileURLToPath(new URL(relativePath, import.meta.url))
    const source = readFileSync(path, 'utf8')
    const parsed = parseSFC(source, { filename: path })
    const template = parsed.descriptor.template?.content || ''
    const ast = parse(template)
    const elements = ast.children.filter((node) => node.type === 1)
    assert.equal(elements.length, 1, `${relativePath} must render a single element root`)
    assert.equal(elements[0]?.tag, 'div')
    assert.equal(template.includes('PaymentProtectionDialog'), false)
    assert.equal(template.includes('正在检查'), false)
  }
})

test('checkout and payment submit straight into the order or payment request', () => {
  const checkout = readFileSync(fileURLToPath(new URL('../src/composables/useCheckout.ts', import.meta.url)), 'utf8')
  const payment = readFileSync(fileURLToPath(new URL('../src/composables/usePayment.ts', import.meta.url)), 'utf8')
  const quickBuy = readFileSync(fileURLToPath(new URL('../src/components/ProductQuickBuy.vue', import.meta.url)), 'utf8')
  for (const source of [checkout, payment, quickBuy]) {
    assert.equal(source.includes('PaymentProtectionDialog'), false)
    assert.equal(source.includes('protectionOpen'), false)
    assert.equal(source.includes('protectionStep'), false)
    assert.equal(source.includes('正在检查，请耐心等待'), false)
  }
  assert.match(checkout, /requestProtection\([\s\S]*createAndPay/)
  assert.match(checkout, /openPaymentPage/)
  assert.match(payment, /requestProtection\([\s\S]*createPayment/)
  assert.match(payment, /paymentAPI\.create/)
  assert.match(quickBuy, /router\.push\('\/checkout\?mode=buynow'\)/)
  for (const locale of ['zh-CN', 'zh-TW', 'en-US']) {
    const messages = readFileSync(fileURLToPath(new URL(`../src/i18n/locales/${locale}.json`, import.meta.url)), 'utf8')
    assert.equal(messages.includes('正在检查，请耐心等待'), false)
    assert.equal(messages.includes('正在檢查，請耐心等待'), false)
    assert.equal(messages.includes('Checking, please wait'), false)
    assert.equal(messages.includes('"steps"'), false)
  }
})

test('payment page shows guest credentials, a missing order, and a qr or cashier failure', () => {
  for (const relativePath of ['../src/views/Payment.vue', '../src/templates/vault/Payment.vue']) {
    const source = readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8')
    assert.match(source, /paymentPageView === 'guest-form'/)
    assert.match(source, /payment\.guestAuthTitle/)
    assert.match(source, /paymentPageView === 'empty'/)
    assert.match(source, /payment\.orderNotFound/)
    assert.match(source, /showQRCode/)
    assert.match(source, /paymentAlert/)
    assert.match(source, /handleOpenPayLink/)
  }
  const payment = readFileSync(fileURLToPath(new URL('../src/composables/usePayment.ts', import.meta.url)), 'utf8')
  assert.match(payment, /openResolvedPaymentLink/)
  assert.match(payment, /payment\.payLinkBlocked/)
  assert.match(payment, /payment\.qrFailed/)
  assert.match(payment, /loadGuestOrderAuth\(\)/)
  assert.match(payment, /t\(settled\.guestAuthErrorKey\)/)
  assert.match(payment, /plan === 'missing-order'/)
})
