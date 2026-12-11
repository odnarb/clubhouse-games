import { mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Use the workspace's Playwright installation or the Codex bundled runtime via NODE_PATH.
// Run after capturing the twelve screens and three matching card backs.
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.TABLE121_DESIGN_PLAYWRIGHT || 'playwright')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const output = join(root, 'artifacts/base-themes')
const title = 'Table 121 — Three base themes'

const themes = [
  {
    id: 'midnight', name: 'Midnight Marquetry',
    materials: 'Blue-black baize, ribbon mahogany and old gold',
    motif: 'Hemp-leaf lattice',
    detail: 'Interlocking lines give the deck a fine, even rhythm. Against blue-black cloth, old gold draws the eye to the edge of the deck.',
    colors: [['Baize', '#192D34'], ['Mahogany', '#75492D'], ['Old gold', '#C7A467']],
  },
  {
    id: 'prairie', name: 'Prairie Card Room',
    materials: 'Evergreen baize, honey maple and cinnabar',
    motif: 'Pieced diamond',
    detail: 'A quilt-inspired diamond gives the back a strong center. The warm maple board and evergreen playing field carry the same contrast into the room.',
    colors: [['Baize', '#183B2F'], ['Maple', '#D1A76A'], ['Cinnabar', '#B33C2F']],
  },
  {
    id: 'celadon', name: 'Celadon & Honey',
    materials: 'Celadon baize, honey wood and dark green ink',
    motif: 'Framed botanicals',
    detail: 'A reversible botanical silhouette sits inside a fine frame. Dark green ink gives the pale room definition beside the honey-colored wood.',
    colors: [['Baize', '#C9D7C6'], ['Honey wood', '#9D6036'], ['Green ink', '#23382F']],
  },
]

const screens = ['game-portrait', 'game-landscape', 'lobby-portrait', 'lobby-landscape', 'back']
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const dataUrl = (mime, bytes) => `data:${mime};base64,${bytes.toString('base64')}`

async function loadScreen(theme, name) {
  const filename = `${theme.id}-${name}.png`
  const png = await readFile(join(output, filename))
  if (!png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) throw new Error(`Invalid PNG: ${filename}`)
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  if ((name.endsWith('portrait') && height <= width) || (name.endsWith('landscape') && width <= height)) {
    throw new Error(`Unexpected orientation for ${filename}: ${width} × ${height}`)
  }
  return [name, { url: dataUrl('image/png', png), width, height }]
}

function image(theme, key, className) {
  const { url, width, height } = theme.images[key]
  const description = key === 'back' ? 'card back' : key.replace('-', ', ')
  return `<img class="${className}" src="${url}" width="${width}" height="${height}" alt="${escape(theme.name)} • ${description}">`
}

function palette(theme, compact = false) {
  return `<ul class="palette${compact ? ' compact' : ''}">${theme.colors.map(([label, color]) =>
    `<li><i style="background:${color}"></i><span>${label}<small>${color}</small></span></li>`).join('')}</ul>`
}

function spread(theme, section, pageNumber) {
  const isGame = section === 'game'
  const sectionTitle = isGame ? 'Game table' : 'Table discovery'
  const lower = isGame
    ? `<div class="deck-subject">${image(theme, 'back', 'deck')}</div>
       <div class="deck-copy"><p class="caption">Card back</p><h2>${theme.motif}</h2><p>${theme.detail}</p></div>`
    : `<div class="materials"><h2>Room palette</h2>${palette(theme)}</div>`
  return `<section class="spread">
    <header class="page-head"><div><h1>${escape(theme.name)}</h1><p>${theme.materials}</p></div><span class="section-name">${sectionTitle}</span></header>
    <div class="page-grid">
      <figure class="portrait"><figcaption>Portrait</figcaption>${image(theme, `${section}-portrait`, 'capture')}</figure>
      <div class="right">
        <figure class="landscape"><figcaption>Landscape</figcaption>${image(theme, `${section}-landscape`, 'capture')}</figure>
        <div class="annotation ${isGame ? 'deck-study' : ''}">${lower}</div>
      </div>
    </div>
    <footer><span>Table 121</span><span>${pageNumber} / 6</span></footer>
  </section>`
}

