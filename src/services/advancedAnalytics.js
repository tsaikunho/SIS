const dayMs = 86400000
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '').slice(0, 10))
const dateValue = value => new Date(`${String(value).slice(0, 10)}T00:00:00Z`).getTime()

export function xirr(cashflows, options = {}) {
  const flows = (cashflows || []).filter(x => validDate(x.date) && Number.isFinite(Number(x.amount)) && Number(x.amount) !== 0)
    .map(x => ({ date: String(x.date).slice(0, 10), amount: Number(x.amount) }))
    .sort((a, b) => a.date.localeCompare(b.date))
  if (flows.length < 2 || !flows.some(x => x.amount < 0) || !flows.some(x => x.amount > 0)) return null
  const start = dateValue(flows[0].date)
  if (dateValue(flows.at(-1).date) <= start) return null
  const npv = rate => flows.reduce((sum, flow) => sum + flow.amount / Math.pow(1 + rate, (dateValue(flow.date) - start) / (365.25 * dayMs)), 0)
  let low = -0.9999, high = 1, fLow = npv(low), fHigh = npv(high)
  while (fLow * fHigh > 0 && high < 1e8) { high = high * 2 + 1; fHigh = npv(high) }
  if (!Number.isFinite(fLow) || !Number.isFinite(fHigh) || fLow * fHigh > 0) return null
  for (let i = 0; i < (options.maxIterations || 200); i++) {
    const mid = (low + high) / 2, fMid = npv(mid)
    if (!Number.isFinite(fMid)) return null
    if (Math.abs(fMid) < 1e-8 || high - low < 1e-10) return mid
    if (fLow * fMid <= 0) { high = mid; fHigh = fMid } else { low = mid; fLow = fMid }
  }
  return (low + high) / 2
}

export function buildXirrAnalytics(db, accountId, asOf, totalAssets) {
  const account = (db.accounts || []).find(x => x.id === accountId)
  const initial = Number(account?.initialCapital || 0)
  const startDate = String(account?.createdAt || '').slice(0, 10)
  if (!account || !(initial > 0) || !validDate(startDate) || !validDate(asOf) || asOf <= startDate || !(Number(totalAssets) > 0)) {
    return { rate: null, reason: '缺少有效的初始資金、起始日期或期末資產資料。' }
  }
  const flows = [{ date: startDate, amount: -initial }]
  for (const row of (db.cashFlows || []).filter(x => x.accountId === accountId && x.date >= startDate && x.date <= asOf)) {
    const amount = Number(row.amount || 0)
    if (amount > 0) flows.push({ date: row.date, amount: row.type === 'deposit' ? -amount : amount })
  }
  flows.push({ date: asOf, amount: Number(totalAssets) })
  const rate = xirr(flows)
  return { rate, cashFlowCount: flows.length - 2, reason: rate === null ? '目前現金流資料無法求得有效 XIRR。' : '已納入初始資金、期間入金／出金與期末總資產；股利留在帳戶資產中，不重複列為外部現金流。' }
}

export function buildTwrAnalytics(snapshots, accountId, cashFlows = []) {
  const rows = (snapshots || []).filter(x => x.accountId === accountId && validDate(x.date) && Number(x.totalAssets ?? x.totalValue) > 0)
    .slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))
  if (rows.length < 2) return { rate: null, count: rows.length, reason: '至少需要兩筆不同日期的資產快照。' }
  const unique = rows.filter((row, i) => i === 0 || row.date !== rows[i - 1].date)
  if (unique.length < 2) return { rate: null, count: unique.length, reason: '至少需要兩個不同日期的資產快照。' }
  let growth = 1
  const periods = []
  for (let i = 1; i < unique.length; i++) {
    const previous = unique[i - 1], current = unique[i]
    const startValue = Number(previous.totalAssets ?? previous.totalValue)
    const endValue = Number(current.totalAssets ?? current.totalValue)
    const netFlow = (cashFlows || []).filter(x => x.accountId === accountId && x.date > previous.date && x.date <= current.date)
      .reduce((sum, x) => sum + (x.type === 'deposit' ? 1 : -1) * Number(x.amount || 0), 0)
    if (!(startValue > 0) || !Number.isFinite(endValue - netFlow) || endValue - netFlow < 0) {
      return { rate: null, count: unique.length, reason: '部分期間的快照或外部現金流不合理，無法計算 TWR。' }
    }
    const factor = (endValue - netFlow) / startValue
    growth *= factor
    periods.push({ startDate: previous.date, endDate: current.date, startValue, endValue, netExternalFlow: netFlow, returnRate: factor - 1 })
  }
  const hasFlows = periods.some(x => Math.abs(x.netExternalFlow) > 0)
  return { rate: growth - 1, count: unique.length, periods, startDate: unique[0].date, endDate: unique.at(-1).date, isApproximation: hasFlows, reason: hasFlows ? '已依相鄰快照調整外部入金／出金，但同一快照區間內的現金流以合計值估算，並非嚴格 TWR；假設現金流於當日收盤後發生。' : '沒有區間外部現金流，依相鄰快照連乘計算期間報酬。' }
}

