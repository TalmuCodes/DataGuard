function sample(batch, broken=true){
 const rows=Array.from({length:500},(_,i)=>({id:batch*500+i+10001,customer:1+i%100,amount:1000+(i*371+batch*83)%17000}))
 if(broken){
  for(let i=0;i<[2,4,3,5,2,1,3,4,6,4,2,3,5,12][batch];i++){
   let n=i*37+1
   if(i%3===0) rows[n].id=rows[n-1].id
   if(i%3===1) rows[n].customer=null
   if(i%3===2) rows[n].amount*=-1
  }
 }
 return rows
}
function defaultRules(){
 return {minCustomer:1,maxCustomer:100,minCents:0,maxCents:null}
}
function checkedRules(policy=defaultRules()){
 const {minCustomer,maxCustomer,minCents,maxCents}=policy
 if(![minCustomer,maxCustomer].every(Number.isSafeInteger)||minCustomer<1||minCustomer>maxCustomer)
   throw Error('Use positive whole customer IDs. The maximum must be at least the minimum.')
 if(!Number.isSafeInteger(minCents)||minCents<0||minCents>99999999999||
    (maxCents!==null&&(!Number.isSafeInteger(maxCents)||maxCents<minCents||maxCents>99999999999)))
   throw Error('Use nonnegative amounts up to 999,999,999.99 CAD. The maximum must be at least the minimum.')
 return {minCustomer,maxCustomer,minCents,maxCents}
}
function scan(rows,policy){
 const {minCustomer,maxCustomer,minCents,maxCents}=checkedRules(policy)
 const seen=new Map(), issues=[],clean=[]
 rows.forEach((r,i)=>{
 const errors=[]
 if(!Number.isSafeInteger(r.id)||r.id<=0)errors.push('Invalid order ID')
 else if(seen.has(r.id))errors.push('Duplicate order')
 else seen.set(r.id,i+1)
 if(!Number.isSafeInteger(r.customer)||r.customer<minCustomer||r.customer>maxCustomer)errors.push('Unknown customer')
 if(!Number.isSafeInteger(r.amount)||r.amount<minCents||(maxCents!==null&&r.amount>maxCents))errors.push('Invalid amount')
 if(errors.length)issues.push({...r,row:i+1,firstRow:seen.get(r.id),errors})
 else clean.push(r)
 })
 return {issues,clean}
}
if(typeof module!=='undefined')module.exports={sample,scan,defaultRules,checkedRules}
