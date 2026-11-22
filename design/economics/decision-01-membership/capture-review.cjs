/* Local design evidence only; does not import or mutate the product app. */
const { chromium } = require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1119-907-0_26.1119.907.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const output = path.join(root, 'artifacts/economics/decision-01');
const base = 'http://192.168.1.243:5173/design/economics/decision-01-membership/';
const dimensions = [[390,844],[360,760],[844,390],[760,360]];
const check = (condition,message) => {if(!condition)throw new Error(message)};
async function interact(browser,report) {
  for (const option of ['a','b']) {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    page.on('request',r=>{if(r.method()!=='GET')report.nonGetRequests.push({name:`${option}-interaction`,method:r.method(),url:r.url()});});
    await page.goto(`${base}${option}.html`,{waitUntil:'networkidle'});
    if(option==='a') {
      await page.locator('[data-plan="free"]').click();
      check(await page.locator('#free-details').isVisible(),'A must expose Free benefits');
      await page.setViewportSize({width:844,height:390});
      check(await page.locator('[data-plan="free"]').getAttribute('aria-pressed')==='true','A must preserve plan on rotation');
      await page.locator('#continue').click();
      check(await page.locator('#free-confirmation').isVisible(),'A Free continuation must not open paid review');
      await page.keyboard.press('Escape');
      await page.locator('[data-plan="club"]').click();
      await page.locator('#continue').click();
      check(await page.locator('#review').isVisible(),'A Club must open preview review');
      check((await page.locator('#review').innerText()).includes('No purchase'),'A must clarify no purchase');
      await page.screenshot({path:path.join(output,'a-review-landscape.png')});
      await page.setViewportSize({width:390,height:844});
      check(await page.locator('#review').isVisible(),'A review must survive rotation');
      await page.screenshot({path:path.join(output,'a-review-portrait.png')});
      await page.locator('#review [data-close]').last().click();
      await page.locator('.free-button').click();
      check(await page.locator('#free-confirmation').isVisible(),'A free exit must remain available');
    } else {
      await page.locator('#continue-club').click();
      check(await page.locator('#review-view').isVisible(),'B Club must open preview review');
      check((await page.locator('#review-view').innerText()).includes('No purchase'),'B must clarify no purchase');
      await page.screenshot({path:path.join(output,'b-review-portrait.png')});
      await page.setViewportSize({width:844,height:390});
      check(await page.locator('#review-view').isVisible(),'B review must survive rotation');
      await page.screenshot({path:path.join(output,'b-review-landscape.png')});
      await page.locator('#review-free').click();
      check(!(await page.locator('#membership-sheet').isVisible()),'B free exit must dismiss sheet');
      check(await page.locator('#clubhouse').evaluate(e=>!e.inert),'B dismissal must restore context');
      await page.locator('#reopen').click();
      check(await page.locator('#offer-view').isVisible(),'B reopening must restore offer');
      await page.keyboard.press('Escape');
      check(!(await page.locator('#membership-sheet').isVisible()),'B Escape must dismiss sheet');
      await page.locator('#reopen').click();
      await page.locator('#close-sheet').click();
      check(!(await page.locator('#membership-sheet').isVisible()),'B close must dismiss sheet');
    }
    report.interactions.push({option,passed:true,checks:'Plan/offer review, free escape, rotation continuity, local-only actions'});
    await page.close();
  }
}
(async () => {
  await fs.mkdir(output, {recursive:true});
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const report = {capturedAt:new Date().toISOString(),screens:[],errors:[],nonGetRequests:[],interactions:[]};
  try {
    for (const option of ['a','b']) {
      for (const [width,height] of dimensions) {
        const name = `${option}-${width}x${height}`;
        const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
        page.on('pageerror',error=>report.errors.push({name,message:error.message}));
        page.on('request',r=>{if(r.method()!=='GET')report.nonGetRequests.push({name,method:r.method(),url:r.url()});});
        page.on('response',r=>{if(r.status()>=400)report.errors.push({name,status:r.status(),url:r.url()});});
        await page.goto(`${base}${option}.html`,{waitUntil:'networkidle'});
        await page.evaluate(()=>document.fonts.ready);
        await page.screenshot({path:path.join(output,`${name}.png`)});
        const metrics = await page.evaluate(()=>({
          viewport:{width:innerWidth,height:innerHeight},
          documentWidth:document.documentElement.scrollWidth,
          fonts:[...document.fonts].map(f=>({family:f.family,status:f.status})),
          brokenImages:[...document.images].filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src),
          visibleButtons:[...document.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {text:b.innerText||b.getAttribute('aria-label'),x:r.x,y:r.y,width:r.width,height:r.height,fontSize:getComputedStyle(b).fontSize}}).filter(b=>b.width&&b.height),
          scrollAreas:[...document.querySelectorAll('main,section,article,div')].filter(e=>e.clientHeight>0&&e.scrollHeight>e.clientHeight+1&&['auto','scroll'].includes(getComputedStyle(e).overflowY)).map(e=>({element:e.tagName,className:e.className,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight})),
        }));
        report.screens.push({name,...metrics});
        await page.close();
      }
    }
    for (const orientation of ['portrait','landscape']) {
      const page = await browser.newPage({viewport:{width:1000,height:1200},deviceScaleFactor:1});
      await page.goto(`${base}index.html?orientation=${orientation}`,{waitUntil:'networkidle'});
      for (const frame of page.frames()) await frame.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:path.join(output,`comparison-${orientation}.png`),fullPage:true});
      await page.close();
    }
    await interact(browser,report);
    await fs.writeFile(path.join(output,'geometry.json'),JSON.stringify(report,null,2));
    console.log(JSON.stringify({screens:report.screens.map(s=>({name:s.name,width:s.documentWidth,brokenImages:s.brokenImages,shortTargets:s.visibleButtons.filter(b=>b.height<48||b.width<48),scrollAreas:s.scrollAreas})),errors:report.errors,nonGetRequests:report.nonGetRequests,interactions:report.interactions,output},null,2));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
