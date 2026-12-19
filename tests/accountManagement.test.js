import test from 'node:test'
import assert from 'node:assert/strict'
import { createAccount, updateAccount, deleteAccount, updateAsset, auditAccount, validateAccount } from '../src/services/accountManagement.js'

const base = () => ({ activeAccountId:'a1', accounts:[{id:'a1',name:'主帳戶',initialCapital:100000,createdAt:'2026-01-01'},{id:'a2',name:'退休帳戶',initialCapital:50000,createdAt:'2026-01-02'}], assets:[{id:'s1',code:'0050',name:'台灣50',category:'ETF',price:100}], transactions:[],cashFlows:[],dividends:[],recurringPlans:[],snapshots:[] })
test('帳戶驗證會拒絕重複名稱與負初始資金',()=>{const db=base();assert.ok(validateAccount({name:'主帳戶',initialCapital:0,createdAt:'2026-01-01'},db.accounts).includes('已存在'));assert.ok(validateAccount({name:'新帳戶',initialCapital:-1,createdAt:'2026-01-01'},db.accounts).includes('大於或等於 0'))})
test('新增帳戶並設為目前帳戶',()=>{const db=base();const a=createAccount(db,{name:'海外帳戶',initialCapital:20000,createdAt:'2026-02-01'});assert.equal(db.activeAccountId,a.id);assert.equal(db.accounts.length,3)})
test('修改帳戶資料',()=>{const db=base();updateAccount(db,'a1',{name:'長期投資',initialCapital:120000,createdAt:'2026-01-01'});assert.equal(db.accounts[0].name,'長期投資');assert.equal(db.accounts[0].initialCapital,120000)})
test('有關聯紀錄的帳戶不可刪除，最後一個帳戶不可刪除',()=>{const db=base();db.cashFlows.push({id:'f1',accountId:'a1'});assert.throws(()=>deleteAccount(db,'a1'),/關聯資料/);db.cashFlows=[];deleteAccount(db,'a1');assert.throws(()=>deleteAccount(db,'a2'),/至少必須保留/)})
test('修改標的代號、名稱、類型與價格',()=>{const db=base();updateAsset(db,'s1',{code:'0056',name:'高股息ETF',category:'ETF',price:40,priceDate:'2026-03-01'});assert.equal(db.assets[0].code,'0056');assert.equal(db.assets[0].currentPrice,40)})
test('標的代號不可重複且價格不可為負',()=>{const db=base();db.assets.push({id:'s2',code:'00878',name:'國泰'});assert.throws(()=>updateAsset(db,'s1',{code:'00878',name:'X',price:10}),/已存在/);assert.throws(()=>updateAsset(db,'s1',{code:'0050',name:'X',price:-1}),/價格/)})
test('帳戶稽核可偵測孤兒標的參照與負現金',()=>{const db=base();db.transactions.push({id:'t1',accountId:'a1',assetId:'missing',type:'buy',date:'2026-01-02',quantity:1,price:200000});const issues=auditAccount(db,'a1','2026-12-01');assert.ok(issues.some(x=>x.message.includes('不存在的標的')));assert.ok(issues.some(x=>x.message.includes('負數')))})
test('乾淨帳戶稽核不產生錯誤',()=>{const db=base();assert.deepEqual(auditAccount(db,'a1','2026-12-01'),[])})
