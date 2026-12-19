import test from 'node:test'
import assert from 'node:assert/strict'
import { parseQuoteCsv, mergeQuoteRows } from '../src/services/quoteCsv.js'
const assets = [{ id: 'a1', code: '0050', name: '元大台灣50' }]
test('parses CSV using asset code and maps it to asset id', () => {
  const result = parseQuoteCsv('date,code,price\n2025-01-01,0050,100.5\n', assets)
  assert.equal(result.rows.length, 1)
  assert.equal(result.rows[0].assetId, 'a1')
  assert.equal(result.rows[0].price, 100.5)
})
test('reports invalid rows instead of importing them', () => {
  const result = parseQuoteCsv('date,code,price\nwrong,0050,0\n', assets)
  assert.equal(result.rows.length, 0)
  assert.equal(result.errors.length, 1)
})
test('merge replaces same asset and date without duplicates', () => {
  const merged = mergeQuoteRows([{ assetId: 'a1', date: '2025-01-01', price: 10 }], [{ assetId: 'a1', date: '2025-01-01', price: 11 }])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].price, 11)
})
