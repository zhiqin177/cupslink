import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runtime} from '../lib/http.mjs'
import {digest,id} from '../lib/storage.mjs'

test('默认服务仅在本机运行，不提供外部助手或公开注册资料',async t=>{
  const path=mkdtempSync(join(tmpdir(),'cupslink-local-'))
  const app=runtime({path,port:0})
  await new Promise(resolve=>app.start(resolve))
  t.after(async()=>{
    await new Promise(resolve=>{app.server.close(resolve);app.server.closeAllConnections()})
    rmSync(path,{recursive:true,force:true})
  })
  const {address,port}=app.server.address()
  assert.equal(address,'127.0.0.1')
  const origin='http://'+address+':'+port
  const call=async(action,body={},token)=>{
    const headers={Origin:origin,'Content-Type':'application/json'}
    if(token)headers.Authorization='Bearer '+token
    return fetch(origin+'/api/'+action,{method:'POST',headers,body:JSON.stringify(body)})
  }
  const health=await (await fetch(origin+'/health')).json()
  assert.equal(health.app,'cupslink')
  assert.equal(Object.hasOwn(health,'model'),false)
  const {tokens:[left,right]}=await (await call('demo')).json()
  const state=async who=>(await (await call('state',{},who)).json()).state
  const a=await state(left)
  assert.equal(Object.hasOwn(a,'cloudAssist'),false)
  assert.equal((await call('cloudAssist',{enabled:true},left)).status,400)
  const room=a.rooms.at(-1).id
  const chat=await call('chat',{room,text:'下雨了，想听一会儿雨声。',cloud:true},left)
  assert.equal(chat.status,200)
  const turn=(await state(left)).rooms.at(-1).turns.at(-1)
  assert.equal(turn.cloud,undefined)
  const b=await state(right)
  assert.deepEqual([a.name,b.name],['小满','阿川'])
  assert.equal(b.mail.length,0)
  assert.equal(b.rooms.at(-1).turns.length,0)
})

test('配置站点时只接受完整的 HTTPS 来源地址',t=>{
  const path=mkdtempSync(join(tmpdir(),'cupslink-origin-'))
  t.after(()=>rmSync(path,{recursive:true,force:true}))
  const slots=[digest(id()),digest(id())]
  for(const origin of ['broken','http://pair.example.invalid','https://pair.example.invalid/extra']){
    assert.throws(()=>runtime({path,port:0,site:{slots,origin}}),/私有站点配置不完整/)
  }
})
