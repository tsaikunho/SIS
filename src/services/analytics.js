import { calculatePortfolio } from './portfolio.js'

const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100
const dateKey = value => String(value || '').slice(0, 10)

export function buildAccountAnalytics(db, accountId, asOf = new Date().toISOString().slice(0, 10)) {
  const account = db.accounts.find(item => item.id === accountId)
  if (!account) throw new Error('找不到指定投資帳戶')
  const portfolio = calculatePortfolio(db, accountId, asOf)
  const holdings = portfolio.holdings || portfolio.positions || []
  const assetsById = new Map(db.assets.map(asset => [asset.id, asset]))
  const allocation = holdings.map(item => {
    const asset = assetsById.get(item.assetId || item.id) || item.asset || {}
    const marketValue = Number(item.marketValue ?? item.value ?? 0)
    return { assetId: asset.id || item.assetId, code: asset.code || '', name: asset.name || item.name || '未命名標的', marketValue: round2(marketValue) }
  }).filter(item => item.marketValue > 0)

  const realizedPnl = round2(Number(portfolio.realizedPnl ?? portfolio.realizedGain ?? 0))
  const unrealizedPnl = round2(Number(portfolio.unrealizedPnl ?? portfolio.unrealizedGain ?? 0))
  const cash = round2(Number(portfolio.cash ?? portfolio.availableCash ?? 0))
  const marketValue = round2(allocation.reduce((sum, item) => sum + item.marketValue, 0))
  const totalAssets = round2(cash + marketValue)
  const dividendIncome = round2(Number(portfolio.dividendIncome || 0))
  const totalPnl = round2(realizedPnl + unrealizedPnl + dividendIncome)
  const initialCapital = Number(account.initialCapital || 0)

  return { accountId, accountName: account.name, cash, marketValue, totalAssets, realizedPnl, unrealizedPnl, dividendIncome, totalPnl, returnRate: initialCapital ? totalPnl / initialCapital * 100 : 0, missingHistoricalPrices: Number(portfolio.missingHistoricalPrices || 0), allocation }
}

export function buildDashboardAnalytics(db, asOf) {
  const accounts = db.accounts.map(account => buildAccountAnalytics(db, account.id, asOf))
  const active = accounts.find(item => item.accountId === db.activeAccountId) || accounts[0] || null
  const snapshots = (db.snapshots || []).filter(item => item.accountId === (active?.accountId) && (!asOf || dateKey(item.date) <= asOf)).slice().sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)))
  const trend = snapshots.map(item => ({ date: dateKey(item.date), totalAssets: Number(item.totalAssets ?? item.totalValue ?? 0) }))
  return { active, accounts, trend }
}

export function makeSnapshot(db, accountId, asOf, analytics) {
  if (!db.snapshots) db.snapshots = []
  const snapshot = { id: `snapshot_${accountId}_${asOf}`, accountId, date: asOf, cash: analytics.cash, marketValue: analytics.marketValue, totalAssets: analytics.totalAssets, realizedPnl: analytics.realizedPnl, unrealizedPnl: analytics.unrealizedPnl }
  const index = db.snapshots.findIndex(item => item.accountId === accountId && dateKey(item.date) === asOf)
  if (index >= 0) db.snapshots.splice(index, 1, snapshot)
  else db.snapshots.push(snapshot)
  return snapshot
}

export function buildComparisonRows(db, asOf) {
  return db.accounts.map(account => {
    const stats = buildAccountAnalytics(db, account.id, asOf)
    return { ...stats, initialCapital: Number(account.initialCapital || 0) }
  })
}


export function compareAccountDates(db, accountId, fromDate, toDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fromDate || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(toDate || ''))) {
    throw new Error('請輸入有效的比較日期。')
  }
  if (fromDate > toDate) throw new Error('起始日期不可晚於結束日期。')
  const start = buildAccountAnalytics(db, accountId, fromDate)
  const end = buildAccountAnalytics(db, accountId, toDate)
  const delta = key => round2(end[key] - start[key])
  const base = start.totalAssets
  return {
    accountId, fromDate, toDate,
    start, end,
    change: {
      cash: delta('cash'), marketValue: delta('marketValue'), totalAssets: delta('totalAssets'),
      realizedPnl: delta('realizedPnl'), unrealizedPnl: delta('unrealizedPnl'),
      dividendIncome: delta('dividendIncome'), totalPnl: delta('totalPnl'),
      returnRate: base > 0 ? round2((end.totalAssets - base) / base * 100) : null
    }
  }
}

export function deleteSnapshot(db, snapshotId) {
  const index = (db.snapshots || []).findIndex(item => item.id === snapshotId)
  if (index < 0) return false
  db.snapshots.splice(index, 1)
  return true
}
