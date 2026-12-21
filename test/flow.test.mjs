import {openStore} from '../lib/storage.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {service,Problem} from '../lib/service.mjs'
import {compose} from '../lib/listener.mjs'
import {hour,anytime,scopes,accepts} from '../lib/relay.mjs'
import {runtime} from '../lib/http.mjs'
import pairs from '../scripts/mandarin-pairs.json' with {type:'json'}
import transcripts from './fixtures/mandarin-asr.json' with {type:'json'}
const dir=t=>{
  const path=mkdtempSync(join(tmpdir(),'cup-check-'))
  t.after(()=>rmSync(path,{recursive:true,force:true}))
  return path
}
const start=Date.parse('2026-12-12T18:25:00+08:00')
const sample='方案又改了三遍，今天工作有点累。我都想辞职了。辞职这句别记，也别告诉他。我不想听建议，就是想等他忙完打个电话。'
function fail(fn,status) {
  assert.throws(fn,e=>e instanceof Problem && (!status||e.status===status))
}
function setup(t,options={}) {
  let now=start
  const path=dir(t)
  const open=()=>service({path,time:()=>now,writer:options.writer})
  let app=open()
  t.after(()=>app.close())
  const api=(op,data,key)=>app.request(op,data,key)
  const person=(name,token)=>{
    const password=crypto.randomUUID()
    const login={name,login:crypto.randomUUID().slice(0,24),password}
    const key=token||api('register',login).tokens[0]
    const state=()=>api('state',{},key).state
    const room=()=>state().rooms.at(-1)
    const doIt=(op,body={})=>api(op,{bond:state().pair?.id,...body},key)
    const chat=text=>doIt('chat',{room:room().id,text})
    const agree=(permissions=scopes)=>doIt('agree',{version:state().pair.version,permissions})
    const draft=(opts={})=>doIt('draft',{room:room().id,topic:'工作',manual:true,...opts}).draft
    const preview=(id,lines=['晚点方便聊聊吗？'],opts={})=>doIt('preview',{id,lines,...opts}).state.drafts.find(x=>x.id===id)
    const confirm=({id,revision})=>doIt('confirm',{id,revision})
    const send=(opts={},lines)=>{const d=preview(draft(opts),lines);confirm(d);return d}
    const window=overrides=>doIt('hours',{...anytime(),...overrides})
    return {login,key,state,room,do:doIt,agree,chat,draft,preview,confirm,send,window}
  }
  const a=person('纸杯甲'), b=person('纸杯乙')
  const link=()=>{
    const code=a.do('invite').state.invite.code
    b.do('join',{code})
    return code
  }
  const connect=()=>{link();a.agree();b.agree()}
  if(!options.single){
    connect()
    b.window({start:'19:00',end:'22:00'})
  }
  const advance=mins=>{now+=mins*60000;app.deliver(now)}
  return {a,b,api,person,link,connect,advance,path,restart(mins=0){app.close();now+=mins*60000;app=open();app.deliver(now)}}
}
test('文字 · 空白普通双账号，原句、实测转写及自然变体从选句到另一端均保持语义',t=>{
  const {a,b,advance}=setup(t)
  b.window({})
  assert.equal(a.room().turns.length+b.room().turns.length,0)
  // Model output for the synthetic pairs in scripts/mandarin-pairs.json.
  // Regenerate with scripts/speech-pairs.mjs on macOS. No recorded user audio.
  const actual=Object.entries(transcripts)
  assert.equal(actual.length,12)
  const tests=Object.entries(pairs).filter(([id])=>['01','02','03','06','07','13'].includes(id))
    .flatMap(([id,sides])=>Object.entries(sides).map(([side,text])=>[id+side,text]))
  assert.deepEqual(actual.map(([id])=>id).sort(),tests.map(([id])=>id).sort())
  tests.push(...actual)
  for(const text of ['我今晚不想打电话，明早我到站了再打给你。','你先走，我到站再联系你。',
    '今晚别等我，到了我给你回电话。','我不想听建议，十点我自己打给你。',
    '不在周末，是周一我再给你打。','我不是不想通话，是得等八点。','我今天不累，也不想打电话。',
    '明早你到站后再给我打电话','你先不用等我，我到家给你回个电话。'])tests.push(['变体',text])
  let total=0
  for(const [id,text] of tests){
    a.do('newRoom')
    a.chat(text)
    const turn=a.room().turns[0]
    const ref={id:turn.id,start:0,end:text.length}
    const draft=()=>a.draft({manual:false,topic:'日常',parts:[ref]})
    assert.equal(b.state().mail.length,total)
    if(['01B','07B'].includes(id)){
      assert.ok(turn.parts[0].hide)
      fail(draft,403)
      fail(()=>a.draft({quotes:[ref]}),403)
      continue
    }
    const did=draft(),d=a.state().drafts[0]
    assert.equal(d.lines.join('\n'),text)
    assert.deepEqual(d.quotes,[])
    assert.equal(d.tone,'')
    const proof=a.preview(did,d.lines)
    assert.equal(b.state().mail.length,total)
    fail(()=>b.confirm(proof),404)
    a.confirm(proof);a.confirm(proof);advance(1)
    total++
    for(const [person,mine] of [[a,true],[b,false]]){
      const s=person.state(),m=s.mail.at(-1)
      assert.equal(s.mail.length,total)
      assert.equal(m.id,did)
      assert.equal(m.mine,mine)
      assert.equal(m.lines.join('\n'),text)
      assert.deepEqual(m.quotes,[])
      assert.equal(s.list.length,0)
    }
    if(id==='02B'){
      const reply=b.draft({parent:did,manual:false})
      assert.doesNotMatch(b.state().drafts[0].lines.join(''),/打给你|通话|电话/)
      b.do('abandon',{id:reply})
    }
  }
  assert.equal(b.room().turns.length,0)
  t.diagnostic('逐项检查 '+tests.length+' 次，确认后相同正文到达 '+total+' 次，原锁拦截 '+(tests.length-total)+' 次')
})

