function historicalPrice(db, asset, assetId, asOf) {
  const quotes = (db.quotes || [])
    .filter(row => row.assetId === assetId && String(row.date || '').slice(0, 10) <= asOf && Number(row.price) > 0)
    .slice()
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
  if (quotes.length) return { price: Number(quotes[0].price), priceDate: String(quotes[0].date).slice(0, 10), priceSource: 'historical' }
  const fallback = Number(asset.currentPrice ?? asset.price ?? asset.latestPrice ?? 0)
  return { price: fallback, priceDate: null, priceSource: fallback > 0 ? 'current-fallback' : 'missing' }
}

export function calculatePortfolio(db, accountId, asOf = new Date().toISOString().slice(0, 10)) {
  const account = db.accounts.find(item => item.id === accountId)
  if (!account) throw new Error('找不到投資帳戶')
  const assets = new Map(db.assets.map(asset => [asset.id, asset]))
  const transactions = db.transactions.filter(item => item.accountId === accountId && item.date <= asOf).slice().sort((a,b) => String(a.date).localeCompare(String(b.date)))
  const positions = new Map()
  let cash = Number(account.initialCapital || 0)
  let realizedPnl = 0
  let dividendIncome = 0

  for (const flow of (db.cashFlows || []).filter(x => x.accountId === accountId && x.date <= asOf)) {
    const amount = Number(flow.amount || 0)
    cash += flow.type === 'deposit' ? amount : -amount
  }
  for (const dividend of (db.dividends || []).filter(x => x.accountId === accountId && x.date <= asOf)) {
    const netDividend = Math.max(0, Number(dividend.amount || 0) - Number(dividend.tax || 0) - Number(dividend.fee || 0))
    cash += netDividend
    dividendIncome += netDividend
  }

  for (const tx of transactions) {
    const qty = Number(tx.quantity || 0)
    const gross = Number(tx.gross ?? qty * Number(tx.price || 0))
    const fee = Number(tx.fee || 0)
    const tax = Number(tx.tax || 0)
    const type = String(tx.type || '').toLowerCase()
    const isBuy = ['buy','申購','買進'].includes(type)
    const isSell = ['sell','贖回','賣出'].includes(type)
    const pos = positions.get(tx.assetId) || { quantity: 0, cost: 0 }
    if (isBuy) {
      cash -= gross + fee + tax
      pos.quantity += qty
      pos.cost += gross + fee + tax
    } else if (isSell) {
      if (pos.quantity <= 0 || qty > pos.quantity + 1e-8) continue
      const avgCost = pos.cost / pos.quantity
      const disposedCost = avgCost * qty
      cash += gross - fee - tax
      realizedPnl += gross - fee - tax - disposedCost
      pos.quantity -= qty
      pos.cost -= disposedCost
    }
    positions.set(tx.assetId, pos)
  }

  const holdings = []
  let unrealizedPnl = 0
  for (const [assetId, pos] of positions) {
    if (pos.quantity <= 1e-8) continue
    const asset = assets.get(assetId) || {}
    const quote = historicalPrice(db, asset, assetId, asOf)
    const marketValue = pos.quantity * quote.price
    const pnl = marketValue - pos.cost
    unrealizedPnl += pnl
    holdings.push({ assetId, quantity: pos.quantity, cost: pos.cost, averageCost: pos.cost / pos.quantity, currentPrice: quote.price, priceDate: quote.priceDate, priceSource: quote.priceSource, marketValue, unrealizedPnl: pnl })
  }
  return { cash, holdings, marketValue: holdings.reduce((sum, item) => sum + item.marketValue, 0), realizedPnl, unrealizedPnl, dividendIncome, missingHistoricalPrices: holdings.filter(item => item.priceSource !== 'historical').length }
}
