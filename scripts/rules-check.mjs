// May be preloaded once with "node --import ./scripts/rules-check.mjs server.mjs".
// Test the same module instances over loopback before opening the real store.
// All sessions and test data are confined to this temporary directory.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {runtime} from '../lib/http.mjs'

const dir=mkdtempSync(join(tmpdir(),'cups-rules-'))
const app=runtime({path:dir,port:0})
try{
  await new Promise(resolve=>app.start(resolve))
  const origin='http://127.0.0.1:'+app.server.address().port
  async function api(token,op,input={},expected=200){
    const r=await fetch(origin+'/api/'+op,{method:'POST',redirect:'error',headers:{
      Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+token
    },body:JSON.stringify(input)})
    assert.equal(r.status,expected,op)
    return r.json()
  }
  async function person(name){
    const {tokens:[token]}=await api('','register',{login:crypto.randomUUID().slice(0,24),name,password:crypto.randomUUID()})
    const post=(op,data,expected)=>api(token,op,data,expected)
    const state=async()=>(await post('state')).state
    const agree=async()=>{
      const {pair}=await state()
      await post('agree',{bond:pair.id,version:pair.version,permissions:['日常','原文']})
    }
    const room=(await state()).rooms[0]
    assert.equal(room.turns.length,0)
    return {post,state,agree,room:room.id}
  }
  const a=await person('测试甲'),b=await person('测试乙')
  await b.post('join',{code:(await a.post('invite')).state.invite.code})
  await a.agree();await b.agree()
  const bond=(await a.state()).pair.id,room=a.room
  const chat=async text=>(await a.post('chat',{room,text})).state.rooms[0].turns.at(-1)
  for(const text of ['这件事不可以告诉他','我正在准备面试，这件事不可以告诉他。','录取的事先别跟他说。']){
    const turn=await chat(text)
    assert.equal(turn.parts[0].hide,true)
    const slice={id:turn.id,start:0,end:2}
    await a.post('draft',{room,bond,topic:'日常',parts:[slice]},403)
    await a.post('draft',{room,bond,topic:'日常',manual:true,quotes:[slice]},403)
  }
  const memory=await chat('不用记住这件事，我只是想说说。')
  assert.equal(memory.parts[0].forget,true)
  assert.equal(memory.parts[0].hide,false)
  assert.match(memory.parts.at(-1).text,/不加入.*私聊原文仍会保留/)
  assert.equal((await b.state()).mail.length,0)
  let count=0
  for(const text of ['这件事可以告诉他。','我今天不想打电话。','你先别等我，我到了给你打电话。','我今晚不想打电话，明早我到站了再打给你。']){
    const turn=await chat(text)
    const d=(await a.post('draft',{room,bond,topic:'日常',parts:[turn.parts[0].id]})).state.drafts[0]
    assert.deepEqual(d.lines,[text])
    assert.deepEqual(d.quotes,[])
    const {id,revision}=(await a.post('preview',{id:d.id,bond,lines:d.lines})).state.drafts[0]
    await b.post('confirm',{id,bond,revision},404)
    assert.equal((await b.state()).mail.length,count)
    await a.post('confirm',{id,bond,revision})
    const state=await b.state()
    assert.equal(state.mail.length,++count)
    assert.equal(state.rooms[0].turns.length,0)
    assert.deepEqual(state.mail.at(-1).lines,[text])
    assert.deepEqual(state.mail.at(-1).quotes,[])
    assert.equal(state.mail.at(-1).mine,false)
  }
}finally{
  await new Promise(resolve=>{app.server.close(resolve);app.server.closeAllConnections()})
  rmSync(dir,{recursive:true,force:true})
}
console.log('PID',process.pid,'隔离 HTTP 规则验收通过，普通双账号，禁止引用 6 次，确认收件 4 次，未读写原库')
