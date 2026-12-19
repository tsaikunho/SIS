import test from 'node:test'
import assert from 'node:assert/strict'
import {loadDatabase,STORAGE_KEY,LEGACY_STORAGE_KEY} from '../src/services/storage.js'
function mockStorage(seed={}){const data=new Map(Object.entries(seed));return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,v),data}}
test('upgrades V0.2.2 database in place and initializes V0.2.9 ledger data',()=>{const old={schemaVersion:'0.2.2',activeAccountId:'a',accounts:[{id:'a'}],assets:[],transactions:[],snapshots:[]};const storage=mockStorage({[STORAGE_KEY]:JSON.stringify(old)});const db=loadDatabase(storage);assert.equal(db.schemaVersion,'0.2.9');assert.deepEqual(db.recurringPlans,[]);assert.deepEqual(db.quotes,[]);assert.deepEqual(db.cashFlows,[]);assert.deepEqual(db.dividends,[])})
test('legacy migration keeps legacy key and creates new schema',()=>{const legacy={version:'0.1.2',activeAccountId:'a',accounts:[{id:'a'}],assets:[],transactions:[]};const storage=mockStorage({[LEGACY_STORAGE_KEY]:JSON.stringify(legacy)});const db=loadDatabase(storage);assert.equal(db.schemaVersion,'0.2.9');assert.ok(storage.getItem(LEGACY_STORAGE_KEY));assert.ok(storage.getItem(STORAGE_KEY))})
