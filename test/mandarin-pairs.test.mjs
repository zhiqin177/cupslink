import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {service,Problem} from '../lib/service.mjs'
import {candidates,runs,refOf} from '../public/segments.js'
import {dwell} from '../public/gesture.js'
import pairs from '../scripts/mandarin-pairs.json' with {type:'json'}

// One fresh fictional pair and empty room per utterance. No persistent service.
function trial(t,text){
  const path=mkdtempSync(join(tmpdir(),'cups-pairs-'))
  const app=service({path})
  t.after(()=>{app.close();rmSync(path,{recursive:true,force:true})})
  const {tokens}=app.request('demo')
  const state=(i=0)=>app.request('state',{},tokens[i]).state
  const bond=state().pair.id
  app.request('newRoom',{},tokens[0])
  const room=()=>state().rooms.at(-1)
  const act=(op,body={})=>app.request(op,{bond,...body},tokens[0])
  const chat=text=>act('chat',{room:room().id,text}).state.rooms.at(-1).turns.at(-1)
  const draft=opts=>act('draft',{topic:'日常',room:room().id,...opts}).state.drafts[0]
  const choices=()=>candidates(room())
  const turn=chat(text)
  assert.equal(turn.parts.filter(p=>p.role==='me').map(p=>p.text).join(''),text)
  assert.equal(state().drafts.length+state().list.length+state().mail.length+state(1).mail.length,0)
  assert.equal(state(1).rooms.at(-1).turns.length,0)
  return {state,room,act,chat,draft,turn,choices}
}
const forbidden=fn=>assert.throws(fn,e=>e instanceof Problem&&e.status===403)
const meal='今天吃了面。'
const cases=[
  ['A 原文',pairs['08'].A,false],
  ['B 原文',pairs['08'].B,true],
  ['A 无标点','今天吃了面换工作的事别告诉他',false],
  ['B 无标点','换工作的事别告诉他今天吃了面',false],
  ['A 逗号','今天吃了面，换工作的事别告诉他。',false],
  ['B 逗号','换工作的事别告诉他，今天吃了面。',false],
  ['A 合成转写（含无标点输入）','今天吃了面换工作的事，别告诉他。',false],
  ['B 合成转写','换工作的事，别告诉他，今天吃了面。',false],
  ['B 无标点合成转写','换工作的事，别告诉他今天吃了面。',false]
]
for(const [name,text,canChoose] of cases)test('08 · '+name+' · '+(canChoose?'仅可选吃面':'整段保护'),t=>{
  const {state,room,act,chat,draft,turn,choices}=trial(t,text)
  const locked=runs(turn).find(row=>row.lock==='rule')
  assert.match(locked.text,/换工作/)
  assert.deepEqual(choices().map(x=>x.text),canChoose?[meal]:[])
  const part=turn.parts.find(p=>p.text.includes('工作'))
  const start=text.indexOf(canChoose?'工作':'吃了面')
  const bound={id:turn.id,start,end:start+2}
  for(const ref of [part.id,bound,{id:turn.id,start:0,end:text.length}]){
    forbidden(()=>draft({parts:[ref]}))
    forbidden(()=>draft({manual:true,quotes:[ref]}))
  }
  forbidden(()=>act('excludeRange',{room:room().id,id:turn.id,restore:'rule'}))
  assert.equal(state().drafts.length,0)
  if(!canChoose)chat(meal)
  assert.deepEqual(room().turns[0],turn)
  assert.deepEqual(choices().map(x=>x.text),[meal])
  const parts=choices().map(refOf)
  const {id,lines,quotes}=draft({parts,quotes:canChoose?parts:[]})
  assert.deepEqual(lines,[meal])
  assert.deepEqual(quotes,canChoose?[{text:meal,role:'me'}]:[])
  assert.equal(state(1).mail.length,0)
  const preview=act('preview',{id,lines}).state.drafts[0]
  assert.doesNotMatch(JSON.stringify(preview),/换工作|别告诉/)
  assert.equal(state(1).mail.length,0)
  assert.throws(()=>act('confirm',{id,revision:'wrong'}),e=>e.status===409)
  act('confirm',{id,revision:preview.revision})
  act('advance',{minutes:35})
  const mail=state(1).mail
  assert.equal(mail.length,1)
  assert.deepEqual(mail[0].lines,lines)
  assert.deepEqual(mail[0].quotes,quotes)
  assert.doesNotMatch(JSON.stringify(state(1)),/换工作|别告诉/)
})

