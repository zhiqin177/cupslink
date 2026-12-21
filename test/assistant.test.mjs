import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {service} from '../lib/service.mjs'
import {candidates} from '../public/segments.js'

function folder(t){
  const dir=mkdtempSync(join(tmpdir(),'assistant-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
function pair(t,generate=()=> '嗯，我听着。'){
  const calls=[], path=folder(t)
  const assistant={generate(kind,messages,signal){
    calls.push([kind,...messages.map(m=>m.content)])
    return generate(kind,messages,signal)
  }}
  let app=service({path,assistant})
  t.after(()=>app.close())
  const [a,b]=app.request('demo').tokens.map(token=>{
    const state=()=>app.request('state',{},token).state
    const room=()=>state().rooms.at(-1)
    const send=(op,body={})=>app.request(op,{bond:state().pair?.id,...body},token)
    const chat=(text,extra={})=>send('chat',{room:room().id,text,cloud:true,...extra})
    const toggle=enabled=>send('cloudAssist',{enabled})
    const draft=parts=>send('draft',{room:room().id,topic:'日常',parts,cloud:true})
    return {token,state,room,send,chat,toggle,draft}
  })
  return {a,b,calls,app,restart(){app.close();app=service({path,assistant})}}
}
test('私聊只给本人当前对话的近期文字，隐藏、另开、关闭与旧版请求截断上下文',async t=>{
  const {a,b,calls,restart}=pair(t)
  a.send('preference',{text:'机密记忆不外发'})
  await a.chat('刚从车站回来。')
  await b.chat('正在等公交。')
  await a.chat('现在雨停了。')
  assert.deepEqual(calls,[['chat','刚从车站回来。'],['chat','正在等公交。'],['chat','刚从车站回来。','现在雨停了。']])
  const turn=a.room().turns.at(-1)
  a.send('excludeRange',{room:a.room().id,id:turn.id,start:0,end:2})
  await a.chat('可以走回去。')
  assert.deepEqual(calls.at(-1),['chat','可以走回去。'])
  a.toggle(false)
  restart()
  assert.equal(a.state().cloudAssist,false)
  assert.equal(b.state().cloudAssist,true)
  await a.chat('不走云端')
  a.toggle(true)
  await a.chat('刚开启')
  assert.deepEqual(calls.at(-1),['chat','刚开启'])
  await a.chat('旧请求',{cloud:undefined})
  a.send('newRoom')
  await a.chat('新房间')
  assert.equal(calls.length,6)
  assert.deepEqual(calls.at(-1),['chat','新房间'])
})
test('保密、忘记、明确禁止联网、敏感与冲突均在本机，云端答复不能作为附件',async t=>{
  const {a,calls}=pair(t)
  await a.chat('刚才我们在散步。')
  const room=a.room(),ai=room.turns.at(-1).parts.at(-1)
  assert.ok(!candidates(room,true).some(x=>x.id===ai.id))
  for(const msg of ['这事别告诉他','我去医院了','这句话别记住','别上传这段话','我刚和她吵架了','接着说说'])await a.chat(msg)
  assert.deepEqual(calls,[['chat','刚才我们在散步。']])
  assert.equal(a.room().blocked,'calm')
})
test('代拟只收到所选片段和允许的信件正文，手写、预览、附原文不调用模型',async t=>{
  const {a,b,calls}=pair(t,kind=>kind==='draft'?'去公园走走吧。':'等你方便再说。')
  await a.chat('买好苹果了。想去公园。')
  const turn=a.room().turns.at(-1),room=a.room().id
  const material={id:turn.id,start:6,end:11}
  const quote=turn.parts[0].id
  const out=await a.send('draft',{room,topic:'日常',parts:[material],quotes:[quote],cloud:true})
  assert.deepEqual(calls[1],['draft','想去公园。'])
  assert.equal(out.state.drafts[0].cloud,true)
  assert.equal(b.state().mail.length,0)
  const id=out.draft,lines=['一起去公园好吗？']
  const p=a.send('preview',{id,lines}).state.drafts[0]
  a.send('confirm',{id,revision:p.revision})
  a.send('advance',{minutes:35})
  const reply=b.send('draft',{manual:true,parent:id,cloud:true}).draft
  assert.equal(calls.length,2)
  await b.send('suggest',{id:reply,cloud:true})
  assert.deepEqual(calls[2],['reply',...lines])
  assert.equal(b.state().drafts[0].lines.length,0)
  a.toggle(false);a.toggle(true)
  await b.send('suggest',{id:reply,cloud:true})
  assert.equal(calls.length,3)
})
test('不把否定改成邀约，断网不重试，保留原有本地回应',async t=>{
  const {a,calls}=pair(t,kind=>{
    if(kind==='chat')throw Error('network failure')
    return '今晚打电话好吗？'
  })
  const out=await a.chat('本来挺开心，可是后来有点失望。')
  assert.equal(out.cloudFallback,true)
  assert.doesNotMatch(a.room().turns.at(-1).parts.at(-1).text,/挺开心/)
  await a.chat('我今晚不想打电话。')
  const draft=await a.draft([a.room().turns.at(-1).parts[0].id])
  assert.equal(draft.cloudFallback,true)
  assert.deepEqual(draft.state.drafts[0].lines,['我今晚不想打电话。'])
  assert.equal(calls.length,3)
})
test('本人标为别记的原话仍可自己选择，但后续不用于云端整理',async t=>{
  const {a,calls}=pair(t)
  await a.chat('我们去听歌。')
  const id=a.room().turns.at(-1).parts[0].id
  a.send('exclude',{room:a.room().id,id,hide:false})
  const draft=await a.draft([id])
  assert.deepEqual(draft.state.drafts[0].lines,['我们去听歌。'])
  assert.equal(calls.length,1)
})
test('等待期间不锁库，关开、登出与撤销材料后迟到输出不能写回',async t=>{
  let resolve
  const {a,b}=pair(t,()=>new Promise(r=>resolve=r))
  const result=a.chat('这次内容会不会被写入？')
  b.toggle(false);a.toggle(false);a.toggle(true)
  resolve('晚来的回复')
  await assert.rejects(result,{status:409})
  assert.equal(a.room().turns.length,1)
  a.chat('来一碗面。',{cloud:false})
  const id=a.room().turns.at(-1).parts[0].id
  const draft=a.draft([id])
  a.send('exclude',{room:a.room().id,id,hide:true})
  resolve('吃面吧。')
  await assert.rejects(draft,{status:403})
  assert.equal(a.state().drafts.length,0)
  const bye=a.chat('退出前的消息')
  a.send('logout')
  resolve('晚到')
  await assert.rejects(bye,{status:401})
})
