import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReconciliation, buildTransactionReport, buildDividendReport, buildMonthlyReport, toCsv } from '../src/services/reports.js'

const db = {
  accounts: [{ id: 'a1', name: '測試帳戶', initialCapital: 100000 }],
  activeAccountId: 'a1',
  assets: [{ id: 's1', code: '0050', name: '台灣50', currentPrice: 120 }],
  transactions: [
    { id: 't1', accountId: 'a1', assetId: 's1', type: 'buy', date: '2026-01-02', quantity: 100, price: 100, gross: 10000, fee: 14, tax: 0 },
    { id: 't2', accountId: 'a1', assetId: 's1', type: 'sell', date: '2026-02-02', quantity: 20, price: 110, gross: 2200, fee: 3, tax: 0 }
  ],
  cashFlows: [{ id: 'f1', accountId: 'a1', type: 'deposit', date: '2026-01-01', amount: 5000 }],
  dividends: [{ id: 'd1', accountId: 'a1', assetId: 's1', date: '2026-02-15', amount: 300, tax: 30, fee: 0 }],
  snapshots: [], recurringPlans: [], quotes: []
}

test('reconciliation calculates cash, holding market value and total assets', () => {
  const result = buildReconciliation(db, 'a1', '2026-12-31')
  assert.equal(result.summary.cash, 97453)
  assert.equal(result.summary.marketValue, 9600)
  assert.equal(result.summary.totalAssets, 107053)
  assert.equal(result.checks.cashDifference, 0)
  assert.equal(result.holdings[0].quantity, 80)
})

test('transaction report includes gross, charges and net cash effect', () => {
  const rows = buildTransactionReport(db, 'a1', '2026-12-31')
  assert.equal(rows.length, 2)
  assert.equal(rows[0].net, 10014)
  assert.equal(rows[1].net, 2197)
})

test('dividend report calculates net dividend', () => {
  const rows = buildDividendReport(db, 'a1', '2026-12-31')
  assert.equal(rows[0].net, 270)
})

test('monthly report groups transaction, cash flow and dividend data', () => {
  const rows = buildMonthlyReport(db, 'a1', '2026-12-31')
  assert.equal(rows.length, 2)
  assert.equal(rows[0].buyAmount, 10000)
  assert.equal(rows[1].dividendNet, 270)
})

test('CSV export escapes commas, quotes and emits UTF-8 BOM', () => {
  const csv = toCsv([{ name: '0050, 台灣"50"', amount: 100 }])
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes('"0050, 台灣""50"""'))
})

test('reconciliation flags current-price fallback when historical quote is missing', () => {
  const result = buildReconciliation(db, 'a1', '2026-01-15')
  assert.equal(result.holdings[0].priceSource, 'current-fallback')
  assert.equal(result.summary.missingHistoricalPrices, 1)
  assert.ok(result.issues.some(issue => issue.message.includes('缺少截至')))
})
