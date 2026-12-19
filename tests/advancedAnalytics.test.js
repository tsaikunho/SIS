import test from 'node:test'
import assert from 'node:assert/strict'
import { xirr, buildXirrAnalytics, buildTwrAnalytics, buildPeriodPerformance, compareLumpSumWithDca } from '../src/services/advancedAnalytics.js'

test('XIRR annualizes a one-year doubling cash flow', () => {
  const rate = xirr([{ date: '2025-01-01', amount: -100 }, { date: '2026-01-01', amount: 200 }])
  assert.ok(rate > 0.99 && rate < 1.01)
})
test('XIRR returns null when cash flows cannot define a return', () => {
  assert.equal(xirr([{ date: '2025-01-01', amount: -100 }, { date: '2026-01-01', amount: -20 }]), null)
})
test('account XIRR calculates initial capital and terminal value', () => {
  const result = buildXirrAnalytics({ accounts: [{ id: 'a', initialCapital: 1000, createdAt: '2025-01-01' }] }, 'a', '2026-01-01', 1100)
  assert.ok(result.rate > 0.09 && result.rate < 0.11)
  assert.match(result.reason, /期間入金／出金/)
})
test('snapshot period change requires at least two snapshots', () => {
  assert.equal(buildTwrAnalytics([{ accountId: 'a', date: '2025-01-01', totalAssets: 100 }], 'a').rate, null)
  const result = buildTwrAnalytics([{ accountId: 'a', date: '2025-01-01', totalAssets: 100 }, { accountId: 'a', date: '2026-01-01', totalAssets: 120 }], 'a')
  assert.ok(Math.abs(result.rate - 0.2) < 1e-10)
})
test('period performance groups snapshots by year and month', () => {
  const rows = [{ accountId: 'a', date: '2025-01-01', totalAssets: 100 }, { accountId: 'a', date: '2025-12-31', totalAssets: 110 }, { accountId: 'a', date: '2026-01-01', totalAssets: 120 }]
  assert.equal(buildPeriodPerformance(rows, 'a', 'year').length, 2)
  assert.equal(buildPeriodPerformance(rows, 'a', 'month').length, 3)
})
test('lump sum and DCA comparison uses the same executed contribution amount', () => {
  const plan = { assetId: 'x', startDate: '2025-01-01', endDate: '2025-02-01', amount: 100, feeRate: 0, frequency: 'monthly', dayOfMonth: 1 }
  const result = compareLumpSumWithDca(plan, [{ assetId: 'x', date: '2025-01-01', price: 10 }, { assetId: 'x', date: '2025-02-01', price: 20 }])
  assert.equal(result.invested, 200)
  assert.equal(result.dca.units, 15)
  assert.equal(result.lump.units, 20)
})

test('XIRR includes external deposits and withdrawals', () => {
  const db = {
    accounts: [{ id: 'a', initialCapital: 1000, createdAt: '2025-01-01' }],
    cashFlows: [
      { accountId: 'a', date: '2025-04-01', type: 'deposit', amount: 500 },
      { accountId: 'a', date: '2025-08-01', type: 'withdrawal', amount: 100 }
    ]
  }
  const result = buildXirrAnalytics(db, 'a', '2026-01-01', 1500)
  assert.ok(Number.isFinite(result.rate))
  assert.equal(result.cashFlowCount, 2)
  assert.match(result.reason, /已納入初始資金/)
})

test('TWR adjusts sub-period returns for external deposits', () => {
  const snapshots = [
    { accountId: 'a', date: '2025-01-01', totalAssets: 1000 },
    { accountId: 'a', date: '2025-06-01', totalAssets: 1600 }
  ]
  const flows = [{ accountId: 'a', date: '2025-03-01', type: 'deposit', amount: 500 }]
  const result = buildTwrAnalytics(snapshots, 'a', flows)
  assert.ok(Math.abs(result.rate - 0.1) < 1e-10)
  assert.match(result.reason, /外部入金／出金/)
})

test('period performance does not invent a return from a single snapshot', () => {
  const result = buildPeriodPerformance([{ accountId: 'a', date: '2025-03-01', totalAssets: 1000 }], 'a', 'month')
  assert.equal(result[0].returnRate, null)
})