function overview() {
  const columns = themes.map(theme => `<article>
    <h2>${escape(theme.name)}</h2><p class="sub">${theme.materials}</p>
    <div class="overview-stage">
      ${image(theme, 'game-portrait', 'overview-game')}
      <div class="specimen">${image(theme, 'back', 'overview-back')}<p>${theme.motif}</p>${palette(theme, true)}</div>
    </div>
  </article>`).join('')
  return `<main class="overview"><header><h1>Table 121</h1><p>Table &amp; deck studies</p></header><div class="overview-grid">${columns}</div></main>`
}

const [serif, sans] = await Promise.all([
  readFile(join(root, 'node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2')),
  readFile(join(root, 'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')),
])
const css = `
  @font-face{font-family:Instrument;src:url(${dataUrl('font/woff2', serif)}) format('woff2');font-weight:400}
  @font-face{font-family:Geist;src:url(${dataUrl('font/woff2', sans)}) format('woff2');font-weight:100 900}
  *{box-sizing:border-box} html,body,h1,h2,p,ul,figure{margin:0;padding:0} body{background:#f2efe6;color:#242a25;font-family:Geist,sans-serif}
  h1,h2{font-family:Instrument,Georgia,serif;font-weight:400;letter-spacing:-.023em;line-height:1}
  .overview,.spread{background:#f2efe6;width:1320px}
  .spread{height:948px;padding:38px 48px 22px;display:flex;flex-direction:column;break-after:page}
  .spread:last-child{break-after:auto}
  .page-head,.overview header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.5px solid #897f69}
  .page-head{padding-bottom:19px}.page-head h1{font-size:66px}.page-head p,.sub{font-size:18px;color:#4e5148;line-height:1.45}
  .page-head p{margin-top:6px}.section-name,.overview header p{font-family:Instrument,Georgia,serif;font-size:33px;letter-spacing:-.015em}
  .page-grid{display:grid;grid-template-columns:347px 1fr;column-gap:61px;flex:1;min-height:0;padding:19px 0 24px}
  figcaption,.caption,.compact span{font-size:15px;color:#4f5148;line-height:1.35}
  figcaption{margin-bottom:9px}.portrait,.landscape{min-height:0;display:flex;flex-direction:column;align-items:flex-start}
  .capture{display:block;object-fit:contain;object-position:top left;max-width:100%;min-height:0;height:auto;width:auto}
  .portrait .capture{flex:0 1 auto;max-height:calc(100% - 30px)}
  .right{display:flex;flex-direction:column;min-width:0;min-height:0}
  .landscape .capture{width:100%;max-height:411px}
  .annotation{flex:1;min-height:0;margin-top:26px;border-top:1px solid #bbb39f;padding-top:20px;display:flex;align-items:center;gap:38px}
  .deck-subject{align-self:stretch;display:flex;align-items:center;justify-content:center;flex:none;width:175px;min-height:0}
  .deck{width:auto;height:auto;max-height:100%;max-width:100%;object-fit:contain}
  .deck,.overview-back{border-radius:6% / 4.3%}
  .deck-copy{min-width:0;max-width:490px}.deck-copy h2,.materials h2{font-size:46px;margin:4px 0 10px}
  .deck-copy p:last-child{font-size:21px;line-height:1.45;color:#41473e;max-width:43ch}
  .materials{width:100%}.materials h2{margin:0 0 24px}.palette{display:flex;list-style:none;gap:22px}
  .palette li{flex:1}.palette i{display:block;width:100%;height:21px;margin-bottom:9px}
  .palette span{font-size:18px;line-height:1.28}.palette small{font-size:14px;display:block;color:#55594c;margin-top:3px;font-variant-numeric:tabular-nums}
  footer{border-top:1px solid #a39b87;padding-top:12px;display:flex;justify-content:space-between;
    font-variant-numeric:tabular-nums;color:#535448;font-size:15px}footer span:first-child{font-size:20px;font-family:Instrument,serif}
  .overview{width:1600px;padding:34px 42px 40px}
  .overview header{padding-bottom:17px}.overview h1{font-size:76px}
  .overview-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px;padding-top:28px}
  .overview h2{font-size:49px;line-height:1.08;white-space:nowrap}.sub{font-size:17px;margin:5px 0 20px}
  .overview-stage{display:grid;grid-template-columns:minmax(0,1fr) 124px;gap:20px;align-items:center}
  .overview-game{width:100%;height:auto;display:block}.overview-back{max-width:124px;width:auto;max-height:230px;height:auto;display:block;margin:0 auto 12px}
  .specimen>p{font-family:Instrument,serif;font-size:24px;line-height:1.1;color:#333d34}
  .compact{flex-direction:column;gap:12px;margin-top:29px}.compact li{display:flex;gap:9px;align-items:flex-start}
  .compact i{width:13px;height:13px;flex:none;margin:4px 0 0}.compact span{font-size:15px}.compact small{font-size:12px;margin:1px 0 0}
  @page{size:1320px 948px;margin:0}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
`