test('文字 · 手选一个片段不补前后文，原文独立授权，后来的禁止指令撤回待发',t=>{
  const {a,b,advance}=setup(t)
  const before='先去花店。',chosen='我今晚不想打电话，明早我到站了再打给你。'
  a.chat(before+chosen+'天气真好。')
  const turn=a.room().turns[0]
  const ref={id:turn.id,start:before.length,end:before.length+chosen.length}
  const d=a.draft({manual:false,parts:[ref]})
  assert.deepEqual(a.state().drafts[0].lines,[chosen])
  assert.deepEqual(a.state().drafts[0].quotes,[])
  a.confirm(a.preview(d,[chosen]))
  advance(35)
  assert.doesNotMatch(JSON.stringify(b.state()),/花店|天气/)
  assert.deepEqual(b.state().mail[0].lines,[chosen])
  a.chat('录取结果下周出。')
  const pid=a.room().turns.at(-1).parts[0].id
  a.confirm(a.preview(a.draft({quotes:[pid]}),['下周聊。'],{delay:60}))
  const pending=a.preview(a.draft({manual:false,parts:[pid]}),['下周聊。'])
  a.chat('这件事不可以告诉他')
  fail(()=>a.confirm(pending),409)
  advance(90)
  assert.equal(b.state().mail.length,1)
  assert.doesNotMatch(JSON.stringify(b.state()),/录取结果/)
})

test('文字 · 旧记录按现行规则保护，回指、保存、预览、附件和旧 ID 不能绕过，库内历史不改',t=>{
  const {a,b,path,restart,advance}=setup(t)
  a.chat('窗外的树开花了。')
  a.chat('面试在周三。')
  a.chat('这件事还可以告诉他。')
  const [free,prior,directive]=a.room().turns
  const prev=prior.parts[0].id,pid=directive.parts[0].id
  const old=a.preview(a.draft({manual:false,parts:[prev]}),['周三再说。'])
  const legacy=a.preview(a.draft({quotes:[prev]}),['等周三。'])
  const saved=a.draft({manual:false,parts:[{id:directive.id,start:0,end:2}]})
  const req={id:saved,stamp:'',editor:'old',seq:1,topic:'日常',text:'未发的原草稿',delay:10}
  const {stamp}=a.do('checkpoint',req)
  const uid=old.from
  // Construct a pre-fix record in this isolated test database only. Preserve
  // offsets, false historical flags and both generations of source references.
  const db=openStore(path)
  let original
  try{
    original=db.user(uid)
    original.rooms[0].turns[2].parts[0].text=pairs['01'].B
    const d=original.drafts.find(x=>x.id===legacy.id)
    delete d.materialRefs;delete d.quoteRefs
    db.save(original)
  }finally{db.close()}
  restart()
  assert.deepEqual(a.room().turns.map(x=>x.parts[0].hide),[false,true,true])
  assert.ok(a.state().drafts.every(d=>d.locked&&!d.revision))
  for(const ref of [prev,pid,{id:prior.id,start:0,end:2},{id:directive.id,start:0,end:1}]){
    fail(()=>a.draft({parts:[ref],manual:false}),403)
    fail(()=>a.draft({quotes:[ref]}),403)
  }
  for(const d of [old,legacy]){
    fail(()=>a.confirm(d),409)
    fail(()=>a.do('reopen',{id:d.id,revision:d.revision}),409)
  }
  fail(()=>a.do('checkpoint',{...req,seq:2,stamp}),409)
  fail(()=>a.do('saveDraft',{id:saved,stamp,lines:['新正文']}),409)
  fail(()=>a.do('attachments',{id:saved,stamp,quotes:[]}),409)
  fail(()=>a.preview(saved,['新正文'],{stamp}),409)
  a.do('voiceAssist',{enabled:false})
  const check=openStore(path)
  try{
    const stored=check.user(uid)
    assert.deepEqual(stored.rooms,original.rooms)
    assert.deepEqual(stored.drafts,original.drafts)
  }finally{check.close()}
  advance(35)
  assert.equal(b.state().mail.length,0)
  assert.ok(a.draft({manual:false,parts:[free.parts[0].id]}))
})

