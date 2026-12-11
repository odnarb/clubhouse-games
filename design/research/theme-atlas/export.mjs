import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../..')
const output = join(root, 'artifacts/classic-tables/Table-121-Material-Atlas.html')
const files = join(root, 'node_modules')
const roles = { cloth: 'Cloth', wood: 'Wood base', trim: 'Trim', ink: 'Ink', accent: 'Accent' }

function escape(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

function dataUrl(mime, bytes) {
  return `data:${mime};base64,${bytes.toString('base64')}`
}

// Each carving is one small, mirrored corner treatment. The scoring field stays clear.
const carvings = {
  twig: '<path d="M1 11Q24 7 48 1M13 9 8 3m14 4 3-6m8 4 6 3"/><path d="M8 3q5-1 7 4Q9 7 8 3Zm18-2q1 5-4 7 0-5 4-7Z"/>',
  lattice: '<path d="M1 12V2h26v8H10V5h22V2h16M35 6h9v4h-9z"/>',
  slip: '<path d="M0 11h12V7h10V4h12V1h14M11 12h15V9h12V6h10"/><circle cx="4" cy="4" r=".55"/><circle cx="8" cy="2" r=".45"/><circle cx="41" cy="11" r=".45"/>',
  shell: '<path d="M2 10h13q2-8 8-9 6 1 9 9h16M15 10l8 2 9-2m-9 2V2m0 10-5-8m5 8 5-8"/>',
  bead: '<path d="M1 7h10m5 0h6m5 0h6m5 0h10"/><circle cx="13.5" cy="7" r="2.5"/><circle cx="24.5" cy="7" r="2.5"/><circle cx="35.5" cy="7" r="2.5"/>',
  cobalt: '<path d="M0 10h8q3 0 6-4 4-5 8-3t3 5q-1 3-5 2m6-2q4-6 8-3 4 3 8 1l6-3"/>',
}

const xpos = [88, 150, 212, 274, 336]
const ypos = [50, 78]

function ornament(t) {
  let mount = ''
  let stroke = t.trim
  if (t.motif === 'slip' || t.motif === 'cobalt') {
    mount = `<rect x="-2" y="-1" width="52" height="15" rx="2" fill="${t.motif === 'slip' ? '#322722' : t.ink}" stroke="${t.trim}" stroke-width=".65"/>`
    if (t.motif === 'cobalt') stroke = t.cloth
  }
  if (t.motif === 'twig') {
    mount = '<path d="M0 12Q24 8 48 2" fill="none" stroke="#292018" stroke-width="2.1"/>'
    stroke = t.accent
  }
  return `${mount}<g fill="none" stroke="${stroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${carvings[t.motif]}</g>`
}

function peg(theme, lane, score, index) {
  const round = lane === 0
  const finish = round ? theme.trim : theme.accent
  const top = round
    ? '<path d="M-6-19v3q6 4 12 0v-3Z"/><ellipse cy="-19" rx="6" ry="2.5"/>'
    : '<path d="m-6-17 1-3 5-4 5 4 1 3-6 3z"/><path d="m-4-19 4-3" stroke="#fff" opacity=".62"/>'
  return `<g ${round ? `data-player-peg="${index}"` : ''} transform="translate(${xpos[score - 1]} ${ypos[lane]})">
    <path d="M-1 1Q10 3 19-3q1-2-4-1L0-1Z" fill="#1b100c" opacity=".3"/>
    <g transform="rotate(-8)" fill="${finish}" stroke="#2c1d17" stroke-width=".8" stroke-linejoin="round">
      <path d="m-1 1-1.8-13-.7-3h7l-.7 3L1 1z"/><path d="m-1.5-1-1.2-12" fill="none" stroke="#fff" opacity=".62"/>
      ${top}<path d="M-2.8-12h5.6" fill="none"/>
    </g></g>`
}

function board(t, i) {
  const holes = ypos.flatMap(y => xpos.map(x => `<g transform="translate(${x} ${y})"><ellipse cy=".9" rx="4.6" ry="3.85" fill="#f8e9be"/><ellipse rx="4.5" ry="3.55" fill="#523925"/><ellipse cy="-.5" rx="3.8" ry="2.7" fill="#211710"/></g>`)).join('')
  const motif = ornament(t)
  return `<div class="field"><div class="board"><div class="grain"></div>
    <svg viewBox="0 0 424 108" aria-label="Five-hole sample with two pairs of pegs" role="img">
      <rect x="7.5" y="7.5" width="409" height="93" rx="7" stroke="${t.trim}" opacity=".67" stroke-width="1.2" fill="none"/>
      <g transform="translate(17 12)">${motif}</g><g transform="translate(407 12) scale(-1 1)">${motif}</g>
      <path d="M66 63h292" stroke="${t.trim}" stroke-width=".7" opacity=".69"/>
      ${holes}${peg(t, 0, 1, 0)}${peg(t, 0, 2, 1)}${peg(t, 1, 1, 0)}${peg(t, 1, 3, 1)}
    </svg></div>
    <div class="practice"><span id="score-${i}" aria-live="polite">You <b>2</b><span class="opponent">Guest <b>3</b></span></span><button type="button" aria-label="Peg one point for you at ${escape(t.name)}">Peg +1</button></div>
    </div>`
}

function specimen(t, i) {
  for (const key of Object.keys(roles)) {
    if (!/^#[0-9a-f]{6}$/i.test(t[key])) throw new Error(`Invalid ${key} color for ${t.name}`)
  }
  if (!Object.hasOwn(carvings, t.motif) || ![0, 1, 2, 3].includes(t.woodTile)) throw new Error(`Unknown sample finish for ${t.name}`)
  const palette = Object.entries(roles).map(([key, label]) => `<div><dt><span class="chip" style="background:${t[key]}"></span>${label}</dt><dd>${t[key].toUpperCase()}</dd></div>`).join('')
  const links = t.sources.map(s => `<a href="${escape(s.url)}">${escape(s.label)}</a>`).join('<span aria-hidden="true"> · </span>')
  const variables = Object.keys(roles).map(key => `--${key}:${t[key]}`).join(';')
  const positions = ['1% 1%', '99% 1%', '1% 99%', '99% 99%']
  return `<article aria-labelledby="theme-${i}" style="${variables};--grain-position:${positions[t.woodTile]}">
    <header><h2 id="theme-${i}">${escape(t.name)}</h2><p class="lineage">${escape(t.lineage)}</p></header>
    ${board(t, i)}<dl class="palette">${palette}</dl><p class="note">${escape(t.note)}</p>
    <footer><span class="source-label">Sources</span> ${links}</footer></article>`
}

const [rawThemes, veneer, baize, display, sans, displayLicense, sansLicense] = await Promise.all([
  readFile(join(here, 'themes.json'), 'utf8'), readFile(join(here, 'veneer.webp')),
  readFile(join(root, 'design/classic-tables/media/baize.webp')),
  readFile(join(files, '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2')),
  readFile(join(files, '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')),
  readFile(join(files, '@fontsource/cormorant-garamond/LICENSE'), 'utf8'),
  readFile(join(files, '@fontsource-variable/geist/LICENSE'), 'utf8'),
])
const themes = JSON.parse(rawThemes.replace(/^\uFEFF/, ''))
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Table 121 · Material atlas</title>
<style>
@font-face{font-family:Cormorant;src:url('${dataUrl('font/woff2', display)}');font-weight:600}
@font-face{font-family:Geist;src:url('${dataUrl('font/woff2', sans)}');font-weight:100 900}
:root{--veneer:url('${dataUrl('image/webp', veneer)}');--baize:url('${dataUrl('image/webp', baize)}');--paper:#f7f2e6;--type:#302920;--soft:#5e5547;--rule:#b9ae98}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  background: var(--paper);
  color: var(--type);
  font: 400 15px/1.48 Geist,system-ui,sans-serif;
}
main {
  max-width: 1220px;
  margin: auto;
  padding: 28px clamp(16px,5vw,68px) 64px;
}
.mast {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  border-bottom: 1px solid var(--type);
  padding-bottom: 8px;
}
.brand {
  font: 600 25px/.95 Cormorant,Georgia,serif;
}
.category,.source-label {
  font-size: 11px;
  font-weight: 620;
  letter-spacing: .07em;
  text-transform: uppercase;
}
.intro {
  display: grid;
  grid-template-columns: 1fr minmax(220px,405px);
  gap: 28px;
  align-items: end;
  margin: 25px 0 32px;
}
.intro p,.lineage,.note {
  margin: 0;
}
h1,h2 {
  margin: 0;
  font: 600 64px/.94 Cormorant,Georgia,serif;
  letter-spacing: -.035em;
}
h2 {
  font-size: 36px;
  line-height: 1.02;
}
.intro p,.lineage,footer {
  color: var(--soft);
}
.sheets {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 34px 36px;
}
article {
  min-width: 0;
  border-top: 1px solid var(--rule);
  padding-top: 14px;
}
article header {
  margin-bottom: 13px;
}
.lineage {
  font-size: 13px;
  line-height: 1.35;
  margin-top: 5px;
}
.field {
  color: var(--ink);
  isolation: isolate;
  position: relative;
  background-color: var(--cloth);
  padding: 19px 8% 6px;
  border-radius: 3px;
  overflow: hidden;
}
.field::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--baize) center/220px;
  mix-blend-mode: soft-light;
  opacity: .24;
  z-index: -1;
}
.board {
  position: relative;
  aspect-ratio: 424/108;
  border-radius: 9px;
  background: var(--wood);
  box-shadow: 0 2px 0 #6d5140,0 4px 0 #3b2b25,1px 7px 8px #160c0c6e,inset 0 1px #fffae8a6;
  isolation: isolate;
}
.grain,.board::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  z-index: -1;
}
.grain {
  background: var(--veneer) var(--grain-position)/210% 210%;
  opacity: .83;
}
.board::after {
  content: '';
  background: linear-gradient(170deg,#fff4,transparent 24%,#2b140a22 85%,#24120944);
  box-shadow: inset 0 1px 1px #fff8,inset 0 -1px 1px #2e160ca6;
}
.board svg {
  display: block;
  width: 100%;
  height: 100%;
}
.practice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 40px;
  margin-top: 4px;
  font-size: 13px;
}
.practice b {
  font-variant-numeric: tabular-nums;
}
.opponent {
  margin-left: 16px;
}
.practice button {
  background: none;
  color: inherit;
  border: 1px solid currentColor;
  padding: 0 10px;
  border-radius: 3px;
  font: 600 12px/1 Geist,system-ui;
  cursor: pointer;
  min-height: 30px;
}
.practice button:focus-visible,a:focus-visible {
  outline: 3px solid currentColor;
  outline-offset: 3px;
}
.palette {
  display: grid;
  grid-template-columns: repeat(5,minmax(0,1fr));
  margin: 13px 0 10px;
  gap: 7px;
}
.palette dt,.palette dd {
  margin: 0;
  font-size: 12px;
  line-height: 1.35;
}
.palette dt {
  font-weight: 580;
}
.chip {
  display: block;
  height: 33px;
  border-radius: 1px;
  box-shadow: inset 0 0 0 1px #382a1c22;
  margin-bottom: 4px;
}
.palette dd {
  font-variant-numeric: tabular-nums;
  color: var(--soft);
  font-size: 11px;
  letter-spacing: .01em;
}
.note {
  line-height: 1.4;
}
footer {
  font-size: 12px;
  margin-top: 9px;
  line-height: 1.55;
}
.source-label {
  font-size: 9px;
  margin-right: 4px;
}
a {
  color: var(--type);
  text-decoration-color: #8e816a;
  text-underline-offset: 3px;
}
a:hover {
  text-decoration-color: currentColor;
}
@media(max-width:720px) {
  .sheets {
    grid-template-columns: 1fr;
    gap: 26px;
  }
  .intro {
    grid-template-columns: 1fr;
    gap: 10px;
    margin: 22px 0;
  }
  .intro p {
    max-width: 46ch;
  }
  h1 {
    font-size: 52px;
  }
  .field {
    padding-top: 17px;
  }
  .practice {
    min-height: 44px;
  }
  .practice button {
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .category {
    font-size: 9px;
  }
  .palette {
    gap: 5px;
  }
}
@page {
  size: A4 portrait;
  margin: 9mm 10mm;
}
@media print {
  * {
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  body {
    background: white;
    font-size: 8pt;
    line-height: 1.22;
  }
  main {
    padding: 0;
    max-width: none;
  }
  .mast {
    padding: 0 0 1mm;
  }
  .brand {
    font-size: 15pt;
  }
  .category {
    font-size: 6pt;
  }
  .intro {
    display: grid;
    grid-template-columns: 1fr 86mm;
    gap: 7mm;
    margin: 3mm 0 4mm;
  }
  .intro p {
    max-width: none;
  }
  .intro h1 {
    font-size: 30pt;
  }
  .sheets {
    grid-template-columns: repeat(2,minmax(0,1fr));
    gap: 4.5mm 5mm;
  }
  article {
    break-inside: avoid;
    padding-top: 2mm;
  }
  article header {
    margin-bottom: 1.7mm;
  }
  h2 {
    font-size: 17pt;
  }
  .lineage {
    font-size: 7.2pt;
    margin-top: .5mm;
  }
  .field {
    padding: 2.2mm 7% 1mm;
  }
  .board {
    width: 100%;
  }
  .practice {
    min-height: 0;
    margin-top: 2mm;
    font-size: 7.4pt;
    line-height: 1.1;
  }
  .practice button {
    display: none;
  }
  .palette {
    margin: 1.8mm 0 1.3mm;
    gap: 1mm;
  }
  .chip {
    height: 5mm;
    margin-bottom: .8mm;
  }
  .palette dt,.palette dd {
    font-size: 6.8pt;
    line-height: 1.16;
  }
  .note {
    font-size: 8.2pt;
    line-height: 1.28;
  }
  footer {
    font-size: 7.1pt;
    line-height: 1.2;
    margin-top: 1mm;
  }
  .source-label {
    font-size: 5.5pt;
  }
  a {
    text-underline-offset: 1px;
  }
}
</style></head><body><main><div class="mast"><span class="brand">Table 121</span><span class="category">Design research</span></div>
<header class="intro"><h1>Material atlas</h1><p>Six proposals for the cribbage table. Each close-up shows how a wood finish, cloth and fittings meet. The wood swatch gives the digital base color beneath the illustrated grain.</p></header>
<div class="sheets">${themes.map(specimen).join('\n')}</div></main>
<script>
  for (const field of document.querySelectorAll('.field')) {
    let score = 2;
    const pegs = field.querySelectorAll('[data-player-peg]');
    const button = field.querySelector('button');
    button.addEventListener('click', () => {
      score = score === 5 ? 2 : score + 1;
      const stations = score % 2 === 0 ? [score - 1, score] : [score, score - 1];
      stations.forEach((station, index) => pegs[index].setAttribute('transform', 'translate(' + ${JSON.stringify(xpos)}[station - 1] + ' ${ypos[0]})'));
      field.querySelector('.practice b').textContent = score;
      button.textContent = score === 5 ? 'Reset' : 'Peg +1';
      button.setAttribute('aria-label', (score === 5 ? 'Reset the score at ' : 'Peg one point for you at ') + field.closest('article').querySelector('h2').textContent);
    });
  }
</script><script type="application/json" id="font-licenses">${JSON.stringify([displayLicense, sansLicense]).replaceAll('<', '\\u003c')}</script></body></html>`

await mkdir(dirname(output), { recursive: true })
await writeFile(output, html, 'utf8')
console.log(`Wrote ${output}`)
