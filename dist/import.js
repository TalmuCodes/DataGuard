// A source adapter returns the same order contract regardless of input column names.
function readCsv(text) {
  text=text.replace(/^\uFEFF/,'')
  if(text.length>2097152 || text.includes('\0')) throw Error('Use a UTF-8 CSV of up to 2 MB.')
  const rows=[]
  let row=[],field='',quoted=false,closed=false
  function push(){
    if(row.length>=100 || field.length>4096) throw Error('Use up to 100 columns and 4,096 characters per field.')
    row.push(field.trim())
    field=''
    closed=false
  }
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n'
    if(quoted){
      if(c!=='"') field+=c
      else if(text[i+1]==='"'){field+='"';i++}
      else {quoted=false;closed=true}
    } else if(c===',') push()
    else if(c==='\n'||c==='\r'){
      if(row.length||field.trim()||closed){
        push()
        if(rows.length && rows[0].length!==row.length) throw Error('Record '+(rows.length+1)+' has the wrong number of columns.')
        rows.push(row)
        if(rows.length>10001) throw Error('Use at most 10,000 data rows per file.')
      }
      if(c==='\r'&&text[i+1]==='\n') i++
      row=[];field=''
    } else if(c==='"' && !field && !closed) quoted=true
    else if(closed||c==='"') throw Error('Unexpected quote or text in record '+(rows.length+1)+'.')
    else field+=c
  }
  if(quoted) throw Error('A quoted field is missing its closing quote.')
  if(rows.length<2 || rows[0].length<3) throw Error('Include headers and at least one order with an ID, customer ID and amount.')
  const headers=rows.shift()
  if(headers.some(h=>!h||h.length>100)||new Set(headers.map(h=>h.toLowerCase())).size!==headers.length)
    throw Error('Use unique, nonempty column names up to 100 characters long.')
  return {headers,rows}
}
function mapOrders(input,columns) {
  if(columns.length!==3||new Set(columns).size!==3||columns.some(i=>!Number.isInteger(i)||!input.headers[i]))
    throw Error('Choose a different column for each field.')
  const asId=v=>/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):null
  return input.rows.map(row=>{
    const [id,customer,value]=columns.map(i=>row[i])
    // Parse decimal CAD directly into cents. The bound keeps batch sums exact.
    const parts=/^(-?)(\d{1,9})(?:\.(\d{1,2}))?$/.exec(value)
    const amount=parts?(parts[1]?-1:1)*(Number(parts[2])*100+Number((parts[3]||'').padEnd(2,'0'))):null
    return {id:asId(id),customer:asId(customer),amount,raw:[id,customer,value]}
  })
}
if(typeof module!=='undefined')module.exports={readCsv,mapOrders}
