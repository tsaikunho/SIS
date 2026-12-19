import { calculatePortfolio } from './portfolio.js'
import { buildAccountAnalytics } from './analytics.js'

const round = value => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
const inPeriod = (row, accountId, asOf) => row.accountId === accountId && String(row.date || '') <= asOf

export function buildReconciliation(db, accountId, asOf = new Date().toISOString().slice(0, 10)) {
  const account = db.accounts.find(item => item.id === accountId)
  if (!account) throw new Error('找不到投資帳戶')
  const portfolio = calculatePortfolio(db, accountId, asOf)
  const analytics = buildAccountAnalytics(db, accountId, asOf)
  const flows = (db.cashFlows || []).filter(row => inPeriod(row, accountId, asOf))
  const dividends = (db.dividends || []).filter(row => inPeriod(row, accountId, asOf))
  const transactions = (db.transactions || []).filter(row => inPeriod(row, accountId, asOf))
  const deposits = round(flows.filter(x => x.type === 'deposit').reduce((s, x) => s + Number(x.amount || 0), 0))
  const withdrawals = round(flows.filter(x => x.type === 'withdrawal').reduce((s, x) => s + Number(x.amount || 0), 0))
  const dividendGross = round(dividends.reduce((s, x) => s + Number(x.amount || 0), 0))
  const dividendTaxFee = round(dividends.reduce((s, x) => s + Number(x.tax || 0) + Number(x.fee || 0), 0))
  const buys = round(transactions.filter(x => x.type === 'buy').reduce((s, x) => s + Number(x.gross ?? Number(x.quantity || 0) * Number(x.price || 0)) + Number(x.fee || 0) + Number(x.tax || 0), 0))
  const sells = round(transactions.filter(x => x.type === 'sell').reduce((s, x) => s + Number(x.gross ?? Number(x.quantity || 0) * Number(x.price || 0)) - Number(x.fee || 0) - Number(x.tax || 0), 0))
  const calculatedCash = round(Number(account.initialCapital || 0) + deposits - withdrawals + dividendGross - dividendTaxFee - buys + sells)
  const ledgerCash = round(portfolio.cash)
  const cashDifference = round(ledgerCash - calculatedCash)
  const holdings = portfolio.holdings.map(position => {
    const asset = db.assets.find(x => x.id === position.assetId) || {}
    return { assetId: position.assetId, code: asset.code || '', name: asset.name || '未知標的', quantity: round(position.quantity), averageCost: round(position.averageCost), cost: round(position.cost), price: round(position.currentPrice), priceDate: position.priceDate, priceSource: position.priceSource, marketValue: round(position.marketValue), unrealizedPnl: round(position.unrealizedPnl) }
  })
  const holdingsCost = round(holdings.reduce((s, x) => s + x.cost, 0))
  const marketValue = round(holdings.reduce((s, x) => s + x.marketValue, 0))
  const totalAssets = round(ledgerCash + marketValue)
  const snapshot = (db.snapshots || []).find(x => x.accountId === accountId && String(x.date).slice(0, 10) === asOf)
  const snapshotDifference = snapshot ? round(totalAssets - Number(snapshot.totalAssets ?? snapshot.totalValue ?? 0)) : null
  const issues = []
  if (Math.abs(cashDifference) > 0.01) issues.push({ severity: 'error', message: `現金帳本與重算結果差異 NT$ ${cashDifference.toFixed(2)}。` })
  if (ledgerCash < -0.01) issues.push({ severity: 'warning', message: `帳戶現金為負數 NT$ ${ledgerCash.toFixed(2)}。` })
  if (holdings.some(x => x.quantity < 0)) issues.push({ severity: 'error', message: '發現負數持有單位。' })
  if (snapshotDifference !== null && Math.abs(snapshotDifference) > 0.01) issues.push({ severity: 'warning', message: `指定日期資產與已保存快照差異 NT$ ${snapshotDifference.toFixed(2)}。可能是保存快照後資料或價格已變動。` })
  if (portfolio.missingHistoricalPrices) issues.push({ severity: 'warning', message: `${portfolio.missingHistoricalPrices} 檔持倉缺少截至 ${asOf} 的歷史報價，市值暫以標的目前價格／淨值估算，請勿視為精確歷史估值。` })
  return {
    accountId, accountName: account.name, asOf,
    summary: { missingHistoricalPrices: portfolio.missingHistoricalPrices, initialCapital: round(account.initialCapital), deposits, withdrawals, dividendGross, dividendTaxFee, buys, sells, cash: ledgerCash, holdingsCost, marketValue, totalAssets, realizedPnl: round(portfolio.realizedPnl), unrealizedPnl: round(portfolio.unrealizedPnl), dividendIncome: round(portfolio.dividendIncome), totalPnl: round(analytics.totalPnl) },
    checks: { calculatedCash, ledgerCash, cashDifference, snapshotFound: Boolean(snapshot), snapshotDifference },
    holdings, issues
  }
}

