const benchmarkEngine=createBenchmark({scan,readCsv,mapOrders})
const benchState={layout:0,percent:2,reports:new Map(),job:null,notice:'',error:false,started:false}
const benchNumber=n=>n.toLocaleString('en-CA')
const benchMs=n=>n.toFixed(n<1?3:2)+' ms'
const benchModes={validate:'Validation only',csv:'CSV + validation'}
function switchProfile(value){
  if(benchState.job)return
  benchState.percent=Number(value)
  benchState.notice=''
  render()
}
function stopBenchmark(){
  const job=benchState.job
  if(!job)return
  job.worker?.terminate()
  benchState.job=null
  benchState.error=false
  benchState.notice='Benchmark stopped. No partial results were saved.'
  if(view===7)render()
}
function syncBenchmark(){
  if(!benchState.started){startBenchmark();return}
  const job=benchState.job
  if(!job)return
  const bar=document.getElementById('benchProgress')
  if(!bar)return
  bar.value=job.done
  document.getElementById('benchProgressLabel').textContent=job.done?
    `Timing ${benchNumber(job.size)} orders · ${job.done} of ${job.total} sample pairs`:'Preparing synthetic orders…'
}
function startBenchmark(){
  const s=benchState
  if(s.job)return
  s.started=true
  const job=s.job={percent:s.percent,done:0,total:benchmarkEngine.samples*benchmarkEngine.sizes.length}
  s.notice=''
  s.error=false
  render()
  const update=({progress,report,error})=>{
    if(s.job!==job)return
    if(progress){
      Object.assign(job,progress)
      if(view===7)syncBenchmark()
      return
    }
    job.worker?.terminate()
    s.job=null
    if(report){
      const previous=s.reports.get(report.percent)?.current
      s.reports.set(report.percent,{current:report,previous})
      s.notice='Benchmark complete · All expected rows and failure reasons matched.'
    }else{
      s.error=true
      s.notice=error||'Benchmark failed. Try again.'
    }
    if(view===7)render()
    document.getElementById('announcements').textContent=s.notice
  }
  const fallback=()=>{
    if(job.local||s.job!==job)return
    job.local=true
    job.worker?.terminate()
    benchmarkEngine.run(job.percent,progress=>update({progress}),async()=>{
      await new Promise(resolve=>setTimeout(resolve,0))
      if(s.job!==job)throw Error('Cancelled')
    }).then(report=>update({report})).catch(e=>update({error:e.message}))
  }
  try{
    if(location.protocol==='file:')return fallback()
    job.worker=new Worker('bench-worker.js')
    job.worker.onmessage=e=>update(e.data)
    job.worker.onerror=e=>{e.preventDefault();fallback()}
    job.worker.onmessageerror=fallback
    job.worker.postMessage(job.percent)
  }catch{fallback()}
}
function downloadBenchmark(){
  const report=benchState.reports.get(benchState.percent)?.current
  if(!report)return
  const url=URL.createObjectURL(new Blob([benchmarkEngine.serialize(report)],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a')
  a.download='DataGuard-benchmark-'+report.percent+'pct-'+report.at.slice(0,19).replaceAll(':','-')+'.csv'
  a.href=url
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function benchSummary(report,previous){
  const row=report.results.at(-1)
  const prev=previous?.results.at(-1)
  const cards=[
    ['Validation only',benchMs(row.validate.median),row.validate.median,prev?.validate.median],
    ['CSV + validation',benchMs(row.csv.median),row.csv.median,prev?.csv.median],
    ['CSV orders / second',benchNumber(row.csv.perSecond),row.csv.perSecond,prev?.csv.perSecond],
    ['Flagged as expected',benchNumber(row.flagged)+' / '+benchNumber(row.flagged),null,null]
  ]
  if(!row.flagged)cards[3][1]='0 flagged'
  return `<div class="row benchLatest"><h2>10,000 orders</h2><small>${report.percent}% errors · ${new Date(report.at).toLocaleTimeString('en-CA')} · This browser</small></div>
  <div class=benchCards>${cards.map(([name,value,current,old],i)=>{
    let extra=['In-memory orders','Includes parsing and mapping','Based on median CSV time','Default validation rules'][i]
    let tone=''
    if(old){
      const diff=(current/old-1)*100
      extra=Math.abs(diff)<.05?'Unchanged':(diff>0?'+':'')+diff.toFixed(1)+'% vs last run'
      if(Math.abs(diff)>=.05)tone=(i===2?diff>0:diff<0)?'up':'down'
    }
    return `<article style="--accent:${['#51dfc5','#ad97ff','#75beff','#ffb978'][i]}"><div class=row><small>${name}</small>${icon([0,11,15,7][i],17)}</div><b>${value}</b><small class="${tone}">${extra}</small></article>`
  }).join('')}</div>`
}
function benchmarkChart(rows){
  const max=Math.max(...rows.flatMap(r=>[r.csv.median,r.validate.median]))
  return `<article class=benchChart><div class=row><h2>Median time per batch</h2><div class="flex benchLegend"><span>Validation only</span><span>CSV + validation</span></div></div>
  <p>Shorter bars are faster. Both series use the same scale.</p>
  ${rows.map(r=>`<div class=benchPair><div><strong>${benchNumber(r.size)}</strong><small>orders</small></div>
    <div>${Object.entries(benchModes).map(([key,label])=>`<div class="benchLine ${key}"><span><i style="width:${100*r[key].median/max}%"></i></span><b><span class=srOnly>${label} </span>${benchMs(r[key].median)}</b></div>`).join('')}</div></div>`).join('')}</article>`
}
function benchmarkTable(rows){
  return `<article class="queue benchTable"><div class=row><h2>Timing details</h2><small>11 samples per test</small></div><div class=scroll><table>
    <thead><tr><th>Orders</th><th>Flagged</th><th>Test</th><th>Median</th><th>Fastest</th><th>Slowest</th><th>Orders / sec</th></tr></thead>
    <tbody>${rows.map(r=>Object.entries(benchModes).map(([key,label])=>`<tr><td>${benchNumber(r.size)}</td><td>${r.flagged}</td><td class="${key}">${label}</td><td><b>${benchMs(r[key].median)}</b></td><td>${benchMs(r[key].low)}</td><td>${benchMs(r[key].high)}</td><td>${benchNumber(r[key].perSecond)}</td></tr>`).join('')).join('')}</tbody></table></div></article>`
}
function benchmarkSamples(rows){
  return `<div class=benchSamples>${rows.map(r=>{
    return `<article><div class=row><h2>${benchNumber(r.size)} orders</h2><small>${r.flagged} flagged</small></div>
      ${Object.entries(benchModes).map(([key,label])=>`<div class="sampleTrace ${key}"><div class=row><strong>${label}</strong><small>${benchMs(r[key].median)} median · ${benchMs(r[key].high)} max</small></div>
      <div class=traceBars>${r[key].series.map((s,i)=>{
        const value=s.elapsed/s.repeats
        return `<i style="height:${100*value/r[key].high}%" title="Sample ${i+1} · ${benchMs(value)}"><span class=srOnly>Sample ${i+1} · ${benchMs(value)}</span></i>`
      }).join('')}</div></div>`).join('')}
      <p>11 samples in order · Each chart scales to its own maximum.</p></article>`
  }).join('')}</div>`
}
function benchmarkPage(){
  const s=benchState, data=s.reports.get(s.percent), current=data?.current
  const results=current?[benchmarkChart,benchmarkTable,benchmarkSamples][s.layout](current.results):''
  return `<div class="page benchPage">
    <div class=row><div><h1>Benchmarks</h1><p>Synthetic orders · 500 to 10,000 rows · Default rules</p></div>
    <div class=flex><button onclick="downloadBenchmark()" ${!current||s.job?'disabled':''}>${icon(17,16)} Export CSV</button>
    ${s.job?'<button onclick="stopBenchmark()">Cancel run</button>':`<button class=primary onclick="startBenchmark()">${icon(16,18)} Run benchmark</button>`}</div></div>
    <div class="row benchToolbar"><label>Injected errors <select aria-label="Injected errors" onchange="switchProfile(this.value)" ${s.job?'disabled':''}>${[0,2,10].map(n=>`<option value="${n}" ${n===s.percent?'selected':''}>${n}%</option>`).join('')}</select></label>
    <nav aria-label="Benchmark layouts">${['Scale','Table','Samples'].map((name,i)=>`<button class="${s.layout===i?'on':''}" aria-pressed="${s.layout===i}" onclick="benchState.layout=${i};render()">${icon([16,2,15][i],16)} ${name}</button>`).join('')}</nav></div>
    ${s.job?`<article class=benchProgress><b id=benchProgressLabel>Preparing synthetic orders…</b><progress id=benchProgress max="${s.job.total}" value="${s.job.done}"></progress>${current?'<p>Previous results stay visible until the run finishes.</p>':''}</article>`:
      s.notice?`<div class="benchNote ${s.error?'failed':''}" role=status>${icon(s.error?7:0,18)} ${esc(s.notice)}</div>`:''}
    ${current?benchSummary(current,data.previous)+results:`<article class=benchEmpty>${icon(16,32)}<h2>${s.job?'Measuring four batch sizes':'Test '+s.percent+'% errors'}</h2><p>Each batch runs through both tests. Only synthetic orders are used.</p>
    <div class=benchSizes>${benchmarkEngine.sizes.map(n=>`<div><b>${benchNumber(n)} orders</b><p>${benchNumber(n*s.percent/100)} expected flags</p></div>`).join('')}</div></article>`}
    <details class=benchInfo><summary>How these numbers are measured</summary>
      <p>Validation only runs the scanner on mapped orders. CSV + validation starts with CSV text in memory, parses the columns, maps values and runs the same scanner. Both exclude file access, rendering and storage.</p>
      <p>Each size gets 3 warm-ups per test. Each of the 11 samples averages consecutive passes over at least 8 ms, capped at 2,048 passes. The median is the middle sample time. Orders per second is the batch size divided by that time in seconds.</p>
      <p>Errors rotate through duplicates, unknown customers, negative amounts and missing IDs. Each sample checks its final output against the expected rows and reasons. Timing varies with browser and system load. Small changes may be noise.</p>
      <p>Results and same-profile comparisons stay in this tab until refresh. Export CSV saves the raw timings. Your imports, active rules and scan history stay unchanged.</p>
    </details></div>`
}
