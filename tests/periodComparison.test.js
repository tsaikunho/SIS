import test from 'node:test'
import assert from 'node:assert/strict'
import { compareAccountDates, deleteSnapshot, makeSnapshot } from '../src/services/analytics.js'

const db = {
  accounts: [{ id: 'a1', name: '測試帳戶', initialCapital: 100000, createdAt: '2026-01-01' }],
  activeAccountId: 'a1',
  assets: [{ id: 'etf1', code: '0050', name: '台灣50', price: 120, currentPrice: 120 }],
  transactions: [{ id: 't1', accountId: 'a1', assetId: 'etf1', type: 'buy', date: '2026-01-02', quantity: 100, price: 100, gross: 10000, fee: 0, tax: 0 }],
  quotes: [
    { assetId: 'etf1', date: '2026-01-03', price: 105 },
    { assetId: 'etf1', date: '2026-02-01', price: 110 },
    { assetId: 'etf1', date: '2026-03-01', price: 115 }
  ],
  cashFlows: [], dividends: [], snapshots: []
}

test('compareAccountDates uses historical prices available on each date', () => {
  const result = compareAccountDates(db, 'a1', '2026-01-31', '2026-02-28')
  assert.equal(result.start.marketValue, 10500)
  assert.equal(result.end.marketValue, 11000)
  assert.equal(result.change.marketValue, 500)
  assert.equal(result.change.totalAssets, 500)
})

test('compareAccountDates rejects reversed dates', () => {
  assert.throws(() => compareAccountDates(db, 'a1', '2026-03-01', '2026-02-01'), /起始日期不可晚於結束日期/)
})

test('makeSnapshot replaces same account and date instead of duplicating', () => {
  const target = structuredClone(db)
  makeSnapshot(target, 'a1', '2026-02-28', { cash: 90000, marketValue: 11000, totalAssets: 101000, realizedPnl: 0, unrealizedPnl: 1000 })
  makeSnapshot(target, 'a1', '2026-02-28', { cash: 90000, marketValue: 12000, totalAssets: 102000, realizedPnl: 0, unrealizedPnl: 2000 })
  assert.equal(target.snapshots.length, 1)
  assert.equal(target.snapshots[0].totalAssets, 102000)
})

test('deleteSnapshot removes only the selected snapshot', () => {
  const target = { snapshots: [{ id: 's1' }, { id: 's2' }] }
  assert.equal(deleteSnapshot(target, 's1'), true)
  assert.deepEqual(target.snapshots, [{ id: 's2' }])
  assert.equal(deleteSnapshot(target, 'missing'), false)
})
