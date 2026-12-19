import test from 'node:test'
import assert from 'node:assert/strict'
import { validateTransaction, validateCashFlow, validateDividend } from '../src/services/ledger.js'
import { calculatePortfolio } from '../src/services/portfolio.js'

const base = { accountId: 'a', assetId: 'x', date: '2025-01-01' }
test('validates buy and sell transactions', () => {
  assert.equal(validateTransaction({ ...base, type: 'buy', quantity: 2, price: 10, fee: 1, tax: 0 }), null)
  assert.match(validateTransaction({ ...base, type: 'sell', quantity: 0, price: 10 }), /數量/)
})
test('validates external cash flow and dividend records', () => {
  assert.equal(validateCashFlow({ accountId: 'a', date: '2025-01-01', type: 'deposit', amount: 100 }), null)
  assert.match(validateCashFlow({ accountId: 'a', date: '2025-01-01', type: 'deposit', amount: 0 }), /大於 0/)
  assert.equal(validateDividend({ ...base, amount: 20, tax: 2, fee: 0 }), null)
})
test('portfolio includes deposits, withdrawals and net dividend cash', () => {
  const db = {
    accounts: [{ id: 'a', initialCapital: 1000 }], assets: [{ id: 'x', currentPrice: 12 }],
    transactions: [{ id: 't1', accountId: 'a', assetId: 'x', type: 'buy', date: '2025-01-01', quantity: 10, price: 10, gross: 100, fee: 0, tax: 0 }],
    cashFlows: [{ accountId: 'a', date: '2025-01-02', type: 'deposit', amount: 200 }, { accountId: 'a', date: '2025-01-03', type: 'withdrawal', amount: 50 }],
    dividends: [{ accountId: 'a', assetId: 'x', date: '2025-01-04', amount: 30, tax: 3, fee: 1 }]
  }
  const result = calculatePortfolio(db, 'a', '2025-01-05')
  assert.equal(result.cash, 1076)
  assert.equal(result.marketValue, 120)
  assert.equal(result.holdings[0].quantity, 10)
  assert.equal(result.dividendIncome, 26)
})
