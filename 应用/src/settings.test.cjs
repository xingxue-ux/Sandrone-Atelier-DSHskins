// Test the local settings bridge without installing any application or touching a desktop.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const path = require('node:path')
;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: {width:920,height:650} })
    await page.route('**/*', route => route.request().url().startsWith('file:') ? route.continue() : route.abort())
    await page.addInitScript(() => {
      const state = {type:'state',dsh:true,codex:true,name:'旅行者',greeting:'',installed:true,selected:{dsh:true,codex:false}}
      let receive
      window.sent = []
      window.chrome ||= {}
      window.chrome.webview = {
        addEventListener(type, fn) { if(type==='message') receive = fn },
        postMessage(data) {
          window.sent.push(data)
          if(data.action==='apply') Object.assign(state,{name:data.name,greeting:data.greeting})
          setTimeout(()=>receive({data:{...state,picked:data.action==='detect'?'all':null}}),10)
        }
      }
    })
    await page.goto(pathToFileURL(path.join(__dirname,'../settings.html')).href)
    const field = id => page.locator('#'+id)
    await page.waitForFunction(()=>!document.querySelector('#apply').disabled)
    assert(await field('dsh').isChecked())
    assert(!await field('codex').isChecked())
    assert((await field('sample').textContent()).endsWith('，旅行者'))
    for(const [name,greeting,line] of [['小满','茶会该开始了','茶会该开始了，小满'],['','请坐。','请坐。'],['<em>','你好！','你好！<em>'],['$$&/','A"\\B','A"\\B，$$&/']]){
      await field('name').fill(name)
      await field('greeting').fill(greeting)
      assert.equal(await field('sample').textContent(),line)
      assert.equal(await field('sample').locator('*').count(),0)
      await field('apply').click()
      assert.deepEqual(await page.evaluate(()=>window.sent.at(-1)),{action:'apply',app:'',dsh:true,codex:false,name,greeting})
    }
    await field('dsh').uncheck()
    assert(await field('name').isDisabled())
    assert(await field('apply').isDisabled())
    await field('codex').check()
    await field('undo').click()
    assert.equal(await page.evaluate(()=>window.sent.at(-1).action),'undo')
    await field('detect').click()
    await page.waitForFunction(()=>document.querySelector('#dsh').checked)
    await field('name').fill('茶'.repeat(12))
    await field('greeting').fill('歇'.repeat(20))
    for(const [width,height] of [[920,650],[1024,768],[800,600],[700,540]]){
      await page.setViewportSize({width,height})
      const ok=await page.evaluate(()=>{
        const line=document.querySelector('#sample')
        return line.scrollWidth <= line.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth
      })
      assert(ok,width+'px')
    }
    console.log('OK: settings preview, selection, input safety, message payloads and narrow windows.')
  } finally {await browser.close()}
})().catch(e=>{ console.error(e);process.exitCode=1 })