const documentFor = body => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${css}</style></head><body>${body}</body></html>`
async function render(page, body) {
  await page.setContent(documentFor(body))
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(img => img.decode()))
  })
}

await mkdir(output, { recursive: true })
await Promise.all(themes.map(async theme => {
  theme.images = Object.fromEntries(await Promise.all(screens.map(key => loadScreen(theme, key))))
}))
const browser = await chromium.launch({
  channel: process.env.TABLE121_DESIGN_CHROMIUM ? undefined : 'chrome',
  executablePath: process.env.TABLE121_DESIGN_CHROMIUM || undefined,
  headless: true,
})
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })
  await render(page, overview())
  await page.locator('.overview').screenshot({ path: join(output, 'Table-121-Three-Directions.jpg'), type: 'jpeg', quality: 91 })
  const spreads = themes.flatMap((theme, index) => ['game', 'lobby'].map((section, side) => spread(theme, section, index * 2 + side + 1)))
  await render(page, spreads.join(''))
  const issues = await page.evaluate(() => {
    const findings = []
    if (document.images.length !== 15) findings.push('Expected twelve screens and three deck studies.')
    for (const section of document.querySelectorAll('.spread')) {
      const footerTop = section.querySelector('footer').getBoundingClientRect().top
      const annotationTop = section.querySelector('.annotation').getBoundingClientRect().top
      const sectionBounds = section.getBoundingClientRect()
      for (const item of section.querySelectorAll('img,figcaption,.deck-copy,.materials')) {
        const bounds = item.getBoundingClientRect()
        if (bounds.height <= 0 || bounds.right > sectionBounds.right || bounds.bottom > footerTop + 1) {
          findings.push(`Clipped content on ${section.querySelector('h1').textContent}: ${item.className}`)
        }
      }
      if (section.querySelector('.landscape img').getBoundingClientRect().bottom > annotationTop + 1) {
        findings.push(`Landscape capture overlaps detail on ${section.querySelector('h1').textContent}.`)
      }
    }
    return findings
  })
  if (issues.length) throw new Error(issues.join('\n'))
  for (const [index, theme] of themes.entries()) {
    await page.locator('.spread').nth(index * 2).screenshot({ path: join(output, `${theme.id}-study.jpg`), type: 'jpeg', quality: 91 })
  }
  await page.pdf({ path: join(output, 'Table-121-Base-Themes.pdf'), preferCSSPageSize: true, printBackground: true, tagged: true })
} finally {
  await browser.close()
}
console.log('Rendered three direction sheets, the three-way comparison and the six-page PDF from 15 source images.')
