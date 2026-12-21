// Isolated, explicitly simulated ASR outputs for repeatable UI branch testing.
// No fixture or test mode is available through the normal application.
import {chromium} from 'playwright-core'
import {runtime} from '../lib/http.mjs'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const dir=mkdtempSync(join(tmpdir(),'cups-branches-'))
const out=process.env.CUPS_EVIDENCE||mkdtempSync(join(tmpdir(),'cups-shots-'))
mkdirSync(out,{recursive:true})
const phrase='今天挺累的。'
let result={text:phrase,emotion:'<|SAD|>'}
const engine={decode:async()=>result,close(){}}
const app=runtime({path:dir,port:0,speechOptions:{engine}})
await new Promise(resolve=>app.start(resolve))
const origin='http://127.0.0.1:'+app.server.address().port
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture='+join(import.meta.dirname,'../.models/sensevoice-int8-20240717/test_wavs/zh.wav')
  ]})
  const page=await browser.newPage({viewport:{width:390,height:844}})
  const $=s=>page.locator(s)
  const go=name=>$('[data-go="'+name+'"]:visible').first()
  const shot=name=>page.screenshot({path:join(out,name+'.png')})
  const field=$('.composer textarea')
  const errors=[]
  page.setDefaultTimeout(5500)
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(origin+'/')
  await go('register').click()
  for(const [name,input] of Object.entries({name:'测试甲',login:crypto.randomUUID().slice(0,24),password:crypto.randomUUID()}))await $('input[name='+name+']').fill(input)
  await $('form[data-submit=register] .primary').click()
  await $('#sheet[data-layout=pair]').waitFor()
  await go('close').click()
  await $('.vNotice:visible').waitFor()
  await shot('25-prompt')
  await page.waitForTimeout(180)
  async function post(edit=false){
    const n=await $('.turn').count()
    await $('.vMic').click()
    await $('.vStage.handsfree').waitFor()
    await page.waitForTimeout(1300)
    await $('[data-v=finish]').click()
    await page.waitForFunction(()=>!!document.querySelector('.composer textarea').value)
    assert.equal(await field.inputValue(),result.text)
    if(edit){
      await field.fill(result.text+'改')
      await field.fill(result.text)
    }
    await field.press('Control+Enter')
    await $('.turn').nth(n).waitFor()
    const reply=await $('.dialogue .reply').last().innerText()
    assert.doesNotMatch(await $('#app').innerText(),/SAD|ANGRY|HAPPY|NEUTRAL|emotion|<\|/)
    return reply
  }
  const sad=await post()
  assert.match(sad,/安静地听/)
  await shot('26-branch-a')
  result.emotion='<|ANGRY|>'
  const angry=await post()
  assert.match(angry,/哪一段/)
  await shot('27-branch-b')
  const plain=await post(true)
  assert.match(plain,/力气/)
  await shot('28-edited')
  await go('more').click()
  await $('.toneRow').click()
  await $('.toneRow[aria-checked=false]').waitFor()
  await go('close').click()
  await page.reload()
  await $('.vMic').waitFor()
  assert.equal(await post(),plain)
  await go('more').click()
  await $('.toneRow').click()
  await $('.toneRow[aria-checked=true]').waitFor()
  await go('close').click()
  await page.waitForTimeout(150)
  result={text:'我有好消息。',emotion:'<|HAPPY|>'}
  assert.match(await post(),/真好/)
  await shot('29-good')
  result={text:'陪陪我，我只想聊，今天很难过。',emotion:'<|SAD|>'}
  assert.match(await post(),/在这里听/)
  result={text:'我很难过，给点建议。',emotion:'<|SAD|>'}
  assert.match(await post(),/试一句/)
  assert.deepEqual(errors,[])
  await page.reload()
  await $('.vMic').waitFor()
  assert.doesNotMatch(await $('.dialogue').innerText(),/安静地听|哪一段|真好！/)
  assert.deepEqual(await page.evaluate(()=>caches.keys()),[])
  console.log('虚构普通账号、模拟线索：分支显示、编辑后撤销修改、关闭、重载、明确倾听/建议、无历史留存通过')
}finally{
  await browser?.close()
  await new Promise(resolve=>{app.server.close(resolve);app.server.closeAllConnections()})
  rmSync(dir,{recursive:true,force:true})
}
