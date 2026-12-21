// Keep files in this tab. A future API adapter can replace this workspace store.
const workspace=createWorkspace()
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
let sourceLayout=0,focusSource=0,staged=null,offset=0
const sampleFile='order_id,customer_id,amount\n1001,7,45.20\n1002,15,86.30\n1003,2,32.10\n1001,7,45.20\n1004,,69.80\n1005,21,-15.50\n1006,39,81.00\n1007,90,23.00\n1008,101,18.25\n1009,1,72.01'
function openSource(id,dest=0,event='open'){
  workspace.select(id);focusSource=id
  view=dest;pick(13,"",event);scrollTo(0,0)
}
function setSourceLayout(i){sourceLayout=i;render()}
function metrics(s){
  const rows=corrections.rows(s,13,dirty)
  const result=scan(rows,s.rules)
  const errors=result.issues.length
  return {total:rows.length,errors,rate:(100*result.clean.length/rows.length).toFixed(1)}
}
function sourceIcon(s){
  return '<div class="srcIcon '+(s.rows?'csv':'')+'">'+icon(s.rows?11:6,23)+'</div>'
}
function status(m){
  return m.errors?'<span class="flag">'+m.errors+' flagged</span>':'<span class="flag ok">Passed</span>'
}
function inspectSource(i){focusSource=i;setSourceLayout(2)}
function displaySource(s,i,m){
  return `<article class=card><div class=row>${sourceIcon(s)}${status(m)}</div>
    <h2>${esc(s.name)}</h2><small>${s.type} · ${s.rows?(s.persist?storeMode.label:'Session only'):'Batch 14'}</small>
    <div class="row stats"><span>${m.total.toLocaleString()} orders</span><b>${m.rate}% pass</b></div>
    <div class=meter><div style="width:${m.rate}%"></div></div>
    <div class=row><button class=quiet onclick="inspectSource(${i})">Details</button><button onclick="openSource(${i})">View scan ${icon(9,15)}</button></div></article>`
}
function sourcesPage(){
  const items=workspace.sources
  const stats=items.map(metrics)
  const selectedSource=items[focusSource],m=stats[focusSource]
  const uploader=`<button class=drop onclick="fileInput.click()" ondragover="event.preventDefault()" ondrop="event.preventDefault();loadFile(event.dataTransfer.files[0])">${icon(12,28)}<b>Drop an orders CSV here</b><small>or browse files · 2 MB max</small></button>`
  const cards=`<div class=cards>${items.map((s,i)=>displaySource(s,i,stats[i])).join('')}${uploader}</div>`
  const list=`<article class=queue><div class=row><h2>Source inventory</h2><small>${items.length} sources</small></div><div class=scroll><table><thead><tr><th>Source</th><th>Type</th><th>Orders</th><th>Pass rate</th><th>Current status</th><th></th></tr></thead><tbody>${items.map((s,i)=>`<tr onclick="openSource(${i})"><td><button class=filename>${sourceIcon(s)}${esc(s.name)}</button></td><td>${s.type}</td><td>${stats[i].total}</td><td>${stats[i].rate}%</td><td>${status(stats[i])}</td><td><button onclick="event.stopPropagation();inspectSource(${i})">Details ${icon(9)}</button></td></tr>`).join('')}</tbody></table></div></article>${uploader}`
  const detail=`<section class=splitPane><article class=chooser><h2>Sources</h2>${items.map((s,i)=>`<button class="${i===focusSource?'chosen':''}" onclick="inspectSource(${i})">${sourceIcon(s)}<span>${esc(s.name)}<small>${s.type} · ${stats[i].total} orders</small></span></button>`).join('')}${uploader}</article>
    <article class=sourceDetail><div class=row><h2>${esc(selectedSource.name)}</h2>${status(m)}</div><p>${selectedSource.rows?(selectedSource.persist?storeMode.label:'Temporary CSV'):'Simulator · latest batch'}</p>
    <div class="row stats"><span>${m.total} orders</span><b>${m.rate}% pass</b></div><div class=meter><div style="width:${m.rate}%"></div></div>
    <h2>Column mapping</h2>${['Order ID','Customer ID','Amount'].map((k,i)=>`<div class="row field"><small>${k}</small><code>${esc(selectedSource.fields?.[i]||['id','customer','amount (cents)'][i])}</code></div>`).join('')}
    <div class="row actions"><button class=primary onclick="openSource(focusSource)">View scan ${icon(9)}</button>${focusSource?'<button onclick="removeFile()">Remove source</button>':''}</div></article></section>`
  return `<div class="page sources"><div class=row><div><h1>Data sources</h1><p>CSV imports are temporary unless you choose to save them.</p></div><button class=primary onclick="fileInput.click()">${icon(10)} Import CSV</button></div>
    <div class="row tools"><nav aria-label="Source layouts">${['Cards','Table','Inspector'].map((d,i)=>`<button aria-pressed="${i===sourceLayout}" class="${i===sourceLayout?'on':''}" onclick="setSourceLayout(${i})">${d}</button>`).join('')}</nav>
    <div class=flex><button onclick="tryExample()">Try sample CSV</button><a class=quiet href="orders-example.csv" download>Download sample</a></div></div>
    ${[cards,list,detail][sourceLayout]}
    ${document.documentElement.dataset.backend==='sqlite'?'<p><a href="/docs" target=_blank rel=noopener>API documentation</a></p>':document.documentElement.dataset.distribution?'':'<p><a download href="DataGuard-Local.zip">Download local app and source code</a></p>'}
    <details><summary>CSV format and validation rules</summary><p>Import a UTF-8, comma-separated file with headers and up to 10,000 rows. Map any three distinct columns. Order IDs must be positive integers and unique. Customer IDs default to 1–100. Change ID and amount limits in Validation rules after import. Amounts are CAD, from 0 to 999,999,999.99 with up to two decimal places. Use plain numbers without currency symbols. Leading zeroes on IDs are ignored.</p></details>
    <input id=fileInput type=file accept=".csv,text/csv" hidden onchange="loadFile(this.files[0]);this.value=''"></div>`
}
function removeFile(){
  if(focusSource===0||!confirm('Remove this source, its saved data and its history? Your original file will stay unchanged.'))return
  const removed=workspace.sources[focusSource]
  if(watch?.source===removed)stopWatch(false)
  if(lastDisplay?.source===removed) lastDisplay=null
  timeline=timeline.filter(r=>r.uid!==removed.uid)
  if(historyFilter===removed.uid) historyFilter='all'
  workspace.remove(focusSource)
  focusSource=workspace.active
  pick(13)
  if(removed.persist)saveWorkspace()
  showOutcome('Source removed',removed.name+' was removed from this tab.','run')
  scrollTo(0,0)
}
function tryExample(){stage('orders-example.csv',sampleFile)}
async function loadFile(file){
  if(!file)return
  try{
    if(file.size>2097152)throw Error('Choose a CSV no larger than 2 MB.')
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    stage(file.name,text)
  }catch(e){showError(e.message)}
}
function showError(message){
  modal.innerHTML=`<h2>Couldn’t import file</h2><p role=alert>${esc(message)}</p><div class=row><button onclick="modal.close()">Close</button><button class=primary onclick="modal.close();document.getElementById('fileInput').click()">Choose another CSV</button></div>`
  modal.showModal()
}
function stage(name,text){
  try{
    const input=readCsv(text)
    staged={name,input}
    const keys=[['orderid','id','order'],['customerid','customer','buyerid'],['amount','price','total','amountcad']]
    modal.innerHTML=`<div class=row><h2>Map order columns</h2><button aria-label="Close" onclick="modal.close()">×</button></div><p>${esc(name)} · ${input.rows.length} orders</p>
    ${['Order ID','Customer ID','Amount (CAD)'].map((label,j)=>`<label>${label}<select onchange="previewMapping()"><option value="-1">Choose column</option>${input.headers.map((h,i)=>`<option value="${i}" ${keys[j].includes(h.toLowerCase().replace(/[^a-z]/g,''))?'selected':''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}
    <p>Use positive order IDs, customer IDs 1–100 by default and decimal CAD amounts.</p><div id=mapped></div><p role=status id=feedback></p><label class=keepFile><input type=checkbox id=remember><span>Keep this CSV after refresh<small>Save the filename, mapped columns, orders, rules, corrections and scan history ${storeMode.label==="This browser"?"in this browser":"in the local SQLite database"}. Anyone with access to this storage can view them.</small></span></label><button class=primary id=accept onclick="addFile()">Scan orders</button>`
    modal.showModal();previewMapping()
  }catch(e){showError(e.message)}
}
function previewMapping(){
  const columns=Array.from(modal.querySelectorAll('select'),el=>Number(el.value))
  try{
    const rows=mapOrders(staged.input,columns)
    staged.source={name:staged.name,type:'CSV',fields:columns.map(i=>staged.input.headers[i]),rows}
    mapped.innerHTML='<div class=scroll><table><thead><tr><th>Order ID</th><th>Customer</th><th>CAD</th></tr></thead><tbody>'+rows.slice(0,3).map(r=>'<tr>'+r.raw.map(v=>'<td>'+esc(v||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
    feedback.textContent='Preview of the first '+Math.min(rows.length,3)+' rows.'
    accept.disabled=false
  }catch(e){mapped.innerHTML='';feedback.textContent=e.message;accept.disabled=true;staged.source=null}
}
function addFile(){
  if(!staged?.source)return
  staged.source.persist=document.getElementById('remember').checked
  staged.source.uid=crypto.randomUUID()
  const id=workspace.add(staged.source)
  modal.close();openSource(id,0,'import')
}
