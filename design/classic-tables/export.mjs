import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const designDir = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(designDir, '../..')
const destination = join(rootDir, 'artifacts/classic-tables/Table-121-Classic-Tables.html')
const walnutPath = '../../src/assets/fireside/walnut.webp'

function substitute(text, marker, replacement) {
  if (!text.includes(marker)) throw new Error(`Export template is missing ${marker}`)
  return text.replace(marker, () => replacement)
}

const bundle = await build({
  absWorkingDir: designDir,
  stdin: {
    // Load the study's overrides after the production card styles imported by table.tsx.
    contents: `import './table.tsx'; import './table.css'`,
    resolveDir: designDir,
    sourcefile: 'classic-tables-entry.js',
  },
  bundle: true,
  write: false,
  outfile: 'table.js',
  format: 'iife',
  platform: 'browser',
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.png': 'dataurl', '.webp': 'dataurl', '.woff2': 'dataurl' },
})

const js = bundle.outputFiles.find(file => file.path.endsWith('.js')).text
const css = bundle.outputFiles.find(file => file.path.endsWith('.css')).text
const packages = ['react', 'react-dom', 'scheduler', '@fontsource/cinzel', '@fontsource/cormorant-garamond', '@fontsource-variable/geist']
const licenses = await Promise.all(packages.map(async name => ({
  name,
  license: await readFile(join(rootDir, 'node_modules', name, 'LICENSE'), 'utf8'),
})))
const [template, boardSource, walnut] = await Promise.all([
  readFile(join(designDir, 'index.html'), 'utf8'),
  readFile(join(designDir, 'board.js'), 'utf8'),
  readFile(resolve(designDir, walnutPath)),
])

const board = substitute(boardSource, JSON.stringify(walnutPath), `"data:image/webp;base64,${walnut.toString('base64')}"`)
let html = substitute(template, '<link rel="stylesheet" href="./table.css" />', `<style>${css}</style>`)
html = substitute(html, '<script src="./board.js"></script>', `<script>${board}</script>`)
html = substitute(html, '<script type="module" src="./table.tsx"></script>', `<script>${js}</script>`)
html = substitute(html, '</body>', `<script type="application/json" id="third-party-licenses">${JSON.stringify(licenses).replaceAll('<', '\\u003c')}</script>\n  </body>`)

await mkdir(dirname(destination), { recursive: true })
await writeFile(destination, html, 'utf8')
console.log(`Wrote ${destination} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MiB)`)
