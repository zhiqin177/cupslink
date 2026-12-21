// Isolated Chrome. Feed the public virtual mic and stub only the decoded text,
// so timing, phrase length and cancellations are repeatable. No live accounts.
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright-core'
import {runtime} from '../lib/http.mjs'
import {dwell} from '../public/gesture.js'
import pairs from './mandarin-pairs.json' with {type:'json'}

const root=join(import.meta.dirname,'..')
const out=process.env.CUPS_EVIDENCE||mkdtempSync(join(tmpdir(),'cups-shots-'))
mkdirSync(out,{recursive:true})
const dir=mkdtempSync(join(tmpdir(),'cups-countdown-'))
const app=runtime({path:dir,port:0})
await new Promise(resolve=>app.start(resolve))
const origin='http://127.0.0.1:'+app.server.address().port
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--disable-background-networking','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture='+join(root,'.models/sensevoice-int8-20240717/test_wavs/zh.wav')
  ]})
  console.log('Chrome',browser.version(),'虚拟麦克风，模拟转写回包，独立临时库')
  const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(6000)
  const errors=[],sent=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
    if(!r.url().startsWith(origin+'/'))errors.push('非回环请求')
    if(r.url()===origin+'/api/chat')sent.push(r.postDataJSON().text)
    if(r.url()===origin+'/api/confirm')errors.push('意外寄信')
  })
  let response=pairs['12'].B,latency=0
  await page.route('**/api/transcribe',async route=>{
    const text=response
    if(latency)await new Promise(resolve=>setTimeout(resolve,latency))
    await route.fulfill({status:200,json:{text}}).catch(()=>{})
  })
  await page.addInitScript(()=>{
    localStorage.setItem('cups-font','20')
    const query=navigator.permissions.query.bind(navigator.permissions)
    navigator.permissions.query=x=>x.name==='microphone'&&window.denied?Promise.resolve({state:'denied'}):query(x)
    window.historyCounters=[]
    window.chatTimes=[]
    const send=window.fetch
    window.fetch=(url,...args)=>{
      if(url==='/api/chat')chatTimes.push(Date.now())
      return send(url,...args)
    }
    // Keep references only in the isolated test. Detect intermediate counters,
    // replacement of controls and mutations of the non-ticking live region.
    let prior
    new MutationObserver(()=>{
      const n=document.querySelector('.vSeconds')
      if(!n)return
      if(n!==prior){
        prior=n
        const stage=n.closest('.vStage')
        const live=stage.querySelector('.vCopy [role=status]')
        window.observed=[stage,stage.querySelector('.vResult'),stage.querySelector('[data-v=edit]'),live,n]
        const log={start:Date.now(),values:[],liveChanges:0}
        historyCounters.push(log)
        new MutationObserver(()=>log.liveChanges++).observe(live,{childList:true,subtree:true,characterData:true})
      }
      const log=historyCounters.at(-1)
      if(log.values.at(-1)!==Number(n.textContent))log.values.push(Number(n.textContent))
    }).observe(document,{subtree:true,childList:true,characterData:true})
  })
  const $=s=>page.locator(s)
  const go=k=>$('[data-go="'+k+'"]:visible').first()
  const button=k=>$('[data-v='+k+']')
  const field=$('.composer textarea')
  const number=$('.vSeconds')
  const wait=ms=>page.waitForTimeout(ms)
  const hidden=()=>$('.vStage:visible').waitFor({state:'hidden'})
  const shot=async name=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:join(out,name+'.png'),animations:'disabled'})
  }
  const nCounters=()=>page.evaluate(()=>historyCounters.length)
  const latest=()=>page.evaluate(()=>historyCounters.at(-1))
  const clock=()=>page.evaluate(()=>Date.now()-historyCounters.at(-1).start)
  const expectFill=async text=>{
    await hidden()
    assert.equal(await field.inputValue(),text)
  }
  async function hold(ms=760){
    const r=await $('.vHold').boundingBox()
    await page.mouse.move(r.x+32,r.y+r.height/2)
    await page.mouse.down()
    await $('.vStage.recording').waitFor()
    await wait(ms)
    await page.mouse.up()
  }
  async function review(value){
    response=value
    await hold()
    await number.waitFor()
    assert.equal(await $('.vResult').innerText(),value)
    assert.ok(await number.evaluate(n=>n.parentElement.getAttribute('aria-hidden')==='true'))
    assert.match(await $('.vCopy .sr').textContent(),/^\d+ 秒后只发到自己的私聊。$/)
    assert.ok(await $('.vStage').evaluate(s=>s.scrollHeight<=s.clientHeight+1&&s.scrollWidth<=s.clientWidth+1))
    assert.equal((await latest()).values[0],Math.ceil(dwell(value)/1000))
  }
  async function stable(){
    assert.ok(await page.evaluate(()=>observed.every(el=>el.isConnected)&&document.activeElement===observed[2]))
    assert.equal((await latest()).liveChanges,0)
  }
  await page.goto(origin+'/trial')
  await button('mic').waitFor()
  assert.equal(await field.evaluate(e=>getComputedStyle(e).fontSize),'20px')
  const first=pairs['06'].A,name=pairs['12'].B
  await review(first)
  await shot('320-3')
  await button('edit').focus()
  await page.waitForFunction(()=>document.querySelector('.vSeconds')?.textContent==='1')
  await stable()
  await shot('320-1')
  await page.waitForFunction(()=>chatTimes.length===1)
  const spent=await page.evaluate(()=>chatTimes[0]-historyCounters[0].start)
  assert.ok(spent>=dwell(first))
  assert.deepEqual((await latest()).values,[3,2,1])
  await $('.turn').filter({hasText:first}).waitFor()
  assert.deepEqual(sent,[first])
  console.log('320×568，20px，3→2→1，提交一次，首帧 DOM 至请求',spent,'ms，按钮、终稿节点、焦点和读屏提示保持')
  for(const op of ['edit','cancel']){
    await review(name)
    const b=await button(op).boundingBox()
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2)
    await wait(2820-await clock())
    await page.mouse.down()
    const pressed=await clock()
    assert.ok(pressed<3000&&pressed>=2750)
    assert.equal(await number.count(),0)
    if(op==='edit'){
      assert.match(await $('.vCopy').innerText(),/只回填/)
      await shot('320-按下编辑')
    }
    await wait(450)
    await page.mouse.up()
    assert.deepEqual(sent,op==='edit'?[first]:[first,pairs['12'].A])
    await expectFill(op==='edit'?name:'')
    if(op==='edit'){
      await field.fill(pairs['12'].A)
      await shot('320-改字')
      await field.press('Control+Enter')
      await $('.turn').filter({hasText:pairs['12'].A}).waitFor()
      assert.deepEqual(sent,[first,pairs['12'].A])
    }
    console.log(op,'在截止前',3000-pressed,'ms 按下，过期后抬起，未自动提交')
  }
  const baseline=await nCounters()
  response='周五要去图书馆，晚饭后再去公园散步。'.repeat(10)
  await hold()
  await expectFill(response)
  await shot('320-长文回填')
  await field.fill('')
  response=pairs['06'].A
  async function mic(){
    await button('mic').click()
    await $('.vStage.handsfree').waitFor()
    await wait(750)
  }
  await mic()
  await button('finish').click()
  await expectFill(response)
  const seed='还没写完的文字'
  await field.fill(seed)
  await field.evaluate(el=>el.setSelectionRange(2,4))
  await mic()
  await button('cancel').click()
  await expectFill(seed)
  assert.deepEqual(await field.evaluate(el=>[el.selectionStart,el.selectionEnd]),[2,4])
  assert.ok(await $('.round').isEnabled())
  await mic()
  await button('finish').click()
  await $('.vStage.conflict').waitFor()
  await button('insert').click()
  await expectFill(seed.slice(0,4)+response+seed.slice(4))
  await field.fill('')
  await page.evaluate(()=>window.denied=true)
  await button('mic').click()
  await $('.vStage.trouble').waitFor()
  await button('type').click()
  await page.evaluate(()=>window.denied=false)
  latency=1300
  response=name
  await hold()
  await button('edit').click()
  await expectFill(name)
  await field.fill('')
  await hold()
  await button('cancel').click()
  await wait(1400)
  await expectFill('')
  assert.equal(await nCounters(),baseline)
  console.log('长文、点麦、草稿取消与选区、手动插入、拒绝权限、转写中编辑或取消均无倒计时')
  await page.setViewportSize({width:1280,height:800})
  await go('more').click()
  await $('[name=fontSize]').selectOption('16')
  await go('close').click()
  await wait(160)
  latency=0
  const long=pairs['13'].A.replace('吃吧，','吃吧。')
  await review(long)
  await button('edit').focus()
  await shot('桌面-长句')
  await wait(1700)
  await stable()
  const count=await page.evaluate(()=>chatTimes.length)
  await page.evaluate(()=>document.dispatchEvent(new PointerEvent('pointerup',{pointerId:1,bubbles:true})))
  await page.waitForFunction(n=>chatTimes.length>n,count)
  const elapsed=await page.evaluate(()=>chatTimes.at(-1)-historyCounters.at(-1).start)
  assert.ok(elapsed>=dwell(long))
  await $('.turn').filter({hasText:'我先去图书馆'}).waitFor()
  const record=await latest()
  assert.equal(record.liveChanges,0)
  assert.deepEqual(record.values,[6,5,4,3,2,1])
  console.log('桌面 1280×800，16px，13A 依次',record.values.join('→'),'原截止',dwell(long),'ms，实际',elapsed,'ms，重复抬手仍只一次')
  const max='今天下班准备先去图书馆，再到菜市场看看。'.repeat(4)+'晚些回家。'
  assert.equal(dwell(max),12000)
  await review(max)
  await shot('桌面-12')
  await page.waitForFunction(n=>chatTimes.length>n,count+1,{timeout:14000})
  const full=await page.evaluate(()=>chatTimes.at(-1)-historyCounters.at(-1).start)
  assert.ok(full>=12000)
  assert.deepEqual((await latest()).values,[12,11,10,9,8,7,6,5,4,3,2,1])
  console.log('12 秒上限，12→1 全部显示，实际',full,'ms')
  await $('.turn').filter({hasText:'晚些回家'}).waitFor()
  await review(name)
  await page.keyboard.press('Escape')
  await expectFill('')
  for(const event of ['blur','offline','pagehide','hidden','change']){
    await review(pairs['14'].A)
    await page.evaluate(event=>{
      if(event==='change'){
        const box=document.querySelector('.composer textarea')
        box.value='刚打的字'
        box.dispatchEvent(new Event('input',{bubbles:true}))
      }else if(event==='hidden'){
        Object.defineProperty(document,'hidden',{value:true,configurable:true})
        document.dispatchEvent(new Event('visibilitychange'))
        delete document.hidden
      }else window.dispatchEvent(new Event(event))
    },event)
    assert.equal(await number.count(),0)
    if(event==='change'){
      await $('.vStage.conflict').waitFor()
      await button('cancel').click()
      await expectFill('刚打的字')
      await field.fill('')
    }else await expectFill('')
  }
  const a=pairs['14'].A,b='7点半在灯塔见。'
  await review(a)
  await go('switch:1').click()
  await go('tab:chat').click()
  await expectFill('')
  await go('switch:0').click()
  await button('mic').waitFor()
  latency=1700
  response=a
  await hold()
  await $('.vStage.waiting').waitFor()
  await go('switch:1').click()
  await button('mic').waitFor()
  latency=0
  await review(b)
  await $('.turn').filter({hasText:b}).waitFor()
  await wait(300)
  assert.deepEqual(sent,[first,pairs['12'].A,long,max,b])
  assert.equal(await $('.turn').count(),1)
  assert.doesNotMatch(await $('#app').innerText(),/蓝色围巾/)
  await shot('桌面-换人')
  await go('switch:0').click()
  await expectFill('')
  assert.doesNotMatch(await $('#app').innerText(),/蓝色围巾|灯塔/)
  assert.deepEqual(errors,[])
  console.log('12 秒上限、Esc、模拟失焦、断网、离开、隐藏、新字、14 终稿及慢识别切人通过，未发信')
  // Also time a real inference in the page, without the latency of polling
  // for a visible locator from the external browser test.
  await page.unroute('**/api/transcribe')
  const before=sent.length
  await hold(5600)
  await number.waitFor()
  const text=await $('.vResult').innerText()
  assert.match(text,/9点.*5点/)
  await page.waitForFunction(n=>chatTimes.length>n,before)
  const ms=await page.evaluate(()=>chatTimes.at(-1)-historyCounters.at(-1).start)
  assert.ok(ms>=dwell(text))
  await $('.turn').filter({hasText:text}).waitFor()
  assert.deepEqual(sent.slice(before),[text])
  assert.deepEqual(errors,[])
  console.log('公开 zh.wav 虚拟麦克风和本机真实 ASR',text,'终稿 DOM 到请求',ms,'ms，提交一次')
}finally{
  await browser?.close()
  await new Promise(resolve=>{app.server.close(resolve);app.server.closeAllConnections()})
  rmSync(dir,{recursive:true,force:true})
}
