import { makeId } from './ledger.js'

const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '').slice(0, 10))

export function validateAccount(account, accounts = [], editingId = null) {
  const name = String(account.name || '').trim()
  const capital = Number(account.initialCapital)
  if (!name) return '請輸入帳戶名稱。'
  if (!Number.isFinite(capital) || capital < 0) return '初始資金必須是大於或等於 0 的數字。'
  if (!validDate(account.createdAt)) return '請輸入有效的帳戶建立日期。'
  if (accounts.some(x => x.id !== editingId && String(x.name).trim().toLowerCase() === name.toLowerCase())) return '帳戶名稱已存在。'
  return null
}

export function createAccount(db, input) {
  const error = validateAccount(input, db.accounts)
  if (error) throw new Error(error)
  const account = { id: makeId('account'), name: String(input.name).trim(), initialCapital: Number(input.initialCapital), createdAt: input.createdAt }
  db.accounts.push(account)
  db.activeAccountId = account.id
  return account
}

export function updateAccount(db, id, input) {
  const index = db.accounts.findIndex(x => x.id === id)
  if (index < 0) throw new Error('找不到要修改的帳戶。')
  const error = validateAccount(input, db.accounts, id)
  if (error) throw new Error(error)
  db.accounts[index] = { ...db.accounts[index], name: String(input.name).trim(), initialCapital: Number(input.initialCapital), createdAt: input.createdAt }
  return db.accounts[index]
}

const linkedRows = (db, accountId) => [
  ...(db.transactions || []), ...(db.cashFlows || []), ...(db.dividends || []),
  ...(db.recurringPlans || []), ...(db.snapshots || [])
].filter(row => row.accountId === accountId)

export function deleteAccount(db, id) {
  if (db.accounts.length <= 1) throw new Error('至少必須保留一個投資帳戶。')
  if (!db.accounts.some(x => x.id === id)) throw new Error('找不到要刪除的帳戶。')
  const count = linkedRows(db, id).length
  if (count) throw new Error(`此帳戶仍有 ${count} 筆關聯資料，請先備份並處理相關紀錄。`)
  db.accounts = db.accounts.filter(x => x.id !== id)
  if (db.activeAccountId === id) db.activeAccountId = db.accounts[0].id
  return db.activeAccountId
}

export function updateAsset(db, id, input) {
  const index = db.assets.findIndex(x => x.id === id)
  if (index < 0) throw new Error('找不到要修改的投資標的。')
  const code = String(input.code || '').trim()
  const name = String(input.name || '').trim()
  const price = Number(input.price)
  if (!code || !name) throw new Error('請輸入標的代號與名稱。')
  if (!Number.isFinite(price) || price < 0) throw new Error('價格必須是大於或等於 0 的數字。')
  if (db.assets.some(x => x.id !== id && String(x.code).toLowerCase() === code.toLowerCase())) throw new Error('此標的代號已存在。')
  db.assets[index] = { ...db.assets[index], code, name, category: input.category || '其他', price, currentPrice: price, priceDate: input.priceDate || new Date().toISOString().slice(0, 10) }
  return db.assets[index]
}

export function auditAccount(db, accountId, asOf) {
  const account = db.accounts.find(x => x.id === accountId)
  if (!account) return [{ severity: 'error', message: '帳戶不存在。' }]
  const issues = []
  const ids = new Set()
  for (const row of [...db.assets, ...db.transactions, ...(db.cashFlows || []), ...(db.dividends || []), ...(db.recurringPlans || [])]) {
    if (row.id && ids.has(row.id)) issues.push({ severity: 'error', message: `發現重複資料 ID：${row.id}` })
    if (row.id) ids.add(row.id)
  }
  for (const row of (db.transactions || []).filter(x => x.accountId === accountId)) {
    if (!db.assets.some(a => a.id === row.assetId)) issues.push({ severity: 'error', message: `交易 ${row.id} 指向不存在的標的。` })
    if (!(Number(row.quantity) > 0) || !(Number(row.price) > 0)) issues.push({ severity: 'error', message: `交易 ${row.id} 的數量或價格無效。` })
  }
  for (const row of (db.dividends || []).filter(x => x.accountId === accountId)) {
    if (!db.assets.some(a => a.id === row.assetId)) issues.push({ severity: 'error', message: `配息 ${row.id} 指向不存在的標的。` })
  }
  const cash = (Number(account.initialCapital) || 0)
    + (db.cashFlows || []).filter(x => x.accountId === accountId && x.date <= asOf).reduce((s, x) => s + (x.type === 'deposit' ? 1 : -1) * Number(x.amount || 0), 0)
    + (db.dividends || []).filter(x => x.accountId === accountId && x.date <= asOf).reduce((s, x) => s + Number(x.amount || 0) - Number(x.tax || 0) - Number(x.fee || 0), 0)
    + (db.transactions || []).filter(x => x.accountId === accountId && x.date <= asOf).reduce((s, x) => {
      const gross = Number(x.gross ?? Number(x.quantity || 0) * Number(x.price || 0))
      const charges = Number(x.fee || 0) + Number(x.tax || 0)
      const type = String(x.type || '').toLowerCase();
      return s + (['buy', '申購', '買進'].includes(type) ? -gross - charges : ['sell', '贖回', '賣出'].includes(type) ? gross - charges : 0)
    }, 0)
  if (cash < -0.005) issues.push({ severity: 'warning', message: `依帳本推算的現金餘額為負數：NT$ ${cash.toFixed(2)}。請檢查交易與資金異動日期。` })
  return issues
}
