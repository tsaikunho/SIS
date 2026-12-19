const DAY = 86400000
const iso = d => new Date(d).toISOString().slice(0,10)
const parse = s => new Date(`${s}T00:00:00.000Z`)
const addDays = (s,n) => iso(parse(s).getTime()+n*DAY)
const monthDate = (year,month,day) => iso(Date.UTC(year,month,Math.min(day,new Date(Date.UTC(year,month+1,0)).getUTCDate())))

export function generateContributionDates(plan, endDate = plan.endDate) {
  if (!plan.startDate || !endDate || endDate < plan.startDate) return []
  const dates=[]; const start=parse(plan.startDate); const end=parse(endDate)
  const frequency=plan.frequency || 'monthly'
  if (frequency === 'weekly') {
    for(let d=start;d<=end;d=new Date(d.getTime()+7*DAY)) dates.push(iso(d))
  } else if (frequency === 'everyNDays') {
    const interval=Math.max(1,Math.floor(Number(plan.intervalDays)||1))
    for(let d=start;d<=end;d=new Date(d.getTime()+interval*DAY)) dates.push(iso(d))
  } else {
    const day=Math.max(1,Math.min(31,Number(plan.dayOfMonth)||start.getUTCDate()))
    let y=start.getUTCFullYear(),m=start.getUTCMonth()
    while(true){const date=monthDate(y,m,day);if(date>endDate)break;if(date>=plan.startDate)dates.push(date);m++;if(m>11){m=0;y++}}
  }
  return dates
}

function priceOnOrBefore(quotes, assetId, date) {
  const rows=quotes.filter(q=>q.assetId===assetId && q.date<=date && Number(q.price)>0).sort((a,b)=>b.date.localeCompare(a.date))
  return rows[0] ? Number(rows[0].price) : null
}

export function simulateHistoricalDCA(plan, quotes, options={}) {
  const endDate=options.endDate || plan.endDate
  const dates=generateContributionDates(plan,endDate)
  let invested=0, units=0, executed=0, skipped=0
  const records=[]
  for(const date of dates){
    const price=priceOnOrBefore(quotes||[],plan.assetId,date)
    if(!price){skipped++;records.push({date,price:null,amount:Number(plan.amount),units:0,status:'missing-price'});continue}
    const amount=Number(plan.amount),fee=amount*Number(plan.feeRate||0)/100
    const purchased=(amount-fee)/price
    invested+=amount;units+=purchased;executed++
    records.push({date,price,amount,fee,units:purchased,status:'executed'})
  }
  const latestPrice=priceOnOrBefore(quotes||[],plan.assetId,endDate)
  const marketValue=latestPrice===null?null:units*latestPrice
  return {records,invested,units,executed,skipped,averageCost:units?invested/units:0,latestPrice,marketValue,profit:marketValue===null?null:marketValue-invested,returnRate:marketValue===null||!invested?null:(marketValue-invested)/invested*100}
}

export function simulateFutureDCA(plan, options={}) {
  const horizonMonths=Math.max(1,Math.min(600,Math.floor(Number(options.months)||12)))
  const annualReturn=Number(options.annualReturn||0)/100
  const startPrice=Number(options.startPrice)
  if(!(startPrice>0)) throw new Error('請輸入大於 0 的起始價格')
  const frequency=plan.frequency||'monthly'
  const intervalDays=Math.max(1,Number(plan.intervalDays)||1)
  const periods=frequency==='weekly'?Math.ceil(horizonMonths*30.4375/7):frequency==='everyNDays'?Math.ceil(horizonMonths*30.4375/intervalDays):horizonMonths
  const monthlyRate=Math.pow(1+annualReturn,1/12)-1
  let units=0,invested=0
  const records=[]
  for(let period=0;period<periods;period++){
    const elapsedMonths=frequency==='weekly'?period*7/30.4375:frequency==='everyNDays'?period*intervalDays/30.4375:period
    const price=startPrice*Math.pow(1+monthlyRate,elapsedMonths)
    const amount=Number(plan.amount),fee=amount*Number(plan.feeRate||0)/100
    const bought=(amount-fee)/price
    units+=bought;invested+=amount
    records.push({month:period+1,elapsedMonths,price,amount,units:bought,cumulativeUnits:units,cumulativeInvested:invested,marketValue:units*price})
  }
  const finalElapsed=frequency==='weekly'?Math.max(0,periods-1)*7/30.4375:frequency==='everyNDays'?Math.max(0,periods-1)*intervalDays/30.4375:Math.max(0,periods-1)
  const finalPrice=startPrice*Math.pow(1+monthlyRate,finalElapsed)
  const marketValue=units*finalPrice
  return {records,months:horizonMonths,periods,invested,units,averageCost:units?invested/units:0,finalPrice,marketValue,profit:marketValue-invested,returnRate:invested?(marketValue-invested)/invested*100:0,annualReturn}
}

export function validateRecurringPlan(plan) {
  if(!plan.name?.trim()) return '請輸入計畫名稱'
  if(!plan.accountId || !plan.assetId) return '請選擇投資帳戶與標的'
  if(!(Number(plan.amount)>0)) return '每期投入金額必須大於 0'
  if(!plan.startDate || !plan.endDate || plan.endDate<plan.startDate) return '請確認開始與結束日期'
  if(!['monthly','weekly','everyNDays'].includes(plan.frequency)) return '扣款頻率不正確'
  return null
}
