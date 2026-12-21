// Disposable accounts and an in-memory test double.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runtime} from '../lib/http.mjs'

const path=mkdtempSync(join(tmpdir(),'cups-assistant-'))
const calls=[]
const provider={
  generate:async(kind,msg)=>({chat:'我听着呢。',draft:msg[0].content,reply:'好，等你想说了，我再听。'})[kind]
}
assert.ok(provider)
const first='本来还挺开心的，他又把周末见面取消了。现在只想有人听我说。'
const second='其实我最期待的，是周末一起去河边散步。'
const mail='周末想和你一起去河边走走。'
const assistant={async generate(kind,msg,signal){
  const contents=msg.map(x=>x.content)
  assert.deepEqual(contents,[[first],[first,second],[second],[mail]][calls.length])
  calls.push(kind)
  const answer=await provider.generate(kind,msg,signal)
  console.log(kind,answer||'本机回退')
  return answer
}}
const app=runtime({path,port:0,assistant})
let browser
try {
  await new Promise(resolve=>app.start(resolve))
  const origin='http://127.0.0.1:'+app.server.address().port
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.name))
  page.on('request',r=>{if(!r.url().startsWith(origin+'/'))errors.push('浏览器外部请求')})
  page.setDefaultTimeout(6000)
  const $=sel=>page.locator(sel)
  const go=op=>$('[data-go="'+op+'"]:visible').first()
  const check=async()=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      [...document.querySelectorAll('.context, .toneRow')].every(x=>x.scrollWidth<=x.clientWidth+1)))
  }
  await page.goto(origin+'/trial')
  await $('.composer textarea').waitFor()
  assert.match(await $('.composer .scope').innerText(),/文字助手/)
  await page.setViewportSize({width:320,height:568})
  await go('more').click()
  await go('cloudAssist').waitFor()
  await $('[name=fontSize]').selectOption('20')
  await check()
  await go('close').click()
  await check()
  await page.setViewportSize({width:390,height:844})
  async function send(text) {
    await $('.composer textarea').fill(text)
    const done=page.waitForResponse(r=>r.url()===origin+'/api/chat',{timeout:18000})
    await $('.composer [aria-label="发送到私聊"]').click()
    assert.equal((await done).status(),200)
    await $('.composer textarea:placeholder-shown').waitFor()
    return $('.listener small').last().textContent()
  }
  assert.equal(await send(first),'文字助手')
  assert.equal(await send(second),'文字助手')
  await go('choose').click()
  await $('#sheet .choice').filter({hasText:second}).click()
  await $('[data-submit=draft] .submitRow .primary').click()
  await $('#body').waitFor({timeout:18000})
  assert.match(await $('#sheet .meta').first().innerText(),/文字助手/)
  assert.ok((await $('#body').inputValue()).trim())
  await $('#body').fill(mail)
  await $('[data-submit=edit] .usual .primary').click()
  await $('.proof button.primary.confirm').click()
  await $('#sheet').waitFor({state:'hidden'})
  await go('clock').click()
  await go('advance:35').click()
  await go('switch:1').click()
  await $('.letter').filter({hasText:mail}).first().waitFor()
  assert.ok(!(await $('#app').innerText()).includes('取消了'))
  await $('[data-go^="reply:"]:visible').first().click()
  await $('[data-go^="suggest:"]').click()
  await $('.suggestions .tip').waitFor({timeout:18000})
  assert.match(await $('.suggestions .tip small').innerText(),/文字助手/)
  assert.equal(await $('#replyText').inputValue(),'')
  await go('close').click()
  await $('#sheet').waitFor({state:'hidden'})
  await go('tab:chat').click()
  await $('.composer .scope').click()
  await go('cloudAssist').click()
  await $('[data-go="cloudAssist"][aria-checked="false"]').waitFor()
  await go('close').click()
  assert.equal(await send('我并不开心。'),'本机规则')
  await go('switch:0').click()
  await go('tab:chat').click()
  await $('.composer .scope').filter({hasText:'助手'}).waitFor()
  await check()
  assert.deepEqual(calls,['chat','chat','draft','reply'])
  assert.deepEqual(errors,[])
  console.log('双账号、两轮私聊、选段、确认投递、代拟、独立关闭及窄屏检查通过')
}finally {
  await browser?.close()
  await new Promise(resolve=>app.server.close(resolve))
  rmSync(path,{recursive:true,force:true})
}
