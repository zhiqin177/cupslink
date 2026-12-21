import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {service} from '../lib/service.mjs'
import {DatabaseSync} from 'node:sqlite'
import {request} from 'node:http'
import {runtime} from '../lib/http.mjs'
import {digest,id} from '../lib/storage.mjs'
import {check} from '../deploy/check.mjs'

test('专属双人访问、状态同步、定时信件和备份恢复',()=>check())
test('授权过期、邀请码失效、退出和重启不能沿用旧状态',t=>{
  let now=Date.now()
  const path=mkdtempSync(join(tmpdir(),'cursor-'))
  let app=service({path,time:()=>now})
  t.after(()=>{app.close();rmSync(path,{recursive:true,force:true})})
  const token=app.request('register',{login:id(),name:'新',password:id()}).tokens[0]
  const get=(cursor='')=>app.request('state',{cursor},token)
  const first=get()
  assert.equal(get(first.cursor).unchanged,true)
  app.request('invite',{},token)
  const second=get(first.cursor)
  assert.ok(second.state.invite)
  now=second.state.invite.expires
  const third=get(second.cursor)
  assert.equal(third.state.invite,null)
  app.close();app=service({path,time:()=>now})
  const fourth=get(third.cursor)
  assert.notEqual(fourth.cursor,third.cursor)
  now+=169*3600000
  assert.throws(()=>get(fourth.cursor),{status:401})
})

test('撤回、解除配对和另一连接的写入均使旧游标失效，私聊不重写共享信封',t=>{
  const path=mkdtempSync(join(tmpdir(),'withdraw-'))
  const app=service({path}),other=service({path})
  const reader=new DatabaseSync(join(path,'cups.sqlite'),{readOnly:true})
  t.after(()=>{reader.close();other.close();app.close();rmSync(path,{recursive:true,force:true})})
  const [a,b]=app.request('demo').tokens
  const get=(token,cursor='')=>app.request('state',{cursor},token)
  const {state,cursor}=get(a),bond=state.pair.id,room=state.rooms.at(-1).id
  const envelope=()=>reader.prepare('SELECT envelope FROM pair WHERE bond=?').get(bond).envelope
  const before=envelope()
  other.request('chat',{room,text:'今天去散步。'},a)
  assert.deepEqual(envelope(),before)
  assert.equal(get(a,cursor).state.rooms.at(-1).turns.length,state.rooms.at(-1).turns.length+1)
  const id=app.request('draft',{bond,room,manual:true,topic:'日常'},a).draft
  const revision=app.request('preview',{bond,id,lines:['一起散步吧。'],delay:10},a).state.drafts[0].revision
  app.request('confirm',{bond,id,revision},a)
  const queued=get(a)
  assert.equal(queued.state.mail[0].status,'queued')
  const withdrawn=app.request('cancel',{bond,id},a)
  assert.equal(get(a,withdrawn.cursor).unchanged,true)
  assert.equal(get(a,queued.cursor).state.mail[0].status,'cancelled')
  app.request('advance',{bond,minutes:35},a)
  const unseen=get(b)
  assert.deepEqual(unseen.state.mail,[])
  app.request('unlink',{bond},a)
  assert.equal(get(b,unseen.cursor).state.pair,null)
})

test('收件时间尚未到时只推进唤醒时间，到点同步且不重复送达',t=>{
  let now=Date.parse('2026-12-14T18:10:30+08:00')
  const path=mkdtempSync(join(tmpdir(),'queued-wake-'))
  const app=service({path,time:()=>now})
  const reader=new DatabaseSync(join(path,'cups.sqlite'),{readOnly:true})
  t.after(()=>{reader.close();app.close();rmSync(path,{recursive:true,force:true})})
  const [a,b]=['甲','乙'].map(name=>app.request('register',{login:id(),name,password:id()}).tokens[0])
  const state=(token,cursor='')=>app.request('state',{cursor},token)
  const code=app.request('invite',{},a).state.invite.code
  const bond=app.request('join',{code},b).state.pair.id
  for(const token of [a,b])app.request('agree',{bond,version:state(token).state.pair.version,permissions:['日常']},token)
  app.request('hours',{...state(b).state.window,start:'19:00',end:'22:00',bond},b)
  const room=state(a).state.rooms.at(-1).id
  const draft=app.request('draft',{room,bond,manual:true,topic:'日常'},a).draft
  const revision=app.request('preview',{id:draft,bond,lines:['下次见。'],delay:10},a).state.drafts[0].revision
  const sent=app.request('confirm',{id:draft,bond,revision},a)
  const waiting=state(b)
  const queue=()=>reader.prepare('SELECT wake,envelope FROM pair WHERE bond=?').get(bond)
  const before=queue()
  now=before.wake;app.deliver(now)
  const later=queue()
  assert.ok(later.wake>before.wake)
  assert.deepEqual(later.envelope,before.envelope)
  assert.equal(state(a,sent.cursor).unchanged,true)
  assert.equal(state(b,waiting.cursor).unchanged,true)
  now=Date.parse('2026-12-14T19:00:00+08:00')
  app.deliver(now);app.deliver(now)
  assert.equal(queue().wake,null)
  assert.equal(state(a,sent.cursor).state.mail[0].status,'sent')
  const got=state(b,waiting.cursor)
  assert.deepEqual(got.state.mail.map(m=>m.lines),[['下次见。']])
  assert.equal(state(b,got.cursor).unchanged,true)
})

test('私有站点仅在明确启用后允许指定域名和同源 HTTPS，请求只发往隔离的本机端口',async t=>{
  const path=mkdtempSync(join(tmpdir(),'host-check-'))
  t.after(()=>rmSync(path,{recursive:true,force:true}))
  const origin='https://pair.example.invalid',slots=[digest(id()),digest(id())]
  for(const enabled of [false,true]){
    const app=runtime({path,port:0,site:{slots,origin:enabled?origin:''}})
    await new Promise(resolve=>app.start(resolve))
    const port=app.server.address().port
    const visit=(url,headers={})=>new Promise((resolve,reject)=>{
      const post=url.startsWith('/api/')
      const req=request({hostname:'127.0.0.1',port,path:url,method:post?'POST':'GET',
        headers:{Host:'pair.example.invalid','X-Forwarded-Proto':'https',Origin:origin,'Content-Type':'application/json',...headers}
      },res=>{res.resume();res.once('end',()=>resolve(res.statusCode))})
      req.on('error',reject);req.end(post?'{}':'')
    })
    try{
      assert.equal(await visit('/'),enabled?200:403)
      assert.equal(await visit('/',{Host:'other.invalid'}),403)
      assert.equal(await visit('/',{'X-Forwarded-Proto':'http'}),403)
      assert.equal(await visit('/api/state',{Origin:'https://other.invalid'}),403)
      assert.equal(await visit('/api/state'),enabled?401:403)
      for(const url of ['/health','/trial','/control','/monitor','/api/demo','/api/register']){
        assert.equal(await visit(url),enabled?404:403)
      }
    } finally {await new Promise(resolve=>app.server.close(resolve))}
  }
})
