// Local-only mobile simulation. No production credentials, data, or provider.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runtime} from '../lib/http.mjs'
import {digest,id} from '../lib/storage.mjs'

const path=mkdtempSync(join(tmpdir(),'cups-views-'))
const codes=[id(),id()],site={slots:codes.map(digest)}
const app=runtime({path,port:0,site})
let browser
try{
  await new Promise(resolve=>app.start(resolve))
  const origin='http://127.0.0.1:'+app.server.address().port
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
  const errors=[]
  const user={login:id(),password:id()}
  async function login(width,fresh){
    const page=await browser.newPage({viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true})
    page.on('pageerror',e=>errors.push(e.name))
    page.on('request',r=>{if(!r.url().startsWith(origin+'/'))errors.push('external')})
    page.setDefaultTimeout(9500)
    await page.goto(origin)
    await page.locator('[data-go="register"]').waitFor()
    assert.equal(await page.locator('[data-go="demo"]').count(),0)
    const action=fresh?'register':'login'
    await page.locator('[data-go="'+action+'"]').click()
    const form=page.locator('[data-submit="'+action+'"]')
    const fields=fresh?{...user,name:'甲',activation:codes[0]}:user
    for(const [name,value] of Object.entries(fields))await form.locator('[name="'+name+'"]').fill(value)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await form.locator('.submitRow .primary').click()
    if(fresh){
      await page.locator('[data-go="invite"]').waitFor()
      await page.locator('#sheet [data-go="close"]').first().click()
    }
    await page.locator('.composer textarea').waitFor()
    return page
  }
  const a=await login(320,true),b=await login(390,false)
  const empty=()=>b.waitForResponse(r=>r.url()===origin+'/api/state'&&r.status()===204)
  await empty()
  const text='今天去江边走了走。',unsent='这句只在输入框里'
  await b.locator('.composer textarea').fill(unsent)
  await a.locator('.composer textarea').fill(text)
  const afterSend=a.waitForResponse(r=>r.url()===origin+'/api/chat')
  await a.locator('.composer [aria-label="发送到私聊"]').click()
  const sent=await afterSend
  assert.equal(sent.status(),200)
  assert.ok((await sent.json()).cursor)
  const next=await a.waitForResponse(r=>r.url()===origin+'/api/state')
  assert.equal(next.status(),204)
  await b.locator('.spoken').filter({hasText:text}).waitFor()
  await empty()
  assert.equal(await b.locator('.composer textarea').inputValue(),unsent)
  assert.equal(await b.locator('.spoken').filter({hasText:text}).count(),1)
  assert.deepEqual(errors,[])
  console.log('OK: 320 activation, 390 login, 204 → changed → 204, no duplicates, unsent input intact')
}finally{
  await browser?.close()
  await new Promise(resolve=>app.server.close(resolve))
  rmSync(path,{recursive:true,force:true})
}
