// Drafts live only in this tab. Applying creates a new policy for one source.
const ruleDrafts=new WeakMap()
function limitFields(p=defaultRules()){
  return [String(p.minCustomer),String(p.maxCustomer),(p.minCents/100).toFixed(2),
    p.maxCents===null?'':(p.maxCents/100).toFixed(2)]
}
function parseLimits(fields){
  const [lo,hi,min,max]=fields.map(v=>v.trim())
  const customer=v=>/^\d+$/.test(v)?Number(v):NaN
  function cents(v){
    const parts=/^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(v)
    return parts?Number(parts[1])*100+Number((parts[2]||'').padEnd(2,'0')):NaN
  }
  return checkedRules({minCustomer:customer(lo),maxCustomer:customer(hi),
    minCents:cents(min),maxCents:max===''?null:cents(max)})
}
function ruleSummary(policy){
  const p=checkedRules(policy)
  return `Customers ${p.minCustomer}–${p.maxCustomer} · CAD ${money(p.minCents)}${p.maxCents===null?'+':'–'+money(p.maxCents)}`
}
function impact(before,after){
  const old=new Map(before.issues.map(r=>[r.row,r]))
  const added=[],released=[],changed=[]
  for(const issue of after.issues){
    const prior=old.get(issue.row)
    if(!prior)added.push(issue)
    else if(prior.errors.join()!==issue.errors.join())changed.push({...issue,prior:prior.errors})
    old.delete(issue.row)
  }
  released.push(...old.values())
  return {added,released,changed}
}
function loadLimits(p){
  ruleDrafts.set(activeSource(),limitFields(p))
  render()
}
function rulesPage(){
  const s=activeSource()
  const fields=ruleDrafts.get(s)||limitFields(s.rules)
  const labels=['Minimum customer ID','Maximum customer ID','Minimum amount in CAD','Maximum amount in CAD']
  const input=i=>`<label>${i%2?'Maximum':'Minimum'}<input aria-label="${labels[i]}" inputmode="${i<2?'numeric':'decimal'}" maxlength="16" autocomplete=off placeholder="${i===3?'No limit':'Required'}" value="${esc(fields[i])}" oninput="previewLimits()"></label>`
  const group=(i,title,hint,color)=>`<div class=limitGroup style="--accent:${color}">
    <div class=flex><span class=metricIcon>${icon(i?8:6,19)}</span><div><h2>${title}</h2><p>${hint}</p></div></div>
    <div class=limitFields>${input(i)}${input(i+1)}</div></div>`
  return `<div class="page limits layout0">
    <div class=row><div><h1>Validation rules</h1><p>${esc(s.name)} · ${s.rows?'This CSV only':'All 14 batches'} · ${s.persist?storeMode.label:'Temporary until refresh'}</p></div>
    <button onclick="change(1)">Review incidents ${icon(9,15)}</button></div>
    <div class="row activeLimits"><div><small>ACTIVE RULES</small><p>${ruleSummary(s.rules)}</p></div>
      <div class=flex>${!s.rows?'<button onclick="loadLimits({...checkedRules(activeSource().rules),maxCents:10000,minCents:0})">Try a $100 cap</button>':''}
      ${s.previousRules?'<button onclick="loadLimits(activeSource().previousRules)">'+icon(13,15)+' Restore previous</button>':''}
      <button onclick="loadLimits(defaultRules())">Use defaults</button></div></div>
    <div class=limitGrid>
      <article class=editLimits>
        <div class=row><h2>Order checks</h2><small id=limitMode></small></div>
        ${group(0,'Customer ID','Positive whole numbers','#ffb45d')}
        ${group(2,'Order amount · CAD','Up to two decimal places','#bf9aff')}
        <div class=lockNote>${icon(0,18)}<span>Order IDs must always be positive, unique whole numbers.</span></div>
        <div class="row limitActions"><button onclick="loadLimits(activeSource().rules)">Discard draft</button>
        <button class=primary id=applyLimits disabled onclick="applyLimits()">${icon(3,17)} Apply &amp; rescan</button></div>
      </article>
      <article class=limitReport><div class=row><h2>Live preview</h2><small>${s.rows?'Current CSV':'Batch '+num(batch)} · ${s.rows?s.rows.length:500} orders</small></div><div id=impactTotals role=status></div></article>
      <article class=affected id=affected></article>
    </div>
    <footer>Limits include both endpoints. Applying updates checks for this source and records the selected ${s.rows?'CSV':'batch'} in Scan history. Original orders stay unchanged.</footer>
  </div>`
}
function previewLimits(){
  const source=activeSource()
  const fields=Array.from(document.querySelectorAll('.limitFields input'),el=>el.value)
  ruleDrafts.set(source,fields)
  const button=document.getElementById('applyLimits')
  const totals=document.getElementById('impactTotals')
  const affected=document.getElementById('affected')
  const mode=document.getElementById('limitMode')
  button.disabled=true
  let next
  try{next=parseLimits(fields)}
  catch(error){
    mode.textContent='Check limits'
    totals.innerHTML='<p class=limitError>'+esc(error.message)+'</p>'
    affected.innerHTML='<h2>Affected orders</h2><p>Fix the range to see changes.</p>'
    return
  }
  const isDraft=JSON.stringify(next)!==JSON.stringify(checkedRules(source.rules))
  mode.textContent=isDraft?'Unapplied draft':'Active settings'
  const rows=corrections.rows(source,batch,dirty)
  const before=scan(rows,source.rules), after=scan(rows,next)
  const {added,released,changed}=impact(before,after)
  const a=summarize(before), b=summarize(after)
  const bar=(label,v,color)=>`<div class=limitBar><div class=row><small>${label}</small><b>${v[2]} flagged</b></div><div><span style="width:${100*v[2]/v[1]}%;background:${color}"></span></div></div>`
  totals.innerHTML=`<div class=passVisual>
    <div class=passDial style="--pass:${100*after.clean.length/rows.length}%"><b>${formatMetric(0,b[0])}</b></div>
    <div><small>Projected pass rate</small><h2>${formatMetric(0,a[0])} → ${formatMetric(0,b[0])}</h2><p>${after.clean.length} orders pass</p></div></div>
    <div class=limitBars>${bar('Current',a,'#7992f5')}${bar('Preview',b,'#ff977e')}</div>
    <div class=impactCounts><div><b>${added.length}</b>Newly flagged</div><div><b>${released.length}</b>Released</div><div><b>${changed.length}</b>Still flagged, new reasons</div></div>
    <div class="row salesImpact"><small>Approved sales</small><b>${money(a[3])} → ${money(b[3])}</b></div>`
  const changes=[...added.map(r=>[r,'Flagged']),...released.map(r=>[r,'Released']),...changed.map(r=>[r,'Changed'])].sort((a,b)=>a[0].row-b[0].row)
  affected.innerHTML=`<div class=row><h2>Affected orders</h2><small>${changes.length?changes.length+' changed':'No changes'}</small></div>
    ${changes.length?'<div id=impactRows></div>':'<p>'+(isDraft?'Every order in this preview keeps the same status and failure reasons.':'Edit a limit to see which orders would move in or out of quarantine.')+'</p>'}`
  function showPage(start){
    const page=changes.slice(start,start+10)
    const el=document.getElementById('impactRows')
    el.innerHTML=page.map(([r,state])=>`<div class=impactRow><div class=row><b>Row ${r.row} · ${r.id===null?'Invalid ID':'#'+r.id}</b><strong class="${state}">${state}</strong></div>
      <p>Customer ${r.customer??'—'} · ${r.amount===null?'Invalid amount':money(r.amount)}</p>
      <small>${r.prior?r.prior.join(', ')+' → ':''}${r.errors.join(', ')}</small></div>`).join('')
    if(changes.length>10){
      el.insertAdjacentHTML('beforeend',`<div class=row><button ${start===0?'disabled':''}>Previous</button><small>${start+1}–${start+page.length} of ${changes.length}</small><button ${start+10>=changes.length?'disabled':''}>Next</button></div>`)
      el.querySelectorAll('button').forEach((btn,i)=>btn.onclick=()=>{showPage(start+(i?10:-10));affected.scrollIntoView({block:'nearest'})})
    }
  }
  if(changes.length)showPage(0)
  button.disabled=!isDraft
  return isDraft?next:null
}
function applyLimits(){
  const source=activeSource(), next=previewLimits()
  if(!next)return
  lastDisplay={source,batch,values:summarize(scan(corrections.rows(source,batch,dirty),source.rules))}
  source.previousRules=checkedRules(source.rules)
  source.rules=next
  ruleDrafts.delete(source)
  view=0
  pick(batch,'','rules')
  scrollTo(0,0)
}
if(typeof module!=='undefined')module.exports={parseLimits,limitFields,impact}
