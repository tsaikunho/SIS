import test from 'node:test'
import assert from 'node:assert/strict'
import {generateContributionDates,simulateHistoricalDCA,simulateFutureDCA,validateRecurringPlan} from '../src/services/recurring.js'
const base={id:'p1',name:'0050 monthly',accountId:'a1',assetId:'x1',amount:3000,frequency:'monthly',dayOfMonth:31,startDate:'2026-01-01',endDate:'2026-03-31',feeRate:0}
test('monthly schedule clamps day to last calendar day',()=>assert.deepEqual(generateContributionDates(base),['2026-01-31','2026-02-28','2026-03-31']))
test('weekly schedule generates seven-day intervals',()=>assert.deepEqual(generateContributionDates({...base,frequency:'weekly',startDate:'2026-01-01',endDate:'2026-01-15'}),['2026-01-01','2026-01-08','2026-01-15']))
test('historical simulation buys units at last known quote on or before date',()=>{const quotes=[{assetId:'x1',date:'2026-01-30',price:100},{assetId:'x1',date:'2026-02-28',price:150},{assetId:'x1',date:'2026-03-31',price:120}];const r=simulateHistoricalDCA(base,quotes);assert.equal(r.executed,3);assert.equal(r.invested,9000);assert.ok(r.units>0);assert.equal(r.latestPrice,120)})
test('historical simulation skips missing prices rather than inventing them',()=>{const r=simulateHistoricalDCA(base,[{assetId:'x1',date:'2027-01-01',price:100}]);assert.equal(r.executed,0);assert.equal(r.skipped,3)})
test('future scenario returns principal and estimated value',()=>{const r=simulateFutureDCA(base,{months:12,annualReturn:0,startPrice:100});assert.equal(r.invested,36000);assert.equal(r.marketValue,36000);assert.equal(r.returnRate,0)})
test('plan validation rejects zero contribution',()=>assert.match(validateRecurringPlan({...base,amount:0}),/投入金額/))
