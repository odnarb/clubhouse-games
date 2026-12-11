import { build } from 'esbuild'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

// Build a local, static design frame for Chromium. The deliverables are PNGs.
const here=dirname(fileURLToPath(import.meta.url))
const root=resolve(here,'../..')
const out=join(root,'artifacts/base-themes')
const work=join(root,'artifacts/base-theme-work')
await Promise.all([mkdir(out,{recursive:true}),mkdir(work,{recursive:true})])
const buildDir=await mkdtemp(join(work,'frame-'))
await build({
  entryPoints:[join(here,'frame.tsx')],bundle:true,platform:'browser',jsx:'automatic',
  outfile:join(buildDir,'frame.js'),minify:true,
  loader:{'.webp':'dataurl','.png':'dataurl','.woff2':'dataurl'},
  define:{'process.env.NODE_ENV':'"production"'},
})
await writeFile(join(buildDir,'index.html'),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="frame.css"><title>Table 121 design frame</title><body><div id="root"></div><script src="frame.js"></script></body></html>')
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.TABLE121_DESIGN_PLAYWRIGHT || 'playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.TABLE121_DESIGN_CHROMIUM || undefined})
const result=[]
try{
  const page=await browser.newPage({deviceScaleFactor:2})
  const failures=[]
  page.on('pageerror',error=>failures.push(error.message))
  page.on('requestfailed',request=>failures.push(request.url()+' '+request.failure()?.errorText))
  const url=pathToFileURL(join(buildDir,'index.html')).href
  for(const theme of ['midnight','prairie','celadon']){
    for(const view of ['game','lobby','back']){
      await page.goto(url+'?theme='+theme+'&view='+view)
      await page.locator(view==='game'?'.bt-game':view==='lobby'?'.lobby':'.bt-proof-back').waitFor()
      await page.evaluate(()=>document.fonts.ready)
      if(view==='back'){
        await page.setViewportSize({width:280,height:392})
        await page.addStyleTag({content:'.bt-proof-back{width:100%;height:100%;filter:none}'})
        await page.locator('.bt-proof-back').screenshot({path:join(out,theme+'-back.png')})
        continue
      }
      for(const [w,h,orient] of [[360,740,''],[740,360,''],[390,844,'portrait'],[844,390,'landscape']]){
        await page.setViewportSize({width:w,height:h})
        const selectors=view==='game'?['.bt-title','.bt-scores','.bt-trick','.bt-hand','.bt-actions',w>h?'.bt-board-v':'.bt-board-h']:['.lobby-room','.lobby-room-title','.lobby-directory-head','.lobby-seats','.lobby-watching','.lobby-nav']
        const errors=await page.evaluate(selectors=>selectors.flatMap(selector=>{
          const elem=document.querySelector(selector),r=elem.getBoundingClientRect()
          return (r.width<1||r.height<1||r.y<-.5||r.x<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)?[selector+' '+JSON.stringify(r.toJSON())]:[]
        }),selectors)
        assert.deepEqual(errors,[],theme+' '+view+' '+w+'x'+h+': '+errors.join(' | '))
        if(orient) await page.screenshot({path:join(out,[theme,view,orient].join('-')+'.png'),animations:'disabled'})
        result.push([theme,view,w,h])
      }
    }
  }
  assert.deepEqual(failures,[])
}finally{await browser.close()}
console.log(result.length+' viewport checks passed. Wrote twelve screens and three individual card backs.')