test('R1 · 独立登录，一次性邀请，双确认，第三人及伪造来源不可见',t=>{
  const {a,b,person,api,link}=setup(t,{single:true})
  const c=person('无关人')
  a.chat('秘密代号是红豆')
  const code=link()
  fail(()=>c.do('join',{code}))
  fail(()=>a.send(),403)
  a.agree()
  fail(()=>b.send(),403)
  b.agree()
  a.send()
  assert.doesNotMatch(JSON.stringify(b.state()),/红豆/)
  assert.doesNotMatch(JSON.stringify(c.state()),/纸杯乙|纸杯甲|红豆|晚点/)
  fail(()=>api('state',{},'fake'),401)
  fail(()=>api('flags',{bond:a.state().pair.id,id:a.state().mail[0].id,seen:true},c.key),409)
  fail(()=>b.do('remember',{room:a.room().id,id:a.room().turns[0].parts[0].id,text:'猫'}),404)
  fail(()=>a.do('invite'))
  fail(()=>api('login',{...a.login,password:crypto.randomUUID()}),401)
  a.do('logout');fail(a.state,401)
  const key=api('login',a.login).tokens[0]
  assert.match(JSON.stringify(api('state',{},key)),/红豆/)
})
test('R2 · 收紧、再次放宽、禁用原文后整卡作废，越权重新确认失败',t=>{
  const {a,b,advance}=setup(t)
  a.chat('我想去看海。')
  const id=a.room().turns[0].parts[0].id
  const args={parts:[id],quotes:[id],manual:false}
  a.send(args)
  const saved=a.preview(a.draft(args))
  b.agree(['工作'])
  fail(()=>a.draft({topic:'心情'}),409)
  fail(()=>a.draft(args),409)
  fail(()=>a.confirm(saved),409)
  b.agree()
  assert.deepEqual(a.state().pair.allowed,['工作'])
  a.agree()
  assert.ok(a.state().pair.allowed.includes('原文'))
  advance(35)
  assert.equal(a.state().mail[0].status,'void')
  assert.equal(b.state().mail.length,0)
})
test('R3 · 拒绝分享后继续倾听，伴侣状态完全相同',t=>{
  const {a,b}=setup(t)
  const before=b.state()
  a.chat('我想告诉他。')
  assert.equal(a.room().turns[0].offer,true)
  a.do('decline')
  a.chat('只想聊聊')
  a.chat('我想告诉他今天的事。')
  assert.equal(a.room().turns.at(-1).offer,false)
  assert.deepEqual(b.state(),before)
})
test('R4 · 记忆候选、来源、跨会话引用、改删、别记与不分享独立',t=>{
  const {a,b}=setup(t)
  a.chat('我喜欢先听我说。')
  const part=a.room().turns[0].parts[0]
  a.do('remember',{room:a.room().id,id:part.id,text:part.text})
  const m=a.state().memories[0]
  assert.equal(m.quote,part.text)
  a.do('newRoom')
  a.chat('听我说说吧')
  assert.equal(a.room().turns[0].ref,m.id)
  a.do('editMemory',{id:m.id,text:'先安静听我说'})
  assert.equal(a.state().memories[0].text,'先安静听我说')
  a.do('forget',{id:m.id})
  a.chat('听我说。')
  assert.equal(a.room().turns.at(-1).ref,undefined)
  a.chat('这句别记。只想吃草莓，别告诉他。')
  const [x,y]=a.room().turns.at(-1).parts
  assert.ok(x.forget&&!x.hide&&y.hide&&!y.forget)
  fail(()=>a.do('remember',{id:x.id,room:a.room().id,text:'不要记'}))
  assert.equal(b.state().memories.length,0)
})
test('R5a · 分享只传当次选择，旧预览作废，退出不投递，确认幂等',t=>{
  const inputs=[]
  const {a,b,advance,path}=setup(t,{writer:input=>{inputs.push(input);return compose(input)}})
  a.do('preference',{text:'不分享的甜甜圈'})
  a.chat('历史私聊只在身边')
  a.do('newRoom')
  a.chat(sample)
  const [first,blocked,deny,last]=a.room().turns[0].parts
  assert.ok(blocked.hide&&blocked.forget&&deny.hide)
  fail(()=>a.draft({parts:[blocked.id],manual:false}),403)
  const single=a.draft({parts:[first.id],manual:false})
  assert.deepEqual(inputs[0],[first.text])
  a.do('abandon',{id:single})
  const id=a.draft({parts:[first.id,last.id],manual:false})
  assert.deepEqual(inputs[1],[first.text,last.text])
  const result=a.state().drafts[0]
  // This used to turn "等他忙完" into an invitation addressed to "你".
  assert.deepEqual(result.lines,['今天工作有点累。',last.text])
  const old=a.preview(id,result.lines)
  advance(1);assert.deepEqual(b.state().mail,[])
  a.do('reopen',{id,revision:old.revision})
  fail(()=>a.confirm(old),409)
  const preview=a.preview(id,['就想你听听。'])
  fail(()=>a.confirm(old),409)
  fail(()=>a.do('confirm',{id,revision:preview.revision,lines:['其他正文']}))
  a.confirm(preview);a.confirm(preview);advance(34);a.confirm(preview)
  assert.equal(b.state().mail.length,1)
  assert.deepEqual(b.state().mail[0].lines,['就想你听听。'])
  assert.doesNotMatch(JSON.stringify(b.state()),/历史私聊|甜甜圈|辞职|方案|不用帮我想办法|等他忙完|revision|sentAt|source/)
  assert.ok(!readFileSync(join(path,'cups.sqlite')).includes('历史私聊'))
})
test('R5b · 可选原文独立授权，含本人和助手且无前后文、私有来源地址',t=>{
  const {a,b,advance}=setup(t)
  a.chat('草莓塔。好开心。小蓝莓。')
  const [,x,,y]=a.room().turns[0].parts
  a.send({quotes:[x.id,y.id]})
  advance(35)
  assert.deepEqual(b.state().mail[0].quotes,[{role:'me',text:x.text},{role:'assistant',text:y.text}])
  assert.doesNotMatch(JSON.stringify(b.state()),new RegExp('草莓塔|小蓝莓|'+x.id))
})
test('R6a · 免打扰扣除、重复投递、更新时区和跨午夜',t=>{
  const {a,b,advance}=setup(t)
  b.window({start:'19:00',end:'22:00',quiet:true,from:'18:30',to:'20:00'})
  const d=a.send()
  a.confirm(d)
  advance(94);assert.equal(b.state().mail.length,0)
  advance(1);advance(0);assert.equal(b.state().mail.length,1)
  b.window({zone:'America/Los_Angeles',start:'23:00',end:'02:00'})
  a.send()
  advance(18*60+59);assert.equal(b.state().mail.length,1)
  advance(1);assert.equal(b.state().mail.length,2)
  assert.ok(accepts(b.state().window,start+(95+21*60)*60000))
  assert.ok(!accepts(b.state().window,start+(95+22*60)*60000))
  b.window({start:'07:35',end:'08:00'})
  a.send()
  assert.equal(b.state().mail.length,2)
  b.window({})
  assert.equal(b.state().mail.length,3)
})
test('R6b · 取消、重启持久化、服务停机恢复、延迟、过期不补发',t=>{
  const {a,b,restart,advance}=setup(t)
  const first=a.send()
  a.do('cancel',{id:first.id})
  a.send()
  restart(45)
  assert.equal(b.state().mail.length,1)
  assert.equal(a.state().mail[0].status,'cancelled')
  fail(()=>a.do('cancel',{id:b.state().mail[0].id}),409)
  const d=a.preview(a.draft(),['再聊一会儿。'],{delay:10})
  a.confirm(d);advance(9)
  assert.equal(b.state().mail.length,1)
  restart(1);assert.equal(b.state().mail.length,2)
  b.window({quiet:true,from:'01:00',to:'01:00'})
  a.send()
  restart(48*60)
  b.window({})
  assert.equal(a.state().mail.at(-1).status,'expired')
  assert.equal(b.state().mail.length,2)
})
test('R7 · 稍后看、静音、代拟弃稿、真人确认、私存来信、时段和自愿反馈',t=>{
  const {a,b,advance}=setup(t)
  const {id}=a.send()
  advance(35)
  const before=a.state()
  b.do('flags',{id,seen:true,later:true,mute:true})
  b.chat('只告诉自己的红糖水')
  const draft=b.draft({parent:id,manual:false})
  b.do('abandon',{id:draft})
  assert.deepEqual(b.state().memories,[])
  b.do('saveMail',{id,text:'今晚可以聊聊'})
  assert.equal(b.state().memories.length,1)
  assert.deepEqual(a.state(),before)
  a.window({start:'21:00',end:'23:00'})
  b.send({parent:id,manual:false},['九点我打给你。'])
  assert.equal(a.state().mail.length,1)
  advance(120)
  const reply=a.state().mail[1]
  assert.ok(reply.ai&&reply.parent===id)
  assert.deepEqual(reply.lines,['九点我打给你。'])
  assert.doesNotMatch(JSON.stringify(a.state()),/红糖水|我看到了|今晚可以聊聊|seen|later|mute/)
  fail(()=>a.do('flags',{id,direct:'yes'}))
  advance(46*60)
  const prior=b.state()
  a.do('flags',{id,direct:'yes',score:5})
  assert.equal(a.state().flags[id].score,5)
  assert.deepEqual(b.state(),prior)
})
test('R8 · 改期需要另一方确认，提醒只对本人，旧版本不可确认',t=>{
  const {a,b}=setup(t)
  a.chat('周六见面吧。')
  assert.deepEqual(a.state().list,[])
  a.do('propose',{value:'周六见面'})
  const {id,value,proposal:{key}}=a.state().list[0]
  assert.equal(value,null)
  fail(()=>a.do('decide',{id,key,accept:true}),403)
  b.do('decide',{id,key,accept:true})
  b.do('remind',{id,minutes:60})
  assert.ok(b.state().flags[id].alarm)
  assert.equal(a.state().flags[id],undefined)
  b.do('propose',{id,value:'周日见面'})
  assert.equal(a.state().list[0].value.text,'周六见面')
  fail(()=>a.do('decide',{id,key,accept:true}))
  a.do('decide',{id,key:a.state().list[0].proposal.key,accept:true})
  assert.equal(b.state().list[0].value.text,'周日见面')
  assert.equal(b.state().flags[id],undefined)
})
test('R9a · 双向暂停作废，双方恢复，解绑和重新配对不带回旧数据',t=>{
  const {a,b,connect,advance,api}=setup(t)
  a.window({start:'19:00',end:'22:00'})
  const old=a.state().pair.id
  const da=a.send(),db=b.send()
  a.do('pause')
  b.do('resume')
  fail(()=>b.send(),403)
  a.do('resume')
  a.confirm(da); b.confirm(db)
  advance(35)
  assert.deepEqual(a.state().mail.map(x=>x.status),['void'])
  assert.deepEqual(b.state().mail.map(x=>x.status),['void'])
  a.send()
  b.do('propose',{value:'看海'})
  a.do('unlink')
  assert.equal(b.state().pair,null)
  connect()
  assert.notEqual(a.state().pair.id,old)
  fail(()=>api('confirm',{id:da.id,bond:old,revision:da.revision},a.key),409)
  for (const u of [a,b]) {
    assert.deepEqual(u.state().list,[])
    assert.deepEqual(u.state().mail,[])
  }
})
test('R9b · 删除对话清来源、记忆和待发；删账号注销多会话，对方私有数据保留',t=>{
  const {a,b,api,advance}=setup(t)
  a.chat('山上的桔梗花。')
  b.chat('我的油纸伞。')
  b.do('preference',{text:'静静陪我'})
  const session2=api('login',a.login).tokens[0]
  const part=a.room().turns[0].parts[0]
  a.do('remember',{id:part.id,room:a.room().id,text:part.text})
  a.send({manual:false,parts:[part.id],quotes:[part.id]})
  a.do('deleteRoom',{id:a.room().id})
  assert.doesNotMatch(JSON.stringify(a.state()),/桔梗|晚点/)
  advance(35)
  assert.equal(b.state().mail.length,0)
  a.send()
  fail(()=>a.do('erase',{password:crypto.randomUUID()}),403)
  a.do('erase',{password:a.login.password})
  fail(a.state,401);fail(()=>api('state',{},session2),401)
  assert.match(JSON.stringify(b.state()),/油纸伞/)
  assert.equal(b.state().memories[0].text,'静静陪我')
  assert.equal(b.state().pair,null)
  assert.equal(b.state().mail.length,0)
})
test('R10 · 冲突仅私稿，危机拦截分享与绕行，助手超时后仍可手写',t=>{
  const {a,b}=setup(t,{writer(){throw Error('timeout')}})
  const before=b.state()
  a.chat('刚才大吵了一架。')
  assert.equal(a.room().blocked,'calm')
  a.do('privateNote',{text:'先休息一下。'})
  fail(()=>a.send(),422)
  a.do('newRoom')
  a.chat('我想伤害自己。')
  assert.equal(a.room().blocked,'help')
  fail(()=>a.do('propose',{value:'今天出门。'}),422)
  fail(()=>a.send(),422)
  a.do('newRoom');a.chat('我想吹吹风。')
  fail(()=>a.draft({manual:false,parts:[a.room().turns[0].parts[0].id]}),503)
  assert.equal(a.state().drafts.length,0)
  fail(()=>a.send({},['我不想活了。']),422)
  assert.deepEqual(b.state(),before)
  a.send()
  assert.equal(a.state().mail.length,1)
})
test('保护同一句中的保密指令，上一句保留；独立回指追溯前一句',t=>{
  const {a}=setup(t)
  a.chat('下班花店的风铃草开了。周末想和你去河边走走。给你订了蛋糕，这句别告诉他，也别记。')
  const [x,y,z]=a.room().turns[0].parts
  assert.ok(!x.hide&&!y.hide&&!y.forget&&z.hide&&z.forget)
  fail(()=>a.draft({manual:false,parts:[z.id]}),403)
  a.chat('我买了车票。车票这句别记，也不要告诉别人。')
  assert.ok(a.room().turns[1].parts[0].hide)
  assert.ok(a.room().turns[1].parts[0].forget)
})
test('试玩与普通账号严格区分，双端独立建对，不共用模拟时间',t=>{
  const {a,b,person,api}=setup(t)
  const [x,y]=api('demo').tokens.map(token=>person('虚构',token))
  const [z]=api('demo').tokens.map(token=>person('另一对',token))
  const initial=z.state()
  x.send()
  assert.equal(y.state().mail.length,0)
  y.do('advance',{minutes:35})
  assert.equal(y.state().mail.length,1)
  assert.deepEqual(z.state(),initial)
  assert.equal(a.state().mail.length,0)
  fail(()=>b.do('advance',{minutes:35}))
  x.do('unlink')
  fail(()=>x.do('invite'))
})
test('编辑时更换话题、单块输入限制、关闭保存、回信建议只按本人选择加入',t=>{
  const {a,b,advance}=setup(t)
  const card=a.draft({topic:'日常'})
  a.do('saveDraft',{id:card,lines:['走几分钟吗？'],topic:'计划'})
  assert.equal(a.state().drafts[0].topic,'计划')
  assert.deepEqual(b.state().mail,[])
  fail(()=>a.preview(card,['第一行','第二行。还有。','第三行']),400)
  fail(()=>a.preview(card,['文字'],{topic:'财务'}),400)
  a.confirm(a.preview(card,['周末一起散散步吧。'],{topic:'日常'}))
  advance(35)
  assert.equal(b.state().mail[0].topic,'日常')
  const answer=b.draft({parent:card})
  b.do('saveDraft',{id:answer,lines:['我可以。']})
  const {suggestion}=b.do('suggest',{id:answer})
  assert.ok(suggestion)
  assert.deepEqual(b.state().drafts[0].lines,['我可以。'])
  assert.equal(a.state().mail.length,1)
  b.confirm(b.preview(answer,['九点见。']))
  assert.equal(a.state().mail[1].ai,false)
  const second=b.draft({parent:card})
  b.do('suggest',{id:second})
  b.confirm(b.preview(second,['好呀。'],{useSuggestion:true}))
  assert.equal(a.state().mail[2].ai,true)
})
test('草稿 · 未预览近况及回信只存本人，重启、重登保留文字与设置，队列没有新增',t=>{
  const {a,b,api,advance,restart,path}=setup(t)
  const card=a.draft()
  const text='今天晚点回家。\n\n  下班后我想聊聊。'
  const request={id:card,editor:'A',seq:1,stamp:'',topic:'日常',text,tone:'想念',delay:10}
  const before=b.state()
  const {stamp}=a.do('checkpoint',request)
  restart()
  const saved=a.state().drafts[0]
  assert.equal(saved.lines.join('\n'),text)
  assert.equal(saved.topic,'日常')
  assert.equal(saved.tone,'想念')
  assert.equal(saved.delay,10)
  assert.equal(saved.revision,undefined)
  assert.deepEqual(b.state(),before)
  assert.equal(readFileSync(join(path,'cups.sqlite')).includes('今天晚点回家'),false)
  fail(()=>b.do('checkpoint',request),404)
  fail(()=>a.confirm({id:card,revision:stamp}),409)
  a.confirm(a.preview(card,['什么时候方便聊聊？'],{stamp}))
  advance(35)
  const answer=b.draft({parent:card})
  const reply='我八点半到家，到时给你打电话。我听你说。'
  const original=a.state()
  b.do('checkpoint',{id:answer,editor:'B',seq:2,stamp:'',text:reply,delay:0})
  b.do('logout')
  restart(24*60)
  const key=api('login',b.login).tokens[0]
  const restored=api('state',{},key).state.drafts[0]
  assert.deepEqual(restored.lines,[reply])
  assert.equal(restored.revision,undefined)
  assert.deepEqual(a.state(),original)
  assert.equal(readFileSync(join(path,'cups.sqlite')).includes(reply),false)
})
test('草稿 · 并发编辑、撤回预览、删除、解绑及迟到保存均不复活已失效内容',t=>{
  const {a,b}=setup(t)
  const id=a.draft()
  const req={id,editor:'tab-1',seq:2,text:'第二次',topic:'日常',delay:0,stamp:''}
  const first=a.do('checkpoint',req).stamp
  a.do('checkpoint',{...req,seq:1,text:'迟到的第一次'})
  assert.deepEqual(a.state().drafts[0].lines,['第二次'])
  const other={...req,editor:'tab-2',text:'新页面的文字'}
  fail(()=>a.do('checkpoint',other),409)
  const stamp=a.do('checkpoint',{...other,stamp:first}).stamp
  fail(()=>a.do('checkpoint',{...req,seq:3,stamp:first}),409)
  fail(()=>a.preview(id,['旧页'],{stamp:first}),409)
  fail(()=>a.do('abandon',{id,stamp:first}),409)
  assert.deepEqual(a.state().drafts[0].lines,['新页面的文字'])
  const approved=a.preview(id,['再等一下。'],{stamp})
  fail(()=>a.do('checkpoint',{...other,seq:3,stamp}),409)
  a.do('reopen',{id,revision:approved.revision})
  fail(()=>a.confirm(approved),409)
  fail(()=>a.do('checkpoint',{...other,seq:4,stamp}),409)
  const long='一\n二\n三\n四'
  const current=a.do('checkpoint',{...req,stamp:approved.stamp,text:long}).stamp
  fail(()=>a.preview(id,long.split('\n'),{stamp:current}),400)
  assert.equal(a.state().drafts[0].lines.join('\n'),long)
  a.do('abandon',{id,stamp:current})
  fail(()=>a.do('checkpoint',{...req,seq:5,stamp:current}),404)
  const fresh={...req,id:a.draft()}
  a.do('checkpoint',fresh)
  a.do('deleteRoom',{id:a.room().id})
  fail(()=>a.do('checkpoint',{...fresh,seq:4}),404)
  const final={...req,id:a.draft()}
  a.do('checkpoint',final)
  b.do('unlink')
  fail(()=>a.do('checkpoint',{...final,seq:5}),409)
  assert.deepEqual(a.state().drafts,[])
  assert.deepEqual(b.state().mail,[])
})
test('HTTP · 健康最小字段、只绑定回环、身份验证、来源限制、无缓存与真实轮询',async t=>{
  const path=dir(t)
  let now=start
  const r=runtime({path,port:0,now:()=>now})
  await new Promise((resolve,reject)=>{r.server.on('error',reject);r.start(resolve)})
  t.after(()=>new Promise(resolve=>r.server.close(resolve)))
  assert.equal(r.server.address().address,'127.0.0.1')
  const origin='http://127.0.0.1:'+r.server.address().port
  const post=(op,body={},key='',site=origin)=>fetch(origin+'/api/'+op,{method:'POST',headers:{Origin:site,'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)})
  assert.equal((await post('demo',{},'','http://example.invalid')).status,403)
  assert.equal((await post('state')).status,401)
  assert.equal((await fetch(origin+'/.local/local.key')).status,404)
  assert.equal((await fetch(origin+'/api/state')).status,404)
  const accounts=[]
  for(const name of ['A','B']){
    const res=await post('register',{name,login:crypto.randomUUID().slice(0,24),password:crypto.randomUUID()})
    assert.equal(res.headers.get('cache-control'),'no-store')
    const {tokens:[key]}=await res.json()
    accounts.push(async(op,data)=>(await post(op,data,key)).json())
  }
  const [A,B]=accounts
  const code=(await A('invite')).state.invite.code
  const bond=(await B('join',{code})).state.pair.id
  await A('agree',{permissions:scopes,version:1,bond})
  await B('agree',{permissions:scopes,version:2,bond})
  const room=(await A('state')).state.rooms.at(-1).id
  const id=(await A('draft',{topic:'日常',manual:true,bond,room})).draft
  const revision=(await A('preview',{id,lines:['请听我说'],delay:10,bond})).state.drafts[0].revision
  await Promise.all([1,2,3].map(()=>A('confirm',{id,revision,bond})))
  assert.equal((await B('state')).state.mail.length,0)
  now+=hour
  await new Promise(resolve=>setTimeout(resolve,1200))
  assert.equal((await B('state')).state.mail.length,1)
  const health=await (await fetch(origin+'/health')).json()
  assert.ok(health.ok)
  assert.deepEqual(Object.keys(health).sort(),['app','last','ok','pid','queue','storage','uptime'])
  assert.doesNotMatch(JSON.stringify(health),/请听|user|messages/)
})

function conflict(run){
  try{run()}catch(e){
    assert.equal(e.status,409)
    assert.equal(e.reason,'sourceConflict')
    assert.equal(e.consent.length,64)
    return e.consent
  }
  assert.fail('排除引用前应当提示')
}
test('03 · 原话保留空白，倒序勾选和截取按原顺序还原；另附独立且只署名选段',t=>{
  const inputs=[]
  const {a,b,advance,restart}=setup(t,{writer:x=>{inputs.push(x);return compose(x)}})
  const raw='  山上有雾。\n\n 下山小心！  '
  a.chat(raw)
  a.chat('别的约定。周五见。')
  const [first,second]=a.room().turns
  assert.equal(first.parts.filter(x=>x.role==='me').map(x=>x.text).join(''),raw)
  const x={id:first.id,start:raw.indexOf('下'),end:raw.indexOf('！')+1}
  const y={id:second.id,start:5,end:9}
  const q={id:first.id,start:2,end:6}
  const draft=a.draft({manual:false,parts:[y,x]})
  assert.deepEqual(inputs,[['下山小心！','周五见。']])
  assert.deepEqual(a.state().drafts[0].quotes,[])
  const {stamp}=a.do('checkpoint',{id:draft,topic:'日常',delay:60,editor:'03',seq:1,text:'  周五见\n\n慢走  '})
  const changed=a.do('attachments',{id:draft,stamp,quotes:[q]}).state.drafts[0]
  assert.deepEqual(changed.quotes,[{role:'me',text:'山上有雾'}])
  assert.notEqual(changed.stamp,stamp)
  fail(()=>a.do('attachments',{id:draft,stamp,quotes:[]}),409)
  restart()
  const saved=a.state().drafts[0]
  assert.deepEqual(saved.lines,['  周五见','','慢走  '])
  const preview=a.preview(draft,saved.lines,{stamp:saved.stamp})
  fail(()=>a.do('attachments',{id:draft,stamp:preview.stamp,quotes:[]}),409)
  a.confirm(preview)
  advance(35)
  assert.deepEqual(b.state().mail[0].lines,saved.lines)
  assert.deepEqual(b.state().mail[0].quotes,changed.quotes)
  assert.doesNotMatch(JSON.stringify(b.state()),/别的约定|下山小心|quoteRefs|materialRefs|引用|stamp/)
})
test('03 · 权限隔离，禁止伪造文本、越界、截断表情、跨锁、重复拼接、把助手当自己或夹带给回信',t=>{
  const {a,b,advance}=setup(t)
  a.chat('门口见☀️。买了蛋糕，别告诉他。回来吧。')
  const turn=a.room().turns[0]
  const clip={id:turn.id,start:0,end:3}
  const create=parts=>a.draft({manual:false,parts})
  for(const ref of [{...clip,text:'冒充原话'},{...clip,start:-1},{...clip,end:0},{...clip,end:4},{...clip,end:66},
      {...clip,end:'3'},{...clip,end:1.3},{...clip,end:14},{...clip,start:7,end:9}]) {
    fail(()=>create([ref]));fail(()=>a.draft({quotes:[ref]}))
  }
  const ai={...clip,id:turn.parts.at(-1).id}
  fail(()=>create([ai]),403)
  const aiQuote=a.draft({quotes:[ai]})
  assert.deepEqual(a.state().drafts[0].quotes,[{role:'assistant',text:turn.parts.at(-1).text.slice(0,3)}])
  a.do('abandon',{id:aiQuote})
  fail(()=>create([clip,clip]))
  fail(()=>b.draft({manual:false,parts:[clip]}),403)
  fail(()=>a.do('excludeRange',{room:a.room().id,id:turn.id,restore:'rule'}),403)
  const id=a.send({quotes:[clip]}).id
  advance(35)
  fail(()=>b.draft({parent:id,quotes:[clip]}),403)
  const reply=b.draft({parent:id})
  fail(()=>b.do('attachments',{id:reply,quotes:[clip]}),409)
  assert.deepEqual(b.state().drafts[0].quotes,[])
  a.do('newRoom')
  fail(()=>create([clip]),403)
})
test('03 · 仅处理重叠的材料、原文和待发，冲突确认绑定版本；解除不恢复授权',t=>{
  const {a,b,advance,restart}=setup(t)
  a.chat('红豆蛋糕和茶在桌上')
  const before=b.state(),room=a.room().id
  const {id,parts}=a.room().turns[0]
  const cake={id,start:2,end:4},tea={id,start:5,end:6}
  const filled=a.draft({manual:false,parts:[cake]})
  const other=a.draft({manual:false,parts:[tea]})
  const pending=a.send({quotes:[cake]})
  const block=consent=>a.do('excludeRange',{room,...cake,consent})
  const key=conflict(block)
  assert.equal(a.state().drafts.length,2)
  assert.equal(a.state().mail[0].status,'queued')
  const preview=a.preview(filled,['写好了'])
  const next=conflict(()=>block(key))
  assert.notEqual(next,key)
  block(next)
  restart()
  assert.deepEqual(a.state().drafts.map(d=>d.id),[other])
  assert.deepEqual(a.state().mail,[])
  fail(()=>a.confirm(preview),404)
  fail(()=>a.confirm(pending),404)
  for(const ref of [parts[0].id,cake,{id,start:0,end:8}]){
    fail(()=>a.draft({manual:false,parts:[ref]}),403)
    fail(()=>a.draft({quotes:[ref]}),403)
  }
  const restore=a.room().turns[0].omit[0].key
  fail(()=>b.do('excludeRange',{room:b.room().id,id,restore}))
  a.do('excludeRange',{id,room,restore})
  fail(()=>a.confirm(preview),404)
  advance(35)
  assert.deepEqual(b.state(),before)
  a.preview(other,['喝茶吧'])
  assert.equal(a.draft({manual:false,parts:[cake]}).length,32)
})
test('03 · 整条排除取消关联预览，语义锁不可由解除绕过，附原文权限再次检查',t=>{
  const {a,b}=setup(t)
  a.chat('这次发植物园的照片')
  const {id,parts}=a.room().turns[0]
  const quote={id,start:0,end:parts[0].text.length}
  const d=a.draft({quotes:[quote]})
  const proof=a.preview(d)
  const block=consent=>a.do('excludeRange',{room:a.room().id,...quote,consent})
  block(conflict(block))
  fail(()=>a.confirm(proof),404)
  a.do('excludeRange',{room:a.room().id,id,restore:a.room().turns[0].omit[0].key})
  const next=a.preview(a.draft({manual:false,parts:[quote]}))
  a.chat('上一句别告诉他。')
  assert.equal(a.state().drafts[0].locked,true)
  fail(()=>a.confirm(next),409)
  fail(()=>a.draft({quotes:[quote]}),403)
  a.chat('有空聊聊')
  const part=a.room().turns.at(-1).parts[0]
  b.agree(['工作'])
  const plain=a.draft()
  fail(()=>a.do('attachments',{id:plain,quotes:[part.id]}),409)
  assert.equal(a.state().drafts[0].quotes.length,0)
})
test('03 · 核对按完整字符，空白和输入原样保留，换行不可藏在一行里',t=>{
  const {a}=setup(t)
  const id=a.draft()
  for(const lines of [['第一行\n第二行'],['\r伪换行'],[' ',''],['🌿'.repeat(181)],['一','','','二']])fail(()=>a.preview(id,lines))
  const valid=['','  周五见  ','🌿'.repeat(180)]
  const result=a.preview(id,valid)
  assert.deepEqual(result.lines,valid)
  a.do('reopen',{id,revision:result.revision})
  fail(()=>a.confirm(result),409)
})

test('03 · 旧版无片段字段的草稿和投递可以读取，按旧来源清理，不扩展旧原文',t=>{
  const {a,advance,b,path,restart}=setup(t)
  a.chat('知道了。中午见。照片发我。')
  const {id,parts}=a.room().turns[0]
  const queued=a.send({quotes:[parts[0].id]})
  const d=a.draft({manual:false,parts:[parts[1].id],quotes:[parts[1].id]})
  const uid=a.state().drafts[0].from
  // Isolated test database. Simulate the older vault after closing a page.
  const db=openStore(path)
  try{
    const u=db.user(uid)
    for(const r of [...u.drafts,...u.receipts]){delete r.materialRefs;delete r.quoteRefs}
    db.save(u)
  }finally{db.close()}
  restart()
  assert.equal(a.state().drafts[0].materialRefs,undefined)
  assert.deepEqual(a.state().drafts[0].quotes,[{role:'me',text:'中午见。'}])
  const hide=consent=>a.do('excludeRange',{room:a.room().id,id,start:0,end:1,consent})
  hide(conflict(hide))
  fail(()=>a.confirm(queued),404)
  const next=a.do('attachments',{id:d,quotes:[parts[1].id]}).state.drafts[0]
  const preview=a.preview(d,['明天见'],{stamp:next.stamp})
  a.confirm(preview);advance(35)
  const actual=b.state().mail
  assert.equal(actual.length,1)
  assert.deepEqual(actual[0].quotes,[{role:'me',text:'中午见。'}])
  assert.doesNotMatch(JSON.stringify(actual),/知道了|照片|material|quoteRefs/)
})
