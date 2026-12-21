const actionNames={scan:'Scan',import:'CSV import',corrected:'Correction',undo:'Undo',rules:'Rules updated',monitor:'Monitor'}
function historyPage(){
  const sources=workspace.sources
  const runs=timeline.filter(r=>historyFilter==='all'||historyFilter===r.uid)
  const options=sources.map(s=>`<option value="${esc(s.uid)}" ${historyFilter===s.uid?'selected':''}>${esc(s.name)}</option>`).join('')
  const entries=runs.map((r,i)=>{
    const source=sources.find(s=>s.uid===r.uid)
    const label=esc(source.name)+(source.rows?'':' · Batch '+num(r.batch))
    const action=actionNames[r.action]+(r.action==='monitor'?(r.values[2]>=r.threshold?' · Alert':' · Below threshold')+' · Limit '+r.threshold:'')+(r.row?' · Row '+r.row:'')
    const when=new Date(r.at).toLocaleString('en-CA',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})
    const prev=runs.slice(i+1).find(x=>x.uid===r.uid&&x.batch===r.batch)
    const delta=prev?differences(prev.values,r.values):[]
    const badge=status({errors:r.values[2]})
    const info=r.byRule.map((n,j)=>n?allRules[j]+' × '+n:'').filter(Boolean).join(' · ')||'All checks passed'
    const details=`<details><summary>${badge}</summary><p>${info}</p></details>`
    const rate=formatMetric(0,r.values[0])
    const title=`<strong>${label}</strong><p>${action} · ${when}</p><small>${ruleSummary(r.rules)}</small>`
    const jump=`<button class=quiet onclick="openLatest(${sources.indexOf(source)},${r.batch})">Current data ${icon(9,14)}</button>`
    if(historyLayout===1)return `<tr><td>${title}</td><td>${r.values[1]}</td><td>${rate}</td><td>${details}</td><td>${formatMetric(3,r.values[3])}</td><td>${jump}</td></tr>`
    if(historyLayout===2)return `<article class=runCard><div class=row><div class=runTitle><div class="runIcon ${r.action}">${icon(({corrected:0,undo:4,import:11,scan:3,rules:14,monitor:15})[r.action],21)}</div><div>${title}</div></div><div class=flex>${badge}${jump}</div></div>
    <div class=comparison>${metricNames.map((n,j)=>`<div style="--accent:${accents[j]}"><small>${icon([0,6,7,8][j],15)} ${n}</small><b>${formatMetric(j,r.values[j])}</b>${prev?`<small class="shift ${delta[j]?.tone||''}">${delta[j]?.change||'Unchanged'}${delta[j]?' from '+delta[j].before:''}</small>`:''}</div>`).join('')}</div>${ruleComparison(r,prev)}</article>`
    return `<article class=eventCard><div class=row><div>${title}</div>${badge}</div>
    <div class=row><div class="flex runMetrics"><b>${rate} pass</b><small>${r.values[1].toLocaleString()} orders</small><small>${formatMetric(3,r.values[3])} approved</small></div>${jump}</div><p>${info}</p></article>`
  }).join('')
  return `<div class="page history"><div class=row><div><h1>Scan history</h1><p>Latest 100 saved runs · Temporary imports clear on refresh</p></div>
  <select aria-label="Filter by source" onchange="historyFilter=this.value;render()"><option value="all">All sources</option>${options}</select></div>
  <div class="row tools"><nav aria-label="History layouts">${[2,0,1].map(i=>`<button class="${historyLayout===i?'on':''}" aria-pressed="${i===historyLayout}" onclick="historyLayout=${i};render()">${icon([13,2,3][i],16)} ${['Timeline','Table','Compare'][i]}</button>`).join('')}</nav>
  <button onclick="clearRuns()" ${!runs.length?'disabled':''}>Clear history</button></div>
  ${historyLayout===2&&runs.length?'<p>Each scan is compared with the previous run for that source and batch.</p>':''}
  ${!runs.length?`<article class=emptyRun><div class=firstRun>${icon(3,34)}</div><h2>No runs recorded yet</h2><p>Run a scan or correct an order to see its results here.</p>
  <button class=primary onclick="scanSelected()">Run scan</button></article>`:historyLayout===1?`<article class="queue scroll"><table><thead><tr><th>Source and action</th><th>Orders</th><th>Pass rate</th><th>Checks</th><th>Approved</th><th></th></tr></thead><tbody>${entries}</tbody></table></article>`:`<div class="${historyLayout===0?'timeline':'compareList'}">${entries}</div>`}
  </div>`
}
function scanSelected(){
  if(historyFilter!=='all')workspace.select(workspace.sources.findIndex(s=>s.uid===historyFilter))
  view=0;runScan()
}
function openLatest(index,n){
  workspace.select(index);view=0;pick(n,'','open');scrollTo(0,0)
}
function clearRuns(){
  const label=historyFilter==='all'?'all sources':'this source'
  if(!confirm('Clear history for '+label+'? Current orders and corrections will stay. This cannot be undone.'))return
  timeline=timeline.filter(r=>historyFilter!=='all'&&r.uid!==historyFilter)
  render()
  saveWorkspace()
  showOutcome('History cleared','Current orders and corrections are unchanged.','run')
}
