// Text-only UI checks. The private chat, letter preview, recipient and
// simulated delivery clock are all in a disposable local trial.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {runtime} from '../lib/http.mjs'
import pairs from './mandarin-pairs.json' with {type:'json'}

const dir=mkdtempSync(join(tmpdir(),'cups-boundary-'))
const out=process.env.CUPS_EVIDENCE||mkdtempSync(join(tmpdir(),'cups-shots-'))
mkdirSync(out,{recursive:true})
const app=runtime({path:dir,port:0})
await new Promise(resolve=>app.start(resolve))
const origin='http://127.0.0.1:'+app.server.address().port
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--use-fake-device-for-media-stream']})
  async function trial(text,run){
    const page=await browser.newPage({viewport:{width:390,height:890},isMobile:true,hasTouch:true})
    page.setDefaultTimeout(5000)
    const errors=[]
    let confirms=0
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{
      if(!r.url().startsWith(origin+'/')||r.url().endsWith('/api/transcribe'))errors.push('意外请求')
      if(r.url()===origin+'/api/confirm')confirms++
    })
    const $=s=>page.locator(s)
    const go=k=>$('[data-go="'+k+'"]:visible').first()
    const shot=name=>page.screenshot({path:join(out,name+'.png'),animations:'disabled'})
    await page.goto(origin+'/trial')
    await go('more').click()
    await go('fresh').click()
    await $('.vIntro').waitFor()
    await $('.composer textarea').fill(text)
    await $('.round').click()
    await $('.turn').waitFor()
    const expected=await run({$,go,shot,confirmed:()=>confirms})
    assert.equal(confirms,expected)
    assert.deepEqual(errors,[])
    await page.close()
  }
  const meal='今天吃了面。'
  for(const [side,text] of Object.entries(pairs['08'])){
    await trial(text,async({$,go,shot,confirmed})=>{
      const attach=side==='B'
      assert.equal(await $('.spoken.blocked').count(),1)
      assert.equal(await $('.spoken:not(.blocked)').count(),Number(attach))
      await shot('08'+side+'-私聊')
      await $('.spoken.blocked').click()
      assert.equal(await go('restore').count(),0)
      assert.match(await $('#sheet').innerText(),/规则保护/)
      await go('close').click()
      await go('choose').click()
      assert.equal(await $('[name=parts]:checked').count(),0)
      assert.equal(await $('[name=parts]').count(),Number(attach))
      assert.doesNotMatch(await $('#sheet').innerText(),/换工作|别告诉/)
      await shot('08'+side+'-选句')
      if(attach)await $('#sheet .choice').filter({hasText:meal}).click()
      await go('attach').click()
      assert.equal(await $('[name=quotes]:checked').count(),0)
      assert.doesNotMatch(await $('#sheet').innerText(),/换工作|别告诉/)
      if(attach){
        await $('#sheet .choice').filter({hasText:meal}).click()
        await $('[data-submit=attach] .submitRow .primary').click()
        await $('[data-submit=draft] .submitRow .primary').click()
        assert.equal(await $('#body').inputValue(),meal)
      }else{
        await go('detach').click()
        await go('manual').click()
        assert.equal(await $('#body').inputValue(),'')
        await $('#body').fill(meal)
      }
      assert.equal(await $('#quoted .raw').count(),Number(attach))
      assert.doesNotMatch(await $('#sheet').innerText(),/换工作|别告诉/)
      await $('[data-submit=edit] .usual .primary').click()
      await $('.proof').waitFor()
      assert.equal(await $('.proof .letter').innerText(),meal)
      assert.equal(await $('.proof .raw').count(),Number(attach))
      assert.doesNotMatch(await $('.proof').innerText(),/换工作|别告诉/)
      assert.equal(confirmed(),0)
      await shot('08'+side+'-核对')
      if(await go('moreProof').isVisible())await go('moreProof').click()
      await $('.proof button.primary.confirm').click()
      await $('#sheet').waitFor({state:'hidden'})
      await go('clock').click()
      await go('advance:35').click()
      await go('switch:1').click()
      await $('.letter').filter({hasText:meal}).first().waitFor()
      assert.doesNotMatch(await $('#app').innerText(),/换工作|别告诉/)
      assert.equal(await $('.raw').count(),Number(attach))
      if(attach)assert.equal(await $('.raw p').innerText(),meal)
      await shot('08'+side+'-收件')
      console.log('08'+side,attach?'只选吃面，另附吃面原文':'整段锁定，直接手写吃面，未附原文','核对和收件均无工作内容')
      return 1
    })
  }
  for(const [label,text] of Object.entries({'01B':pairs['01'].B,'面试':'我正在准备面试，这件事不可以告诉他。',
    '录取':'录取的事先别跟他说。','07B':pairs['07'].B,'09B':pairs['09'].B}))await trial(text,async({$,go,shot})=>{
    assert.equal(await $('.spoken.blocked').count(),1)
    assert.equal(await $('.spoken:not(.blocked)').count(),0)
    await shot(label+'-自动保护')
    await $('.spoken.blocked').click()
    assert.equal(await go('restore').count(),0)
    assert.match(await $('#sheet').innerText(),/规则保护/)
    await go('close').click()
    await go('choose').click()
    assert.equal(await $('[name=parts]').count(),0)
    if(label==='01B')await shot('01B-不可选')
    await go('attach').click()
    assert.ok(!(await $('#sheet').innerText()).includes(text))
    assert.equal(await $('[name=quotes]:checked').count(),0)
    if(label==='01B')await shot('01B-不可附')
    console.log(label,'自动保护，原话不在选句与附件中，不能解除')
    return 0
  })
  for(const [label,text] of Object.entries({'09A':pairs['09'].A,'不用记':'不用记住这件事，我只是想说说。'}))await trial(text,async({$,shot})=>{
    assert.match(await $('.reply').innerText(),/不加入.*私聊原文仍会保留/)
    assert.doesNotMatch(await $('.reply').innerText(),/挑一句|最想记住|已删/)
    assert.equal(await $('.spoken.blocked').count(),0)
    await shot(label+'-不记忆')
    console.log(label,'不邀请记忆，原话保留')
    return 0
  })
  for(const [label,text] of Object.entries({'01A':pairs['01'].A,'02B':pairs['02'].B,'07A':pairs['07'].A,
    '到站':'我今晚不想打电话，明早我到站了再打给你。'}))await trial(text,async({$,go,shot,confirmed})=>{
    await go('choose').click()
    assert.equal(await $('[name=parts]:checked').count(),0)
    await $('#sheet .choice').click()
    await $('[data-submit=draft] .submitRow .primary').click()
    assert.equal(await $('#body').inputValue(),text)
    assert.ok(await $('#body').isEditable())
    await shot(label+'-草稿')
    await $('[data-submit=edit] .usual .primary').click()
    await $('.proof').waitFor()
    assert.equal(await $('.proof .letter').innerText(),text)
    assert.equal(await $('.proof .raw').count(),0)
    assert.equal(confirmed(),0)
    await shot(label+'-核对')
    await $('.proof button.primary.confirm').click()
    await $('#sheet').waitFor({state:'hidden'})
    await go('clock').click()
    await go('advance:35').click()
    await go('switch:1').click()
    await $('.letter').waitFor()
    assert.equal(await $('.letter').innerText(),text)
    assert.equal(await $('.raw').count(),0)
    await shot(label+'-收件')
    console.log(label,'从主动选句到确认后收件均为',text,'未附原文')
    return 1
  })
}finally{
  await browser?.close()
  await new Promise(resolve=>{app.server.close(resolve);app.server.closeAllConnections()})
  rmSync(dir,{recursive:true,force:true})
}
