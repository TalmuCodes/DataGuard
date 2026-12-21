const corrections=createCorrections({scan,sample,mapOrders})
const fieldNames=['Order ID','Customer ID','Amount (CAD)']
const rowValues=r=>r.raw||[String(r.id),String(r.customer??''),(r.amount/100).toFixed(2)]
const activeSource=()=>workspace.sources[workspace.active]
function historyButton(source,index){
  const entry=corrections.last(source,index)
  if(!entry)return ''
  const n=corrections.count(source,index)
  return `<div class="historyBar"><span>${icon(0)} ${n} correction${n===1?'':'s'}</span><button onclick="undoCorrection()">${icon(4,15)} Undo row ${entry.row}</button></div>`
}
function resetDemo(simulate) {
  const source=activeSource()
  if(corrections.count(source,13) && !confirm('Replacing batch 14 will clear its corrections. Continue?')) return
  corrections.reset(source,13)
  dirty=simulate
  pick(13,'','scan')
  scrollTo(0,0)
}
function openCorrection(row){
  const source=activeSource()
  const input=corrections.rows(source,batch,dirty)
  const issue=scan(input,source.rules).issues.find(item=>item.row===row)
  if(!issue)return
  const fields=rowValues(issue)
  const editable=editableFields(issue)
  const twin=issue.errors.includes('Duplicate order')?input[issue.firstRow-1]:null
  const original=source.rows?null:rowValues(sample(batch,false)[row-1])
  const cleanExample=original&&editable.some((ok,i)=>ok&&original[i]!==fields[i])?original:null
  const dialog=document.getElementById('correctionDialog')
  dialog.innerHTML=`
    <div class=row><small>QUARANTINE　/　ROW ${row}</small><button type=button aria-label="Close correction" onclick="this.closest('dialog').close()">×</button></div>
    <h2>Review correction</h2>
    <p>${esc(source.name)} · ${issue.errors.join(' · ')}</p>
    ${twin?`<div class=compareBlock><strong>Same order ID as row ${issue.firstRow}</strong>
      <div class=scroll><table><thead><tr><th>Row</th><th>Customer</th><th>CAD</th></tr></thead><tbody>
      ${[[issue.firstRow,rowValues(twin)],[row,fields]].map(([i,v])=>`<tr><td>${i}</td><td>${esc(v[1]||'Missing')}</td><td>${esc(v[2]||'Missing')}</td></tr>`).join('')}
      </tbody></table></div><p>Only change the ID if these are separate orders. Keep a repeated transaction quarantined.</p></div>`:''}
    <form id=correctionForm>
      ${fields.map((value,i)=>editable[i]?`<label class=repairField><span>${fieldNames[i]}<small>Current value · ${esc(value||'Missing')}</small></span>
        <input name="field${i}" value="${esc(value)}" autocomplete="off" maxlength="4096" inputmode="${i===2?'decimal':'numeric'}" aria-label="${fieldNames[i]}"></label>`:'').join('')}
      ${cleanExample?`<button type=button id=restoreDemo>Use original demo value (${esc(cleanExample[editable.indexOf(true)])})</button>`:''}
      <div id=checkPreview role=status aria-live=polite></div>
      <small>${source.persist?'Corrections are saved in '+storeMode.label+'.':'Temporary corrections clear on refresh.'} The original stays unchanged.</small>
      <div class="row reviewActions"><button type=button onclick="this.closest('dialog').close()">Keep quarantined</button><button id=commitFix class=primary disabled>Apply &amp; rescan</button></div>
    </form>`
  const form=dialog.querySelector('form')
  const button=form.querySelector('#commitFix')
  const preview=form.querySelector('#checkPreview')
  const read=()=>fields.map((old,i)=>editable[i]?form.elements['field'+i].value:old)
  function update(){
    const check=corrections.preview(source,batch,dirty,row,read())
    button.disabled=!!check.messages.length
    preview.className=button.disabled?'unresolved':'valid'
    if(button.disabled){
      preview.innerHTML=check.messages.map(m=>'<div>'+esc(m)+'</div>').join('')
      return
    }
    const before=summarize(check.result), next=summarize(check.next)
    preview.innerHTML='<strong>Preview · Row '+row+' passes all checks</strong>'+
      [2,0,3].map(i=>`<div class=row><span>${metricNames[i]}</span><b>${formatMetric(i,before[i])} → ${formatMetric(i,next[i])}</b></div>`).join('')
  }
  if(cleanExample) form.querySelector('#restoreDemo').onclick=()=>{
    cleanExample.forEach((v,i)=>{if(editable[i])form.elements['field'+i].value=v})
    update()
  }
  form.oninput=update
  form.onsubmit=e=>{
    e.preventDefault()
    if(button.disabled)return
    try{corrections.apply(source,batch,dirty,row,read())}
    catch(error){preview.textContent=error.message;button.disabled=true;return}
    dialog.close()
    afterReview('corrected',row)
  }
  update()
  dialog.showModal()
  form.querySelector('input').focus()
}
function afterReview(kind,row) {
  const issues=scan(corrections.rows(activeSource(),batch,dirty),activeSource().rules).issues
  const matches=issues.filter(x=>!filter||x.errors.includes(filter))
  if(!matches.length) filter=''
  const list=filter?matches:issues
  selected=list.findIndex(r=>r.row>=row)
  if(selected<0) selected=0
  offset=Math.floor(selected/50)*50
  render({kind,row})
  scrollTo(0,0)
}
function undoCorrection(){
  const entry=corrections.undo(activeSource(),batch)
  if(!entry)return
  filter=''
  afterReview('undo',entry.row)
}
