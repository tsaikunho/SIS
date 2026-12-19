const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '').slice(0, 10))

export function validateTransaction(tx) {
  if (!tx.accountId || !tx.assetId) return '請選擇帳戶與投資標的。'
  if (!validDate(tx.date)) return '請輸入有效交易日期。'
  if (!['buy', 'sell'].includes(tx.type)) return '交易類型不正確。'
  if (!(Number(tx.quantity) > 0) || !(Number(tx.price) > 0)) return '成交數量與價格必須大於 0。'
  if (Number(tx.fee || 0) < 0 || Number(tx.tax || 0) < 0) return '手續費與交易稅不可小於 0。'
  return null
}

export function validateCashFlow(flow) {
  if (!flow.accountId || !validDate(flow.date)) return '請選擇帳戶並輸入有效日期。'
  if (!['deposit', 'withdrawal'].includes(flow.type)) return '資金異動類型不正確。'
  if (!(Number(flow.amount) > 0)) return '金額必須大於 0。'
  return null
}

export function validateDividend(row) {
  if (!row.accountId || !row.assetId || !validDate(row.date)) return '請選擇帳戶、標的並輸入有效日期。'
  if (!(Number(row.amount) > 0)) return '配息金額必須大於 0。'
  if (Number(row.tax || 0) < 0 || Number(row.fee || 0) < 0) return '扣繳稅額與費用不可小於 0。'
  if (Number(row.tax || 0) + Number(row.fee || 0) > Number(row.amount)) return '扣繳稅額與費用不可超過配息總額。'
  return null
}

export function makeId(prefix = 'row') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}
