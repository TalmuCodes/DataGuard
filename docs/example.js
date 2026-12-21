// Recompute the README example from the same scanner and correction path as the app.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {sample, scan} = require('../dist/engine')
const {mapOrders} = require('../dist/import')
const {createCorrections} = require('../dist/corrections')
const {summarize} = require('../dist/feedback')

const source = {}
const changes = createCorrections({sample, scan, mapOrders})
const metrics = () => summarize(scan(changes.rows(source,13)))
const before = metrics()
changes.apply(source,13,true,2,['16502','2','24.50'])
const after = metrics()
changes.undo(source,13)
assert.deepEqual(metrics(),before)
assert.deepEqual(before,[976,500,12,4634368])
assert.deepEqual(after,[978,500,11,4636818])

const dollars = cents => '$'+(cents/100).toLocaleString('en-CA',{minimumFractionDigits:2})
const metricsToPlot = [
  ['QUARANTINED',before[2],after[2],'#ffba80'],
  ['PASS RATE',before[0]/10+'%',after[0]/10+'%','#55e0c4'],
  ['APPROVED SALES · CAD',dollars(before[3]),dollars(after[3]),'#c5a5ff']
]
const figure = `<svg xmlns="http://www.w3.org/2000/svg" width="1020" height="262" viewBox="0 0 1020 262" role="img">
<title>Batch 14 before and after correcting one duplicate ID</title>
<defs><linearGradient id="bg"><stop stop-color="#10243a"/><stop offset="1" stop-color="#1b1a38"/></linearGradient></defs>
<rect width="1020" height="262" fill="url(#bg)" rx="18"/>
<g font-family="Segoe UI,Arial,sans-serif" fill="#edf5ff">
<path d="M47 21 32 27v9q0 11 15 18 15-7 15-18v-9Z M40 37l5 5 9-11" fill="none" stroke="#62e4cb" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
<text x="78" y="46" font-size="25" font-weight="700">DataGuard</text>
<text x="984" y="44" text-anchor="end" fill="#adc4e3" font-size="17">Batch 14   /   ${before[1]} simulated orders</text>
<path d="M32 76H988 M32 166H988" stroke="#35435c"/>
<g font-size="16" fill="#adbfdb"><text x="34" y="145">Before</text><text x="34" y="210">After correction</text></g>
${metricsToPlot.map(([label,first,last,color],i)=>`<g transform="translate(${[245,480,700][i]},0)">
<text y="108" fill="${color}" font-size="14" letter-spacing="1.2" font-weight="600">${label}</text>
<text y="146" fill="#cfdaee" font-size="24">${first}</text>
<text y="213" fill="${color}" font-size="31" font-weight="700">${last}</text></g>`).join('\n')}
</g></svg>
`
const file = path.join(__dirname,'example.svg')
if(process.argv.includes('--check'))assert.equal(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n'),figure)
else fs.writeFileSync(file,figure)