export function buildPeriodPerformance(snapshots, accountId, period = 'year', cashFlows = []) {
  const rows = (snapshots || []).filter(x => x.accountId === accountId && validDate(x.date) && Number(x.totalAssets ?? x.totalValue) > 0)
    .slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const groups = new Map()
  for (const row of rows) {
    const date = String(row.date).slice(0, 10)
    const key = period === 'month' ? date.slice(0, 7) : date.slice(0, 4)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return [...groups.entries()].map(([key, items]) => {
    const first = Number(items[0].totalAssets ?? items[0].totalValue)
    const last = Number(items.at(-1).totalAssets ?? items.at(-1).totalValue)
    const netExternalFlow = (cashFlows || []).filter(x => x.accountId === accountId && x.date > items[0].date && x.date <= items.at(-1).date).reduce((sum, x) => sum + (x.type === 'deposit' ? 1 : -1) * Number(x.amount || 0), 0)
    return { period: key, startDate: items[0].date, endDate: items.at(-1).date, snapshots: items.length, startValue: first, endValue: last, netExternalFlow, returnRate: first > 0 && items.length >= 2 ? (last - netExternalFlow) / first - 1 : null }
  })
}

export function compareLumpSumWithDca(plan, quotes, feeRate = Number(plan.feeRate || 0)) {
  const rows = (quotes || []).filter(q => q.assetId === plan.assetId && q.date <= plan.endDate && Number(q.price) > 0)
    .slice().sort((a, b) => a.date.localeCompare(b.date))
  if (!rows.length) return { available: false, reason: '計畫期間內沒有有效歷史報價。' }
  // Keep this calculation independent of the UI and use the plan's scheduled dates.
  const dates = planDates(plan)
  let invested = 0, units = 0, executed = 0, firstExecutionQuote = null
  for (const date of dates) {
    const quote = rows.filter(q => q.date <= date).at(-1)
    if (!quote) continue
    if (!firstExecutionQuote) firstExecutionQuote = quote
    const amount = Number(plan.amount), fee = amount * Number(plan.feeRate || 0) / 100
    units += (amount - fee) / Number(quote.price); invested += amount; executed++
  }
  const last = rows.filter(q => q.date <= plan.endDate).at(-1), lumpFee = invested * feeRate / 100
  const lumpUnits = invested > 0 && firstExecutionQuote ? (invested - lumpFee) / Number(firstExecutionQuote.price) : 0
  const dcaValue = units * Number(last.price), lumpValue = lumpUnits * Number(last.price)
  if (!executed) return { available: false, reason: '沒有可執行的定期定額扣款日。' }
  return { available: true, invested, executed, startDate: firstExecutionQuote.date, endDate: last.date, dca: { units, marketValue: dcaValue, profit: dcaValue - invested, returnRate: dcaValue / invested - 1 }, lump: { units: lumpUnits, marketValue: lumpValue, profit: lumpValue - invested, returnRate: lumpValue / invested - 1 }, latestPrice: Number(last.price), note: '單筆投入以定期定額第一次成功扣款所使用的報價買入；定期定額依扣款日當日或之前最近報價買入。兩者使用相同實際投入本金，未納入稅務及配息。' }
}

function planDates(plan) {
  const start = new Date(`${plan.startDate}T00:00:00Z`), end = new Date(`${plan.endDate}T00:00:00Z`)
  if (!validDate(plan.startDate) || !validDate(plan.endDate) || end < start) return []
  const out = []
  if (plan.frequency === 'weekly' || plan.frequency === 'everyNDays') {
    const step = plan.frequency === 'weekly' ? 7 : Math.max(1, Number(plan.intervalDays) || 1)
    for (let d = start.getTime(); d <= end.getTime(); d += step * dayMs) out.push(new Date(d).toISOString().slice(0, 10))
  } else {
    const day = Math.max(1, Math.min(31, Number(plan.dayOfMonth) || start.getUTCDate()))
    let y = start.getUTCFullYear(), m = start.getUTCMonth()
    while (true) { const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); const date = new Date(Date.UTC(y, m, Math.min(day, lastDay))).toISOString().slice(0, 10); if (date > plan.endDate) break; if (date >= plan.startDate) out.push(date); if (++m > 11) { m = 0; y++ } }
  }
  return out
}