export function buildTransactionReport(db, accountId, asOf = new Date().toISOString().slice(0, 10)) {
  const assets = new Map(db.assets.map(x => [x.id, x]))
  return (db.transactions || []).filter(x => inPeriod(x, accountId, asOf)).slice().sort((a,b) => String(a.date).localeCompare(String(b.date))).map(x => {
    const asset = assets.get(x.assetId) || {}
    const gross = Number(x.gross ?? Number(x.quantity || 0) * Number(x.price || 0))
    return { date: x.date, code: asset.code || '', name: asset.name || '', type: x.type === 'buy' ? '買進' : '賣出', quantity: Number(x.quantity || 0), price: Number(x.price || 0), gross, fee: Number(x.fee || 0), tax: Number(x.tax || 0), net: x.type === 'buy' ? gross + Number(x.fee || 0) + Number(x.tax || 0) : gross - Number(x.fee || 0) - Number(x.tax || 0), note: x.note || '' }
  })
}

export function buildDividendReport(db, accountId, asOf = new Date().toISOString().slice(0, 10)) {
  const assets = new Map(db.assets.map(x => [x.id, x]))
  return (db.dividends || []).filter(x => inPeriod(x, accountId, asOf)).slice().sort((a,b) => String(a.date).localeCompare(String(b.date))).map(x => {
    const asset = assets.get(x.assetId) || {}
    return { date: x.date, code: asset.code || '', name: asset.name || '', gross: Number(x.amount || 0), tax: Number(x.tax || 0), fee: Number(x.fee || 0), net: Number(x.amount || 0) - Number(x.tax || 0) - Number(x.fee || 0), note: x.note || '' }
  })
}

export function buildMonthlyReport(db, accountId, asOf = new Date().toISOString().slice(0, 10)) {
  const rows = new Map()
  const add = (date, key, amount) => {
    const month = String(date || '').slice(0, 7)
    if (!month || month > asOf.slice(0, 7)) return
    if (!rows.has(month)) rows.set(month, { month, buyAmount: 0, sellAmount: 0, deposits: 0, withdrawals: 0, dividends: 0, dividendNet: 0 })
    rows.get(month)[key] += amount
  }
  for (const x of db.transactions || []) if (x.accountId === accountId && x.date <= asOf) {
    const gross = Number(x.gross ?? Number(x.quantity || 0) * Number(x.price || 0))
    add(x.date, x.type === 'buy' ? 'buyAmount' : 'sellAmount', gross)
  }
  for (const x of db.cashFlows || []) if (x.accountId === accountId && x.date <= asOf) add(x.date, x.type === 'deposit' ? 'deposits' : 'withdrawals', Number(x.amount || 0))
  for (const x of db.dividends || []) if (x.accountId === accountId && x.date <= asOf) {
    add(x.date, 'dividends', Number(x.amount || 0))
    add(x.date, 'dividendNet', Number(x.amount || 0) - Number(x.tax || 0) - Number(x.fee || 0))
  }
  return [...rows.values()].sort((a,b) => a.month.localeCompare(b.month)).map(row => Object.fromEntries(Object.entries(row).map(([k,v]) => [k, typeof v === 'number' ? round(v) : v])))
}

export function toCsv(rows) {
  if (!rows?.length) return '\uFEFF'
  const columns = Object.keys(rows[0])
  const cell = value => `"${String(value ?? '').replaceAll('"', '""')}"`
  return '\uFEFF' + [columns.map(cell).join(','), ...rows.map(row => columns.map(key => cell(row[key])).join(','))].join('\r\n')
}
