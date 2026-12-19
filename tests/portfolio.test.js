import test from 'node:test'
import assert from 'node:assert/strict'
import { calculatePortfolio } from '../src/services/portfolio.js'

const base = {
  accounts: [{ id: 'a1', name: '測試帳戶', initialCapital: 100000 }],
  assets: [{ id: 's1', code: '0050', name: '台灣50', currentPrice: 150 }],
  transactions: [{ id: 't1', accountId: 'a1', assetId: 's1', type: 'buy', date: '2026-01-02', quantity: 10, price: 100, fee: 0, tax: 0 }],
  cashFlows: [], dividends: [], quotes: []
}

test('uses the latest historical quote on or before the valuation date', () => {
  const db = { ...base, quotes: [
    { id: 'q1', assetId: 's1', date: '2026-01-05', price: 110 },
    { id: 'q2', assetId: 's1', date: '2026-01-10', price: 120 },
    { id: 'q3', assetId: 's1', date: '2026-01-20', price: 140 }
  ] }
  const result = calculatePortfolio(db, 'a1', '2026-01-15')
  assert.equal(result.holdings[0].currentPrice, 120)
  assert.equal(result.holdings[0].priceDate, '2026-01-10')
  assert.equal(result.holdings[0].priceSource, 'historical')
  assert.equal(result.marketValue, 1200)
})

test('does not use a quote dated after the valuation date', () => {
  const db = { ...base, quotes: [{ id: 'q1', assetId: 's1', date: '2026-02-01', price: 130 }] }
  const result = calculatePortfolio(db, 'a1', '2026-01-15')
  assert.equal(result.holdings[0].currentPrice, 150)
  assert.equal(result.holdings[0].priceSource, 'current-fallback')
  assert.equal(result.missingHistoricalPrices, 1)
})

test('uses current price fallback and flags missing historical prices', () => {
  const result = calculatePortfolio(base, 'a1', '2026-01-15')
  assert.equal(result.holdings[0].currentPrice, 150)
  assert.equal(result.holdings[0].priceDate, null)
  assert.equal(result.missingHistoricalPrices, 1)
})

test('returns zero and missing source when neither history nor current price exists', () => {
  const db = { ...base, assets: [{ id: 's1', code: '0050', name: '台灣50' }] }
  const result = calculatePortfolio(db, 'a1', '2026-01-15')
  assert.equal(result.holdings[0].currentPrice, 0)
  assert.equal(result.holdings[0].priceSource, 'missing')
})
