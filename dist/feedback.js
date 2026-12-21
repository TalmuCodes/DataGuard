// Compare display units so rounding never produces a misleading "+0" badge.
function summarize(result) {
  const total = result.clean.length + result.issues.length
  return [
    total ? Math.round(result.clean.length * 1000 / total) : 0,
    total,
    result.issues.length,
    result.clean.reduce((sum, row) => sum + row.amount, 0)
  ]
}

const metricNames = ['Pass rate','Scanned orders','Quarantined','Approved sales']
function formatMetric(index, value, delta=false) {
  if (index === 0) return (value / 10).toFixed(1) + (delta ? ' pp' : '%')
  if (index === 3) return (value / 100).toLocaleString('en-CA', { style:'currency', currency:'CAD' })
  return value.toLocaleString('en-CA')
}

function differences(previous, next, navigation=false) {
  return next.map((value, i) => {
    if (!previous || previous[i] === value) return null
    const diff = value - previous[i]
    const neutral = navigation || i === 1 || i === 3
    const better = i === 0 ? diff > 0 : diff < 0
    return {
      tone:neutral ? 'info' : better ? 'good' : 'warn',
      change:(diff > 0 ? '+' : '−') + formatMetric(i, Math.abs(diff), true),
      before:formatMetric(i, previous[i])
    }
  })
}

let lastDisplay = null
function runScan() {
  pick(13,'','scan')
  window.scrollTo(0,0)
}

function dismissFeedback() {
  document.querySelector('.outcome')?.remove()
  document.querySelectorAll('.metricChange').forEach(node=>node.remove())
  document.querySelectorAll('.kpis article').forEach(node=>node.className='')
}

function showOutcome(title, text, type, flagged=0) {
  const page=document.querySelector('.page')
  const message=document.createElement('div')
  message.className='outcome '+type
  const symbol=type==='run'?'M5 12l4 4L19 6':'M12 11v6 M12 7v1'
  message.innerHTML=`<svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="${symbol}"/></svg>
    <div class="outcomeText"><strong>${esc(title)}</strong><span>${esc(text)}</span></div>
    ${flagged ? `<button class="review" onclick="filter='';selected=offset=0;change(1)">Review ${flagged.toLocaleString('en-CA')} flagged ${icon(9,15)}</button>` : ''}
    <button class="dismiss" aria-label="Dismiss update" onclick="dismissFeedback()">×</button>`
  page.firstElementChild.after(message)
  const live=document.getElementById('announcements')
  live.replaceChildren(document.createTextNode(title+'. '+text+(flagged?' '+flagged+' flagged.':'')))
}

function displayFeedback(values,source,event) {
  const previous=lastDisplay
  lastDisplay={source,batch,values}
  if(!event) return
  const sameSource=previous?.source===source
  const differentBatch=sameSource && previous.batch!==batch
  const compare=sameSource && event!=='import' && event!=='open'
  const changes=differences(compare?previous.values:null,values,differentBatch)
  const cards=document.querySelectorAll('.kpis article')
  const reviewed=event.kind==='corrected'||event.kind==='undo'
  const isRun=event==='scan'||event==='import'||event==='rules'||reviewed
  const time=new Date().toLocaleTimeString('en-CA',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
  const quantity=formatMetric(1,values[1])+(values[1]===1?' order':' orders')
  const label=source.rows?source.name:'Batch '+num(batch)
  let summary=quantity+(isRun?' scanned':'')
  if(isRun && !values[2]) summary+=' · All checks passed'
  if(differentBatch && compare) summary+=' · Compared with batch '+num(previous.batch)
  if(isRun && compare && !differentBatch && !changes.some(Boolean)) summary+=' · Totals unchanged'
  if(isRun) summary+=' · '+time
  const title=reviewed
    ? (event.kind==='undo'?'Undo successful · Row '+event.row+' restored':'Row '+event.row+' corrected · Scan successful')
    : event==='rules'?'Rules applied · Scan successful':(isRun?'Scan successful':event==='open'?'Source opened':label+' selected')
  showOutcome(title,
    (event==='open'?label+' · ':'')+summary, isRun?'run':'selection', values[2])
  cards.forEach((card,i)=>{
    const delta=changes[i]
    if(!delta){
      if(event==='import'||event==='open') card.classList.add('fresh')
      return
    }
    card.classList.add('changed',delta.tone)
    const caption=document.createElement('div')
    caption.className='metricChange'
    const change=document.createElement('span')
    change.textContent=delta.change
    if(!i) change.title='Percentage point change'
    caption.append(change,' from '+delta.before)
    card.append(caption)
  })
}

if(typeof module!=='undefined')module.exports={summarize,differences,formatMetric}
