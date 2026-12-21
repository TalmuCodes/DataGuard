const accents=['#43e0bd','#65b9ff','#ffad67','#be9aff']
const ruleColors=['#8987ff','#ffb45d','#ff7598','#4ed3ea']

// Small multiples use one scale per metric and mark the selected batch.
function sparkline(series,active,column){
  if(series.length<2)return ''
  const points=series.map(row=>row[column])
  const low=Math.min(...points),high=Math.max(...points)
  const path=points.map((v,i)=>[4+12*i,high===low?17:29-23*(v-low)/(high-low)])
  const [x,y]=path[active]
  const line=path.map(p=>p.join(',')).join(' ')
  return `<svg class="spark" viewBox="0 0 164 36" width="164" height="36" preserveAspectRatio="none" role="img" aria-label="${metricNames[column]} across 14 batches. Range ${formatMetric(column,low)} to ${formatMetric(column,high)}">
    <defs><linearGradient id="spark${column}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <polygon points="4,36 ${line} 160,36" fill="url(#spark${column})"/>
    <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="1.9" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <circle cx="${x}" cy="${y}" r="3" fill="currentColor" stroke="#131b2c" stroke-width="1.1"/></svg>`
}
function metricCards(scans,values,batch){
  const series=scans.map(summarize)
  return metricNames.map((name,i)=>`<article style="--accent:${accents[i]}">
    <div class=row><small>${name}</small><span class=metricIcon>${icon([0,6,7,8][i],17)}</span></div>
    <b>${formatMetric(i,values[i])}</b>
    ${sparkline(series,batch,i)}</article>`).join('')
}

function trendPanel(counts,selected,ticks) {
  const step=Math.ceil(Math.max(12,...counts)/3)
  const coords=counts.map((n,i)=>[25+i*50,160-n*48/step])
  const line=coords.map(p=>p.join(',')).join(' ')
  const [cx,cy]=coords[selected]
  return `<article class=trend>
    <div class=row><h2>Flagged orders</h2><small>Last 14 batches</small></div>
    <div class=plotFrame><div class=axis>${[3*step,2*step,step,0].map(n=>'<small>'+n+'</small>').join('')}</div>
    <svg class=chart viewBox="0 0 700 175" preserveAspectRatio="none" role=img aria-label="Flagged orders by batch: ${counts.join(', ')}">
    <defs>
      <linearGradient id=stroke><stop stop-color="#43ddd5"/><stop offset=".52" stop-color="#60a4ff"/><stop offset="1" stop-color="#aa84ff"/></linearGradient>
      <linearGradient id=shade x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#926aff" stop-opacity=".48"/><stop offset="1" stop-color="#5d9aff" stop-opacity=".015"/></linearGradient>
    </defs>
    ${[16,64,112,160].map(y=>`<path d="M0 ${y}H700" stroke="#33415b" stroke-dasharray="4 5"/>`).join('')}
    <polygon points="25,160 ${line} 675,160" fill="url(#shade)"/>
    <path d="M${cx} 10V160" stroke="#b39aff" stroke-dasharray="4 5" opacity=".8"/>
    <polyline points="${line}" fill="none" stroke="url(#stroke)" stroke-width="3.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${cx}" cy="${cy}" r="15" fill="#c19bff" opacity=".25"/>
    ${coords.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${selected===i?6:4}" fill="${selected===i?'#b997ff':'#111927'}" stroke="${selected===i?'white':'#86baff'}" stroke-width="2"/><rect x="${x-25}" width="50" height="175" fill="transparent" style="cursor:pointer" onclick="pick(${i})" onpointerenter="hoverBatch(${i},${counts[i]})" onpointerleave="hoverBatch(${selected},${counts[selected]})"/>`).join('')}</svg></div>
    <div class=ticks>${ticks}</div><div id=batchReadout>Batch ${num(selected)} · ${counts[selected]} flagged</div></article>`
}
function hoverBatch(index,value){
  const text=document.querySelector('#batchReadout')
  if(text)text.textContent='Batch '+num(index)+' · '+value+' flagged'
}

// Current bars and prior marks share the same count scale within a run.
function ruleComparison(run,previous){
  const before=previous?.byRule||[]
  const max=Math.max(1,...run.byRule,...before)
  const entries=run.byRule.map((value,i)=>{
    if(!value&&!before[i])return ''
    const label=previous?before[i]+' → '+value:String(value)
    return `<div class=pair style="--accent:${ruleColors[i]}">
      <div class=row><span>${allRules[i]}</span><b>${label}</b></div>
      <div class=rail><div style="width:${100*value/max}%"></div>${previous?`<i style="left:${100*before[i]/max}%"></i>`:''}</div></div>`
  }).join('')
  if(!entries)return '<div class=passed>'+icon(0,16)+' All checks passed</div>'
  return `<div class="ruleLegend"><strong>Failures by rule</strong>${previous?'<small><i></i> Previous　<span></span> Current</small>':'<small>First scan</small>'}</div><div class=pairs>${entries}</div>`
}
if(typeof module!=='undefined')module.exports={sparkline,ruleComparison}
