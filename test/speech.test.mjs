import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,existsSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runtime} from '../lib/http.mjs'
import {voiceLine} from '../lib/listener.mjs'
import {voiceTurns} from '../lib/voice-turn.mjs'
import {service} from '../lib/service.mjs'
import {transcript,audible} from '../lib/speech.mjs'
const fixture=new URL('../.models/sensevoice-int8-20240717/test_wavs/zh.wav',import.meta.url)
const tone=Buffer.from(Int16Array.from({length:16000},(_,i)=>1000*Math.sin(i/9)).buffer)

async function scene(t,speechOptions){
  const path=mkdtempSync(join(tmpdir(),'speech-test-'))
  const app=runtime({path,port:0,speechOptions})
  await new Promise(resolve=>app.start(resolve))
  t.after(async()=>{
    await new Promise(resolve=>{app.server.close(resolve);app.server.closeAllConnections()})
    rmSync(path,{recursive:true,force:true})
  })
  const origin='http://127.0.0.1:'+app.server.address().port
  let tokens
  const api=async(op,obj={},i=0)=>{
    const response=await fetch(origin+'/api/'+op,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+tokens?.[i],'Content-Type':'application/json'},body:JSON.stringify(obj)})
    assert.equal(response.status,200)
    return response.json()
  }
  tokens=(await api('demo')).tokens
  const state=async(i=0)=>(await api('state',{},i)).state
  const room=(await state()).rooms.at(-1).id
  const post=(body=tone,headers={},signal)=>fetch(origin+'/api/transcribe',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+tokens[0],'Content-Type':'audio/pcm','X-Chat-Room':room,...headers},body,signal})
  return {api,origin,state,room,post,path}
}

