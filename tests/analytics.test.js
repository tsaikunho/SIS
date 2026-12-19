import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAccountAnalytics, makeSnapshot, buildComparisonRows } from '../src/services/analytics.js'
const db = { activeAccountId:'a1', accounts:[{id:'a1',name:'帳戶A',initialCapital:100000},{id:'a2',name:'帳戶B',initialCapital:50000}], assets:[{id:'x1',code:'0050',name:'元大台灣50',price:120}], transactions:[], snapshots:[] }
test('buildAccountAnalytics returns cash and empty holdings safely',()=>{const result=buildAccountAnalytics(db,'a1','2026-12-17');assert.equal(result.cash,100000);assert.equal(result.totalAssets,100000);assert.equal(result.allocation.length,0)})
test('makeSnapshot stores and replaces same-day snapshot',()=>{const stats=buildAccountAnalytics(db,'a1','2026-12-17');makeSnapshot(db,'a1','2026-12-17',stats);makeSnapshot(db,'a1','2026-12-17',stats);assert.equal(db.snapshots.length,1);assert.equal(db.snapshots[0].totalAssets,100000)})
test('buildComparisonRows includes all accounts',()=>{assert.equal(buildComparisonRows(db,'2026-12-17').length,2)})
