export const STORAGE_KEY = 'smartInvestmentSimulator_v020'
export const LEGACY_STORAGE_KEY = 'smartInvestmentSimulator_v01'

export function createEmptyDatabase() {
  return { schemaVersion: '0.2.9', version: '0.2.9', activeAccountId: 'account_default', accounts: [{ id: 'account_default', name: '我的投資帳戶', initialCapital: 1000000, createdAt: new Date().toISOString().slice(0, 10) }], assets: [], transactions: [], quotes: [], snapshots: [], recurringPlans: [], cashFlows: [], dividends: [], migratedFrom: null }
}

export function migrateLegacyData(oldData) {
  if (!oldData || !Array.isArray(oldData.accounts) || !Array.isArray(oldData.assets) || !Array.isArray(oldData.transactions)) throw new Error('舊版資料格式不正確')
  return { ...oldData, schemaVersion: '0.2.9', version: '0.2.9', quotes: Array.isArray(oldData.quotes) ? oldData.quotes : [], snapshots: Array.isArray(oldData.snapshots) ? oldData.snapshots : [], recurringPlans: Array.isArray(oldData.recurringPlans) ? oldData.recurringPlans : [], cashFlows: Array.isArray(oldData.cashFlows) ? oldData.cashFlows : [], dividends: Array.isArray(oldData.dividends) ? oldData.dividends : [], migratedFrom: oldData.version || '0.1.x' }
}

export function loadDatabase(storage = localStorage) {
  const current = storage.getItem(STORAGE_KEY)
  if (current) {
    const parsed = JSON.parse(current)
    parsed.snapshots ||= []; parsed.recurringPlans ||= []; parsed.quotes ||= []; parsed.cashFlows ||= []; parsed.dividends ||= []
    parsed.schemaVersion = '0.2.9'; parsed.version = '0.2.9'
    return parsed
  }
  const legacy = storage.getItem(LEGACY_STORAGE_KEY)
  if (legacy) {
    const migrated = migrateLegacyData(JSON.parse(legacy))
    storage.setItem(STORAGE_KEY, JSON.stringify(migrated))
    return migrated
  }
  const fresh = createEmptyDatabase()
  storage.setItem(STORAGE_KEY, JSON.stringify(fresh))
  return fresh
}

export function saveDatabase(db, storage = localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(db))
}