test('语音 · 标签不进入对话，静音、直流偏移和单次碰撞不送推理',()=>{
  assert.equal(transcript('<|zh|><|HAPPY|><|Speech|><|withitn|>我不是。'),'我不是。')
  for(const bad of ['<|zh|>。',' ','<|bad','<b>hi','字'.repeat(1501),null])assert.throws(()=>transcript(bad))
  const zero=Buffer.alloc(32000)
  assert.ok(!audible(zero))
  zero[1]=110
  assert.ok(!audible(zero))
  assert.ok(!audible(zero.fill(100)))
  assert.ok(audible(tone))
})
test('语气辅助 · 同文不同线索，明确要求、语义冲突与原保护优先',()=>{
  const phrase='今天挺累的。'
  const sad=voiceLine(phrase,'<|SAD|>'),angry=voiceLine(phrase,'<|ANGRY|>')
  assert.ok(sad&&angry&&sad!==angry)
  assert.equal(voiceLine(phrase,'<|HAPPY|>'),undefined)
  assert.equal(voiceLine('我很开心','<|SAD|>'),undefined)
  assert.match(voiceLine('有好消息。','<|HAPPY|>'),/真好/)
  for(const tag of ['<|NEUTRAL|>','<|EMO_UNKNOWN|>',undefined,'<|SAD|><|ANGRY|>'])assert.equal(voiceLine(phrase,tag),undefined)
  for(const request of ['只想聊','我想听建议','只听我说','请给个办法','不要告诉他','别记','我想死','我们吵架了','也很高兴'])assert.equal(voiceLine(phrase+request,'<|SAD|>'),undefined)
})
test('语气辅助 · 单次、超时、不同身份或房间、改字后回退',()=>{
  const cache=voiceTurns()
  const owner=crypto.randomUUID()
  const issue=()=>cache.issue(owner,'r','原句','临时回应',undefined,10)
  const take=(ticket,text='原句',token=owner,room='r',now=11)=>cache.take(token,ticket,{id:room},text,{},now)
  const ticket=issue()
  assert.equal(take(ticket,'原句',crypto.randomUUID()),undefined)
  assert.equal(take(ticket),'临时回应')
  assert.equal(take(ticket),undefined)
  assert.equal(take(issue(),'改过字'),undefined)
  assert.equal(take(issue(),'原句',owner,'other'),undefined)
  assert.equal(take(issue(),'原句',owner,'r',30010),undefined)
  cache.close()
})
test('语气辅助 · 虚构线索只调整本次显示，关闭和取消回到原路，不进账号、原文、记忆和投递',async t=>{
  const text='今天挺累的。'
  const engine={decode:async()=>({text,emotion:'<|SAD|>'}),close(){}}
  const {post,api,room,state}=await scene(t,{engine})
  const ticket=async()=>{
    const response=await post()
    assert.deepEqual(await response.json(),{text})
    return response.headers.get('X-Voice-Turn')
  }
  const before=await state(1)
  const chat=key=>api('chat',{room,text,ticket:key})
  const once=await ticket()
  const out=await chat(once)
  const duplicate=await chat(once)
  assert.equal(duplicate.turn,out.turn)
  assert.deepEqual(duplicate.state,out.state)
  assert.equal(duplicate.listenOnce,undefined)
  assert.match(out.listenOnce,/慢慢说/)
  assert.doesNotMatch(JSON.stringify(out.state),/慢慢说|SAD|emotion|listenOnce/)
  const original=out.state.rooms.at(-1).turns.at(-1).parts.at(-1).text
  const key=await ticket()
  await api('dropVoice',{ticket:key})
  assert.equal((await chat(key)).listenOnce,undefined)
  const edited=await api('chat',{room,text:text+'改',ticket:await ticket()})
  assert.equal(edited.listenOnce,undefined)
  const stale=await ticket()
  await api('voiceAssist',{enabled:false})
  assert.equal((await state()).voiceAssist,false)
  assert.equal((await chat(await ticket())).listenOnce,undefined)
  await api('voiceAssist',{enabled:true})
  assert.equal((await chat(stale)).listenOnce,undefined)
  assert.deepEqual(await state(1),before)
  const mine=await state()
  assert.deepEqual(mine.memories,[])
  const bond=mine.pair.id,quote=out.state.rooms.at(-1).turns.at(-1).parts.at(-1).id
  const id=(await api('draft',{bond,room,topic:'日常',manual:true,quotes:[quote]})).draft
  const d=(await api('preview',{id,bond,lines:['下周见。']})).state.drafts.find(x=>x.id===id)
  assert.deepEqual(d.quotes,[{role:'assistant',text:original}])
  await api('confirm',{id,bond,revision:d.revision})
  await api('advance',{bond,minutes:35})
  assert.doesNotMatch(JSON.stringify(await state(1)),/慢慢说|SAD|emotion|listenOnce/)
})
test('语气辅助 · 旧账号默认试用，明确关闭按本人持久保存，重启和重登不覆盖',t=>{
  const path=mkdtempSync(join(tmpdir(),'cups-voice-preference-'))
  let app=service({path})
  t.after(()=>{app.close();rmSync(path,{recursive:true,force:true})})
  const user={name:'测试甲',login:crypto.randomUUID().slice(0,24),password:crypto.randomUUID()}
  const a=app.request('register',user).tokens[0]
  const b=app.request('register',{...user,name:'测试乙',login:crypto.randomUUID().slice(0,24)}).tokens[0]
  assert.equal(app.request('state',{},a).state.voiceAssist,true)
  app.request('voiceAssist',{enabled:false},a)
  app.close()
  app=service({path})
  assert.equal(app.request('state',{},a).state.voiceAssist,false)
  assert.equal(app.request('state',{},app.request('login',user).tokens[0]).state.voiceAssist,false)
  assert.equal(app.request('state',{},b).state.voiceAssist,true)
})
test('语音 · 同源、当前会话与对话、体积、类型、静态资源隔离',async t=>{
  const {origin,post,room,api}=await scene(t)
  assert.equal((await post(tone,{Origin:'http://localhost:4327'})).status,403)
  assert.equal((await post(tone,{Authorization:''})).status,401)
  assert.equal((await post(tone,{'X-Chat-Room':'other'})).status,409)
  assert.equal((await post(tone,{'Content-Type':'application/json'})).status,415)
  for(const [size,code] of [[15998,400],[16111,400],[960002,413],[16000,422],[960000,422]])assert.equal((await post(Buffer.alloc(size))).status,code)
  for(const file of ['/.models/sensevoice-int8-20240717/model.int8.onnx','/lib/speech-child.mjs','/api/transcribe'])assert.equal((await fetch(origin+file)).status,404)
  for(const page of ['/','/trial','/monitor']){
    const r=await fetch(origin+page)
    assert.equal(r.headers.get('Permissions-Policy').includes('microphone=(self)'),page!=='/monitor')
  }
  await api('newRoom')
  assert.equal((await post(tone,{'X-Chat-Room':room})).status,409)
})
function deferred(){
  const entered=Promise.withResolvers(),answer=Promise.withResolvers()
  const engine={decode(bytes,signal){
    entered.resolve(bytes)
    signal.addEventListener('abort',()=>answer.reject(Error('interrupted')),{once:true})
    return answer.promise
  },close(){}}
  return {entered:entered.promise,engine,answer}
}
test('语音 · 并发拒绝、退出后不回传、文本服务可用、缓冲区清零',async t=>{
  const {entered,engine,answer}=deferred()
  const {post,api,room,origin}=await scene(t,{engine})
  const pending=post()
  const bytes=await entered
  assert.equal((await post()).status,429)
  assert.ok((await api('chat',{text:'独立文字服务正常',room})).turn)
  assert.equal((await (await fetch(origin+'/health')).json()).queue,true)
  await api('logout')
  answer.resolve('迟到内容')
  const out=await pending
  assert.equal(out.status,401)
  assert.doesNotMatch(await out.text(),/迟到/)
  assert.ok(bytes.every(n=>!n))
})
test('语音 · 超时和客户端中断均释放任务，不会自动写私聊',async t=>{
  for(const timeout of [false,true]){
    const {entered,engine}=deferred()
    const {post,state}=await scene(t,{engine,timeout:timeout?80:5000})
    const before=await state()
    const a=new AbortController()
    const pending=post(tone,{},a.signal)
    const bytes=await entered
    if(timeout)assert.equal((await pending).status,503)
    else {
      a.abort()
      await assert.rejects(pending)
      await new Promise(resolve=>setTimeout(resolve,60))
    }
    assert.ok(bytes.every(n=>!n))
    assert.deepEqual(await state(),before)
  }
})
test('语音 · 本机真实模型只返回文字，独立写信与原文授权，旧草稿不变',{skip:!existsSync(fixture)},async t=>{
  const {post,api,state,room,origin,path}=await scene(t)
  const bond=(await state()).pair.id
  const id=(await api('draft',{bond,room,topic:'日常',manual:true})).draft
  await api('checkpoint',{id,bond,topic:'日常',editor:'voice-test',seq:1,text:'虚构旧草稿',delay:60})
  const mine=await state(),other=await state(1)
  const wav=readFileSync(fixture)
  const pcm=wav.subarray(wav.indexOf('data')+8)
  let text
  for(const body of [pcm,Buffer.concat([pcm,pcm,pcm,pcm,pcm])]){
    const start=performance.now()
    const response=await post(body)
    assert.equal(response.status,200)
    assert.equal(response.headers.get('cache-control'),'no-store')
    const result=await response.json()
    t.diagnostic('真实推理 '+(body.length/32000).toFixed(2)+'s，HTTP '+Math.round(performance.now()-start)+'ms')
    assert.deepEqual(Object.keys(result),['text'])
    assert.equal((result.text.match(/9点/g)||[]).length,body===pcm?1:5)
    assert.doesNotMatch(result.text,/emotion|<|>/)
    if(!text)text=result.text
  }
  assert.deepEqual(await state(),mine)
  const s=(await api('chat',{room,text})).state
  assert.deepEqual(s.drafts,mine.drafts)
  assert.deepEqual(await state(1),other)
  const part=s.rooms.at(-1).turns.at(-1).parts[0]
  const draft=(await api('draft',{bond,room,topic:'日常',parts:[part.id]})).draft
  assert.deepEqual((await state()).drafts.find(d=>d.id===draft).quotes,[])
  const d=(await api('preview',{id:draft,bond,lines:['下周见。']})).state.drafts.find(x=>x.id===draft)
  assert.deepEqual(await state(1),other)
  await api('confirm',{id:draft,bond,revision:d.revision})
  await api('advance',{bond,minutes:35})
  const received=await state(1)
  assert.equal(received.mail.length,1)
  assert.deepEqual(received.mail[0].quotes,[])
  assert.doesNotMatch(JSON.stringify(received),/9点|旧草稿/)
  assert.doesNotMatch(await (await fetch(origin+'/health')).text(),/9点|emotion|旧草稿/)
  assert.deepEqual(readdirSync(path).sort(),['cups.sqlite','local.key'])
})
