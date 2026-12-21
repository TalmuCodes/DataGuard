const demoRules=['Duplicate order','Unknown customer','Invalid amount'],colors=ruleColors
let view=0,batch=13,dirty=true,filter='',selected=0,compact=false
const paths=['M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z M8 12l3 3 5-6','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M3 5h18v14H3z M3 10h18 M9 10v9','M3 12h5l3-8 4 16 3-8h3','M20 9a8 8 0 1 0 0 7 M20 3v6h-6','M3 4h18v16H3z M9 4v16','M3 6q9-6 18 0v12q-9 6-18 0z M3 6q9 6 18 0 M3 12q9 6 18 0','M12 3 2 21h20z M12 10v4 M12 17v1','M12 2v20 M17 6H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H6','M9 6l6 6-6 6','M4 12h16 M12 4v16']
paths.push('M5 2h9l5 5v15H5z M14 2v6h5 M8 12h8 M8 16h8','M12 16V3 M6 9l6-6 6 6 M3 15v6h18v-6')
paths.push('M3 11a9 9 0 1 1 2 7 M3 4v7h7 M12 7v5l4 2')
paths.push('M3 6h4m4 0h10M3 18h10m4 0h4M7 3h4v6H7zM13 15h4v6h-4z')
paths.push('M3 14h3l3-9 5 15 3-10 2 4h2')
paths.push('M3 19h18M5 15v-3m5 3V8m5 7V5m5 10V2','M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6')
const icon=(i,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i]}"/></svg>`
const money=n=>(n/100).toLocaleString('en-CA',{style:'currency',currency:'CAD'})
const num=i=>String(i+1).padStart(2,'0')
const allRules=[...demoRules,'Invalid order ID']
function pick(i,f='',event=''){
  if (!event && view!==3 && batch!==i) event='batch'
  if(!event && view!==3 && filter!==f) event='filter'
  batch=i; filter=f; selected=offset=0
  render(event)
}
function change(i){if(i===3&&view!==3)focusSource=workspace.active;view=i;render();scrollTo(0,0)}
function queueJump(){
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.querySelector('.queue').scrollIntoView({behavior:reduced?'instant':'smooth'})
}
function pageBy(delta){offset+=delta;selected=offset;render();queueJump()}

// The sidebar and mobile switcher share one navigation model.
function workspaceShell(source,content){
  const pages=[
    [0,'Overview',1],[3,'Data sources',6],[1,'Incidents',2],
    [2,source.rows?'Rule checks':'Rule trends',3],[4,'Scan history',13],
    [5,'Validation rules',14],[6,'Monitoring',15],[7,'Benchmarks',16]
  ]
  const page=pages.find(([id])=>id===view)[1]
  document.title=page+' · DataGuard'
  const server=document.documentElement.dataset.backend==='sqlite'
  const actions=server?`<a href="/docs" target="_blank" rel="noopener" title="API documentation">
    ${icon(11)}<span>API docs</span></a>`:document.documentElement.dataset.distribution?'':`
    <a download href="DataGuard-Local.zip" title="Download local app and source code">
    ${icon(17)}<span>Download app</span></a>`
  return `<aside aria-label="Workspace">
    <div class="flex logo">${icon(0,29)}<span>DataGuard</span></div>
    <select class=pageSelect aria-label="Go to page" onchange="change(Number(this.value))">
      ${pages.map(([id,name])=>`<option value=${id} ${view===id?'selected':''}>${name}</option>`).join('')}
    </select>
    <small>WORKSPACE</small>
    ${pages.map(([id,name,glyph])=>`
      <button title="${name}" aria-label="${name}" ${view===id?'aria-current="page"':''}
        class="${view===id?'on':''}" onclick="change(${id})">${icon(glyph)}<span>${name}</span></button>`).join('')}
    <button class=bottom onclick="tryExample()" title="Try sample CSV">${icon(11)}<span>Try sample CSV</span></button>
    ${actions}
    <button class=collapse title="Toggle sidebar" aria-label="Toggle sidebar" aria-expanded="${!compact}"
      onclick="compact=!compact;render()">${icon(5)}<span>Collapse</span></button>
  </aside>
  <main><header>
    <button class=sourceSwitch onclick="change(3)" title="Switch data source">
      ${icon(6)} <span>${esc(source.name)}</span> ${icon(9,15)}
    </button>
    <small>${page}</small><div id=watchChip></div><div id="storeState" role=status></div>
  </header>${content}</main>`
}

