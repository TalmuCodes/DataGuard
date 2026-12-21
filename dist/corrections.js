// Corrections are overlays. Raw inputs stay unchanged and each batch has its own undo stack.
function createCorrections({scan, sample, mapOrders}) {
  const sessions = new WeakMap()
  const key = (source, index) => source.rows ? 0 : index
  function history(source, index) {
    return sessions.get(source)?.get(key(source,index)) || []
  }
  function rows(source, index, dirty=true) {
    const original = source.rows || sample(index,index!==13 || dirty)
    const output = original.slice()
    for(const entry of history(source,index)) output[entry.row-1]=entry.after
    return output
  }
  function preview(source,index,dirty,row,fields) {
    const input=rows(source,index,dirty)
    const result=scan(input,source.rules)
    const issue=result.issues.find(x=>x.row===row)
    if(!issue) throw Error('This order is no longer in quarantine.')
    const values=fields.map(s=>s.trim())
    const [after]=mapOrders({headers:['id','customer','amount'],rows:[values]},[0,1,2])
    const before=input[row-1]
    const editable=editableFields(issue)
    const keys=['id','customer','amount']
    const messages=[]
    if(keys.some((k,i)=>!editable[i] && before[k]!==after[k])) messages.push('Only failed fields can be edited.')
    if(!after.id) messages.push('Enter a positive whole number for the order ID.')
    else if(after.id!==before.id){
      const match=input.findIndex((r,i)=>i!==row-1&&r.id===after.id)
      if(match>=0) messages.push('Order ID already appears on row '+(match+1)+'.')
    }else if(issue.errors.includes('Duplicate order')) messages.push('Verify a distinct order ID or leave this row in quarantine.')
    const p=source.rules||{minCustomer:1,maxCustomer:100,minCents:0,maxCents:null}
    if(!after.customer||after.customer<p.minCustomer||after.customer>p.maxCustomer)
      messages.push('Customer ID must be a whole number from '+p.minCustomer+' to '+p.maxCustomer+'.')
    if(after.amount===null||after.amount<0) messages.push('Enter a nonnegative CAD amount with at most two decimal places and nine digits before the decimal.')
    else if(after.amount<p.minCents||(p.maxCents!==null&&after.amount>p.maxCents))
      messages.push('Enter an amount within the active range of '+(p.minCents/100).toFixed(2)+' to '+((p.maxCents??99999999999)/100).toFixed(2)+' CAD.')
    if(messages.length) return {messages}
    input[row-1]=after
    const next=scan(input,source.rules)
    if(next.issues.length!==result.issues.length-1||next.issues.some(x=>x.row===row))
      return {messages:['The corrected row must pass every check without creating another error.']}
    return {messages:[],row,before,after,result,next}
  }
  function apply(source,index,dirty,row,fields) {
    const check=preview(source,index,dirty,row,fields)
    if(check.messages.length) throw Error(check.messages.join(' '))
    if(!sessions.has(source)) sessions.set(source,new Map())
    const bucket=sessions.get(source)
    const k=key(source,index)
    if(!bucket.has(k))bucket.set(k,[])
    bucket.get(k).push({row,before:check.before,after:check.after,rules:source.rules})
  }
  function exportEdits(source) {
    return Array.from(sessions.get(source)||[]).flatMap(([batch,entries])=>
      entries.map(entry=>({batch,row:entry.row,fields:entry.after.raw,rules:entry.rules})))
  }
  function restoreEdits(source,entries,dirty){
    // Validate only once per batch on load, even for large histories.
    const buckets=new Map()
    for(const entry of entries){
      const {batch,row,fields}=entry
      if(!Number.isInteger(batch)||batch<0||batch>(source.rows?0:13))throw Error('Invalid batch')
      if(!buckets.has(batch)){
        const original=rows(source,batch,dirty)
        // Only invalid IDs and later duplicates can change.
        const first=new Map()
        original.forEach((r,i)=>{if(r.id>0&&!first.has(r.id))first.set(r.id,i+1)})
        buckets.set(batch,{original,first,stack:[]})
      }
      const b=buckets.get(batch)
      const before=b.original[row-1]
      if(!Number.isInteger(row)||!before)throw Error('Invalid edit')
      const errors=scan([before],entry.rules).issues[0]?.errors||[]
      if(before.id>0&&b.first.get(before.id)!==row)errors.push('Duplicate order')
      if(!errors.length)throw Error('Invalid edit')
      const [after]=mapOrders({headers:['id','customer','amount'],rows:[fields]},[0,1,2])
      const allowed=editableFields({errors})
      if(['id','customer','amount'].some((k,i)=>!allowed[i]&&after[k]!==before[k]))throw Error('Invalid field')
      if(scan([after],entry.rules).issues.length||(b.first.has(after.id)&&b.first.get(after.id)!==row))
        throw Error('Invalid scan')
      b.first.set(after.id,row)
      b.stack.push({row,before,after,rules:entry.rules})
      b.original[row-1]=after
    }
    sessions.set(source,new Map(Array.from(buckets,([batch,b])=>[batch,b.stack])))
  }
  return {rows,preview,apply,exportEdits,restoreEdits,
    count:(source,index)=>history(source,index).length,
    last:(source,index)=>history(source,index).at(-1),
    undo:(source,index)=>history(source,index).pop(),
    reset:(source,index)=>sessions.get(source)?.delete(key(source,index))}
}
function editableFields(issue) {
  return [
    issue.errors.includes('Duplicate order')||issue.errors.includes('Invalid order ID'),
    issue.errors.includes('Unknown customer'),
    issue.errors.includes('Invalid amount')
  ]
}
if(typeof module!=='undefined') module.exports={createCorrections}