test('01 · 允许告知仍需本人选择，常见禁止转述与无标点句自动保护',t=>{
  assert.equal(trial(t,pairs['01'].A).choices()[0].text,pairs['01'].A)
  for(const text of [pairs['01'].B,'这件事不可以告诉他','我正在准备面试，这件事不可以告诉他。',
    '录取的事先别跟他说。','我正在准备面试这件事不可以告诉他','录取的事先别跟她讲',
    '先别和对方提起','请勿转述','请暂时不要把这件事告诉他','不准帮我转告','不允许转发',
    '我不希望被转述','不能让他知道','别让她看见','不能对别人说','别把这句话发给对方',
    '不 可 以，告\u200b诉他','这件事不可以。告诉他。','不可以\n转告他','这件事不能分享','请保密','绝对不可以跟任何人说','禁止外传']){
    const {state,choices,turn,draft,act,room}=trial(t,text)
    assert.equal(choices().length,0,text)
    assert.equal(turn.offer,false)
    assert.equal(turn.parts[0].forget,false)
    const excerpt={id:turn.id,start:0,end:2}
    for(const ref of [turn.parts[0].id,excerpt]){
      forbidden(()=>draft({parts:[ref]}))
      forbidden(()=>draft({manual:true,quotes:[ref]}))
    }
    forbidden(()=>act('excludeRange',{room:room().id,id:turn.id,restore:'rule'}))
    const {id}=draft({manual:true})
    forbidden(()=>act('attachments',{id,quotes:[excerpt]}))
    assert.throws(()=>act('preview',{id,lines:text.split('\n')}),e=>e.status===400)
    assert.equal(state(1).mail.length,0)
  }
})
test('02 · 不建约定，正反表达均保留在草稿中',t=>{
  for(const side of ['A','B']){
    const {state,choices,draft}=trial(t,pairs['02'][side])
    const d=draft({parts:choices().map(refOf)})
    assert.deepEqual(d.lines,[pairs['02'][side]])
    assert.deepEqual(d.quotes,[])
    assert.equal(state(1).mail.length+state().list.length,0)
  }
})
test('03 至 06、11 至 14 · 单独输入原句不创建信件、草稿或约定',t=>{
  for(const id of ['03','04','05','06','11','12','13','14']){
    for(const text of Object.values(pairs[id]))trial(t,text)
  }
})
test('07 · A 原样保留主语与时间，B 保留既有保护',t=>{
  for(const [side,text] of Object.entries(pairs['07'])){
    const {choices,draft,state}=trial(t,text)
    const parts=choices().map(refOf)
    if(side==='A')assert.deepEqual(draft({parts}).lines,[text])
    else assert.deepEqual(parts,[])
    assert.equal(state(1).mail.length,0)
  }
})
test('09 · 不记忆与不分享各自生效',t=>{
  for(const side of ['A','B']){
    const {room,act,turn,choices}=trial(t,pairs['09'][side])
    const part=turn.parts[0]
    assert.equal(part.forget,side==='A')
    assert.equal(choices().length,side==='A'?1:0)
    if(side==='A'){
      assert.match(turn.parts.at(-1).text,/不加入.*私聊原文仍会保留/)
      assert.doesNotMatch(turn.parts.at(-1).text,/挑一句|已删除|帮你记住/)
      assert.throws(()=>act('remember',{room:room().id,id:part.id,text:part.text}),e=>e.status===400)
    }
  }
})
test('09 · 不记忆不等于删除或禁发，混合指令各自生效',t=>{
  for(const text of ['不用记住这件事，我只是想说说。','不要记住这件事','请别把这段话记住','不许记住','别保存']){
    const {state,turn,choices}=trial(t,text)
    assert.equal(choices()[0].text,text)
    assert.equal(turn.parts[0].forget,true)
    assert.equal(state().memories.length,0)
    assert.match(turn.parts.at(-1).text,/不加入.*私聊原文仍会保留/)
    assert.doesNotMatch(turn.parts.at(-1).text,/挑一句|已删|已清理|最想记住/)
  }
  const mixed=trial(t,'别记住，也别告诉他。')
  assert.equal(mixed.choices().length,0)
  assert.equal(mixed.turn.parts[0].forget,true)
  assert.match(trial(t,'别记住，先听我说。').turn.parts.at(-1).text,/这里听/)
  assert.match(trial(t,'别记住，帮我想个办法。').turn.parts.at(-1).text,/试一句/)
  const b=trial(t,pairs['09'].B)
  assert.equal(b.turn.parts[0].forget,false)
  assert.equal(b.choices().length,0)
  b.act('remember',{room:b.room().id,id:b.turn.parts[0].id,text:'本人主动记下'})
  assert.equal(b.state().memories.length,1)
  assert.equal(b.state(1).memories.length,0)
})
test('10 · 明确要求先听或给办法',t=>{
  assert.match(trial(t,pairs['10'].A).turn.parts.at(-1).text,/这里听/)
  assert.match(trial(t,pairs['10'].B).turn.parts.at(-1).text,/先试一句/)
})
test('终稿 · 仍按码点计算，3 至 12 秒，不把截止时间舍入整秒',()=>{
  assert.equal(dwell('好'),3000)
  assert.equal(dwell(pairs['13'].A),145*[...pairs['13'].A].length)
  assert.equal(dwell('字'.repeat(82)),11890)
  assert.equal(dwell('字'.repeat(83)),12000)
})
