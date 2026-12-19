function parseCsvLine(line, delimiter = ',') {
  const cells = []; let value = '', quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"' && quoted && line[i + 1] === '"') { value += '"'; i++ }
    else if (ch === '"') quoted = !quoted
    else if (ch === delimiter && !quoted) { cells.push(value.trim()); value = '' }
    else value += ch
  }
  cells.push(value.trim()); return cells
}

export function parseQuoteCsv(text, assets = []) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim())
  if (lines.length < 2) throw new Error('CSV 至少需要標題列與一筆資料。')
  const delimiter = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ','
  const headers = parseCsvLine(lines[0], delimiter).map(x => x.toLowerCase().replace(/[\s_-]/g, ''))
  const find = names => headers.findIndex(h => names.includes(h))
  const dateIndex = find(['date', '日期', '報價日期'])
  const idIndex = find(['assetid', '標的id'])
  const codeIndex = find(['assetcode', 'code', 'ticker', '代號', '股票代號'])
  const nameIndex = find(['assetname', 'name', '標的名稱', '名稱'])
  const priceIndex = find(['price', 'close', 'nav', '淨值', '價格', '收盤價'])
  if (dateIndex < 0 || priceIndex < 0 || (idIndex < 0 && codeIndex < 0 && nameIndex < 0)) throw new Error('CSV 欄位需包含 date、price，以及 assetId／code／name 其中一項。')
  const rows = [], errors = []
  lines.slice(1).forEach((line, i) => {
    const cells = parseCsvLine(line, delimiter), date = cells[dateIndex], price = Number(String(cells[priceIndex] || '').replace(/,/g, ''))
    const token = cells[idIndex >= 0 ? idIndex : codeIndex >= 0 ? codeIndex : nameIndex]
    const asset = assets.find(a => a.id === token || a.code === token || a.name === token)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !(price > 0) || !asset) { errors.push({ line: i + 2, reason: '日期、價格或標的無效／無法對應' }); return }
    rows.push({ id: `q_${asset.id}_${date}`, assetId: asset.id, date, price })
  })
  return { rows, errors }
}

export function mergeQuoteRows(existing, incoming) {
  const map = new Map((existing || []).map(row => [`${row.assetId}|${row.date}`, row]))
  for (const row of incoming || []) map.set(`${row.assetId}|${row.date}`, row)
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date) || a.assetId.localeCompare(b.assetId))
}