function orderQueue(issues,rules){
  const shown=issues.filter(r=>!filter||r.errors.includes(filter))
  const rows=shown.slice(offset,offset+50).map((r,j)=>{
    const i=offset+j,reason=filter||r.errors[0],color=colors[rules.indexOf(reason)]
    return `<tr class="${view===1&&i===selected?'selected':''}" onclick="selected=${i};change(1)">
      <td>${r.id===null?'Invalid':'#'+r.id}</td>
      <td><span class=tag style="background:${color}17;color:${color}">${reason}${r.errors.length>1?' +'+(r.errors.length-1):''}</span></td>
      <td>${r.amount===null?'Invalid':money(r.amount)}</td><td>${r.row}</td>
      <td><button aria-label="Review row ${r.row}">${icon(9)}</button></td>
    </tr>`
  }).join('')
  const empty=issues.length?'No orders match this selection.':'All orders passed validation.'
  const pagination=shown.length>50?`<div class=row>
    <button onclick="pageBy(-50)" ${!offset?'disabled':''}>Previous</button>
    <small>${offset+1}–${Math.min(offset+50,shown.length)} of ${shown.length}</small>
    <button onclick="pageBy(50)" ${offset+50>=shown.length?'disabled':''}>Next</button>
  </div>`:''
  const html=`<article class=queue>
    <div class=row><h2>Quarantine <small class=matchCount>${filter?shown.length+' of '+issues.length:shown.length} ${issues.length===1?'order':'orders'}</small></h2>
    <select aria-label="Filter by rule" onchange="pick(batch,this.value)">
      <option value="">All rules</option>
      ${rules.map(r=>`<option ${filter===r?'selected':''}>${r}</option>`).join('')}
    </select></div>
    <div class=scroll><table class=orderRows>
      <thead><tr><th>Order ID</th><th>Failed rule</th><th>Amount</th><th>Row</th><th aria-label="Review"></th></tr></thead>
      <tbody>${rows||`<tr><td colspan=5>${empty}</td></tr>`}</tbody>
    </table></div>${pagination}</article>`
  return {shown,html}
}

function orderInspector(source,issues,shown){
  const current=shown[selected]
  const controls=source.rows?'':`<div class=batchPager>
    <button onclick="pick((batch+13)%14)">← Previous batch</button>
    <button onclick="pick((batch+1)%14)">Next batch →</button></div>`
  let body=issues.length?'<p>Choose another batch or rule to see orders.</p>':
    '<p class=cleared>All orders passed. Nothing left to review.</p>'
  if(current){
    const notes={
      'Duplicate order':'This ID first appeared on row '+current.firstRow+'. Compare both orders.',
      'Unknown customer':'Check the customer ID. '+ruleSummary(source.rules),
      'Invalid amount':'Check the source amount. '+ruleSummary(source.rules),
      'Invalid order ID':'Enter a positive whole number for the order ID.'
    }
    const values=[['Source row',current.row],['Customer',current.customer??'Missing or invalid'],
      ['Amount',current.amount===null?'Invalid':money(current.amount)],['Status','Quarantined']]
    body=`<h2 class=orderTitle>${current.id===null?'Invalid ID':'#'+current.id}</h2>
      ${values.map(([k,v])=>`<div class=row><small>${k}</small>${v}</div>`).join('')}
      ${current.raw?`<p>Current values (ID, customer, CAD)<br><code>${current.raw.map(v=>esc(v||'—')).join(' · ')}</code></p>`:''}
      ${current.errors.map(e=>`<p><b>${e}</b><br>${notes[e]}</p>`).join('')}
      <div class="flex incidentActions">
        <button class=primary onclick="openCorrection(${current.row})">Correct order</button>
        <button onclick="selected=(selected+1)%${shown.length};offset=Math.floor(selected/50)*50;render()"
          ${shown.length===1?'disabled':''}>Next order ${icon(9)}</button>
      </div>`
  }
  return `<article class=detail><small>ORDER INSPECTOR</small>${body}${controls}</article>`
}

function orderPanels(scans,source){
  const rules=source.rows?allRules:demoRules
  const {issues}=scans[batch]
  const {html,shown}=orderQueue(issues,rules)
  if(view===1)return `<section class=incidentGrid>${html}${orderInspector(source,issues,shown)}</section>`
  const counts=scans.map(s=>s.issues.length)
  const countByRule=scans.map(s=>rules.map(rule=>s.issues.filter(r=>r.errors.includes(rule)).length))
  const ticks=counts.map((n,i)=>`<button class="${batch===i?'on':''}" aria-pressed="${batch===i}"
    title="Batch ${i+1} · ${n} flagged" onclick="pick(${i})">${num(i)}</button>`).join('')
  const byRule=countByRule[batch]
  const total=issues.length+scans[batch].clean.length
  let graph
  if(source.rows){
    graph=`<article><div class=row><h2>Order quality</h2><small>Current CSV</small></div>
      <p>Rows may fail more than one check.</p>
      ${rules.map((r,i)=>`<button class="bar" onclick="view=1;pick(0,allRules[${i}]);queueJump()">
        <span class=row>${r}<b>${byRule[i]} of ${total}</b></span>
        <span class=meter><span style="background:${colors[i]};width:${100*byRule[i]/total}%"></span></span>
      </button>`).join('')}</article>`
  }else if(view===2){
    graph=`<article><div class=row><h2>Failures by rule and batch</h2><small>Select a cell to filter orders</small></div>
      <div class=scroll><div class=matrix><small>Batch</small>${ticks}
      ${rules.map((r,j)=>`<small>${r}</small>`+countByRule.map((values,i)=>`
        <button aria-label="${r}, batch ${i+1}, ${values[j]} failures"
          class="cell ${i===batch&&(!filter||filter===r)?'on':''}"
          style="background:color-mix(in srgb,${colors[j]} ${Math.min(70,values[j]*15)}%,#192333)"
          onclick="pick(${i},allRules[${j}])">${values[j]}</button>`).join('')).join('')}
      </div></div></article>`
  }else graph=trendPanel(counts,batch,ticks)
  if(view===2)return graph+'<br>'+html
  const failures=byRule.reduce((a,b)=>a+b,0)
  let start=0
  const segments=byRule.map((n,i)=>{
    const from=start
    start+=100*n/(failures||1)
    return colors[i]+' '+from+'% '+start+'%'
  }).join(',')
  const ring=`<article><h2>Failures by rule</h2>
    <div class=ring style="background:${failures?'conic-gradient('+segments+')':'#263449'}">
      <div><b>${failures}</b><small>${failures===1?'failure':'failures'}</small></div>
    </div>
    ${rules.map((r,i)=>`<button class=rule onclick="pick(batch,allRules[${i}]);queueJump()">
      <span class=dot style="background:${colors[i]}"></span>${r}<b>${byRule[i]}</b></button>`).join('')}
    </article>`
  return `<section>${graph}${ring}</section>${html}`
}

function orderPage(source,scans,values){
  const title=['Data health','Incident review',source.rows?'Rule checks':'Rule trends'][view]
  const subtitle=source.rows?esc(source.name)+' · '+values[1]+' orders':'Orders　/　Batch '+num(batch)+'　·　500 simulated records'
  const controls=source.rows?`
    <button onclick="change(3)">Manage sources ${icon(9)}</button>
    <button class=primary onclick="runScan()">${icon(4)} Run scan</button>`:`
    <button class=primary onclick="pick(batch,'','scan')">${icon(3)} Run scan</button>
    <button onclick="resetDemo(false)">${icon(4)} Clean batch 14</button>
    <button class=simulator onclick="resetDemo(true)">${icon(10)} Simulate errors</button>`
  return `<div class=page><div class=row>
    <div><h1>${title}</h1><p>${subtitle}</p></div>
    <div class="flex scanActions">${controls}</div></div>
    <div class=kpis>${metricCards(scans,values,batch)}</div>
    ${historyButton(source,batch)}
    ${orderPanels(scans,source)}
    <footer>${source.persist?'Scan history and corrections · '+storeMode.label:'Temporary CSV · Refreshing clears this import and its history.'}</footer>
  </div>`
}

function render(event){
  const source=activeSource()
  if(source.rows)batch=0
  let content,scans,values
  if(view<3){
    scans=Array.from({length:source.rows?1:14},(_,i)=>scan(corrections.rows(source,i,dirty),source.rules))
    values=summarize(scans[batch])
    content=orderPage(source,scans,values)
  }else{
    const screens={3:sourcesPage,4:historyPage,5:rulesPage,6:monitorPage,7:benchmarkPage}
    content=screens[view]()
  }
  root.className=compact?'compact':''
  root.innerHTML=workspaceShell(source,content)
  if(view===5)previewLimits()
  syncStatus()
  syncMonitor()
  if(view===7)syncBenchmark()
  if(view<3){
    recordRun(source,event,scans[batch],values)
    displayFeedback(values,source,event==='filter'?'':event)
    if(event==='filter'||(event==='batch'&&filter)){
      const label=document.querySelector('.matchCount')
      label.classList.add('filtered')
      document.getElementById('announcements').textContent=(filter||'All rules')+'. '+label.textContent
    }
  }
}
startApp()
