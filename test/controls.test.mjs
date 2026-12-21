import {test} from 'node:test'
import assert from 'node:assert/strict'
import {station,landing} from '../public/view.js'
import {sheetHtml} from '../public/sheets.js'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {service} from '../lib/service.mjs'

function scene(t) {
  const path=mkdtempSync(join(tmpdir(),'cup-screen-'))
  let now=Date.now()
  const app=service({path,time:()=>now})
  t.after(()=>{app.close();rmSync(path,{recursive:true,force:true})})
  const tokens=app.request('demo').tokens
  const call=(op,data={},i=0)=>app.request(op,data,tokens[i])
  const state=(i=0)=>call('state',{},i).state
  const bond=state().pair.id
  return {call,state,bond,expire(){now+=86400001;app.clean(now)}}
}
test('界面 · 选句逐条授权，收件方 HTML 不含未选材料，脚本作为文本显示',t=>{
  const {call,state,bond}=scene(t)
  const room=state().rooms[0].id
  call('chat',{room,text:'晴天。<img src=x onerror=alert(1)>。'})
  const mine=state()
  const choose=sheetHtml('choose','',mine)
  assert.match(choose,/&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.doesNotMatch(choose,/<img src=x|name="(?:quotes|parts)"[^>]*checked/)
  const id=call('draft',{bond,room,topic:'日常',manual:true}).draft
  const revision=call('preview',{id,bond,lines:['<b>出去走走？</b>']}).state.drafts[0].revision
  const preview=sheetHtml('preview',id,state())
  assert.doesNotMatch(preview,/晴天|辞职|改了三遍/)
  assert.match(preview,/&lt;b&gt;出去走走？/)
  const box=()=>station(state(1),{page:'inbox',index:1,filter:'all'})
  call('confirm',{bond,id,revision})
  assert.doesNotMatch(box(),/出去走走/)
  call('advance',{bond,minutes:35})
  assert.match(box(),/&lt;b&gt;出去走走？/)
  assert.doesNotMatch(box(),/晴天|辞职|改了三遍|onerror|<b>出去走走/)
  const reply=call('draft',{bond,parent:id,manual:true},1).draft
  const html=sheetHtml('edit',reply,state(1))
  assert.equal((html.match(/<textarea/g)||[]).length,1)
  assert.match(html,/帮我拟一句/)
  assert.doesNotMatch(html,/确认回复/)
  assert.match(landing(),/你那里，.*也起风了吗？/)
})
test('界面 · 到期提醒直接清除，另一端不显示提醒状态',t=>{
  const {call,state,bond}=scene(t)
  const {id,proposal}=call('propose',{bond,value:'去逛书店'}).state.list[0]
  call('decide',{id,key:proposal.key,bond,accept:true},1)
  const html=(i=0)=>station(state(i),{index:i,page:'list'})
  call('remind',{id,bond,minutes:10})
  call('advance',{bond,minutes:10})
  assert.match(html(),/data-go="dismiss:.*知道了/)
  assert.doesNotMatch(html(1),/知道了/)
  call('remind',{id,bond,minutes:0})
  assert.doesNotMatch(html(),/知道了/)
  assert.match(html(),/提醒我/)
})
test('保留期 · 试玩虚拟时钟不影响实际清理时刻，过期双会话均不可访问',t=>{
  const {call,state,bond,expire}=scene(t)
  call('advance',{bond,minutes:2880})
  assert.equal(state().demo,true)
  expire()
  assert.throws(()=>state(),{status:401})
  assert.throws(()=>state(1),{status:401})
})

test('03 选句 · 默认零条，锁定仅计数，附文单独授权，空集可手写',t=>{
  const {call,state,bond}=scene(t)
  const chooser=()=>sheetHtml('choose','',state())
  const quote=()=>sheetHtml('attach','',state())
  assert.match(chooser(),/已选 0 条/)
  assert.match(chooser(),/已排除 1 段/)
  assert.match(chooser(),/<button disabled class="primary">生成草稿/)
  assert.match(chooser(),/直接手写/)
  for(const page of [chooser(),quote()])assert.doesNotMatch(page,/辞职|别记|别告诉|type="checkbox"[^>]*checked/)
  assert.doesNotMatch(chooser(),/name="quotes"/)
  assert.doesNotMatch(quote(),/name="parts"/)
  call('newRoom')
  const room=state().rooms.at(-1).id
  call('chat',{room,text:'这个蛋糕别告诉对方。'})
  assert.match(chooser(),/这次没有可选的句子/)
  assert.doesNotMatch(chooser()+quote(),/蛋糕/)
  assert.match(chooser(),/<button disabled class="primary">生成草稿/)
  assert.doesNotMatch(chooser(),/name="parts"/)
  const id=call('draft',{room,bond,manual:true,topic:'日常'}).draft
  const editor=sheetHtml('edit',id,state())
  assert.doesNotMatch(editor,/蛋糕/)
  assert.deepEqual(state().drafts[0].lines,[])
})
test('核对身份、M13 与 M07 · 本人延时可复查，确认、实际送达和失效时刻分开',t=>{
  const {call,state,bond}=scene(t)
  const out=()=>station(state(),{index:0,page:'inbox',filter:'out'})
  const id=call('draft',{bond,room:state().rooms[0].id,topic:'想念',manual:true}).draft
  const revision=call('preview',{id,bond,lines:['晚点来听海。'],delay:60}).state.drafts[0].revision
  const check=sheetHtml('preview',id,state())
  assert.match(check,/身份已锁定/)
  assert.match(check,/保存草稿并退出/)
  assert.match(check,/至少等 1 小时，再按对方收件时间/)
  assert.doesNotMatch(check,/data-go="(?:switch|tab|advance|clock|memory)|辞职|方案|19:00|22:00/)
  call('confirm',{id,bond,revision})
  call('advance',{bond,minutes:35})
  assert.match(out(),/18:25 确认发送/)
  assert.match(out(),/从确认时起至少等 1 小时/)
  assert.match(out().replace(/<[^>]+>/g,''),/满 48 小时仍未送达/)
  const missing=state()
  delete missing.mail[0].after
  assert.doesNotMatch(station(missing,{index:0,page:'inbox',filter:'out'}),/至少等/)
  assert.deepEqual(state(1).mail,[])
  call('advance',{bond,minutes:35})
  assert.match(out(),/已送达.*19:35/)
  assert.doesNotMatch(out().replace(/<[^>]+>/g,''),/至少等|48 小时仍未送达/)
  assert.doesNotMatch(JSON.stringify(state(1).mail),/sentAt|expires|after/)
  call('advance',{bond,minutes:2880})
  assert.equal(state(1).mail[0].status,'sent')
})
test('M11 · 只能继续回复送达本人的回信，新正文、新核对，不转发原文或提示',t=>{
  const {call,state,bond}=scene(t)
  const create=(i,parent)=>call('draft',{bond,room:state(i).rooms.at(-1).id,manual:true,topic:'工作',parent},i).draft
  const pre=(i,id,text)=>call('preview',{id,bond,lines:[text]},i).state.drafts[0].revision
  const send=(i,id,revision)=>call('confirm',{id,revision,bond},i)
  const card=create(0)
  send(0,card,pre(0,card,'原信不会跟来。'))
  assert.throws(()=>create(1,card),{status:403})
  call('advance',{bond,minutes:35})
  const answer=create(1,card)
  send(1,answer,pre(1,answer,'回信也不跟来。'))
  assert.throws(()=>create(1,answer),{status:403})
  const next=create(0,answer)
  const d=state().drafts[0]
  assert.deepEqual([d.lines,d.quotes,d.parts],[[],[],[]])
  assert.throws(()=>send(0,next,'x'),{status:409})
  const revision=pre(0,next,'等你回来。')
  assert.doesNotMatch(sheetHtml('preview',next,state()),/原信不会跟来|回信也不跟来|阅读提示|助手代拟/)
  assert.equal(state(1).mail.length,2)
  send(0,next,revision)
  send(0,next,revision)
  const received=state(1).mail
  assert.equal(received.length,3)
  assert.deepEqual(received.at(-1).lines,['等你回来。'])
  assert.equal(received.at(-1).parent,answer)
  assert.equal(received.at(-1).ai,false)
  assert.deepEqual(received.at(-1).quotes,[])
  assert.doesNotMatch(JSON.stringify(received.at(-1)),/原信不会跟来|回信也不跟来|suggestion|revision/)
})

test('03 · 排除标记仅在本人私聊可见，独立原文与截取只包含可见部分，解除后不勾选',t=>{
  const {call,state}=scene(t)
  call('newRoom')
  const room=state().rooms.at(-1).id
  call('chat',{room,text:'今天有风，草莓蛋糕，河畔见'})
  const id=state().rooms.at(-1).turns[0].id
  call('excludeRange',{room,id,start:5,end:9})
  const html=()=>station(state(),{page:'chat',index:0})
  assert.match(html(),/不用于写信[\s\S]*草莓蛋糕/)
  for(const page of ['choose','attach']){
    const pick=sheetHtml(page,'',state())
    assert.doesNotMatch(pick,/草莓|蛋糕|type="checkbox"[^>]*checked/)
    assert.match(pick,/已排除 1 段/)
    assert.match(pick,/截取片段/)
    assert.ok(pick.indexOf('河畔见')<pick.indexOf('今天有风'))
  }
  call('excludeRange',{room,id,restore:state().rooms.at(-1).turns[0].omit[0].key})
  const choose=sheetHtml('choose','',state())
  assert.match(choose,/草莓蛋糕/)
  assert.doesNotMatch(choose,/type="checkbox"[^>]*checked/)
})
test('03 · 空态可手写，连续倾听保留历史和实质回复，字号可选',t=>{
  const {call,state}=scene(t)
  call('newRoom')
  const room=state().rooms.at(-1).id
  const html=()=>station(state(),{page:'chat',index:0})
  assert.match(html(),/与倾听助手私聊/)
  assert.match(html(),/直接写信/)
  assert.match(sheetHtml('more','',state()),/16 px.*17 px.*20 px/)
  for(const text of ['刚到家','我想想啊','今天挺累的'])call('chat',{room,text})
  const count=html=>(html.match(/class="hear"/g)||[]).length
  assert.equal(count(html()),2)
  assert.equal(count(sheetHtml('room',room,state())),3)
  assert.match(html(),/这一天下来/)
})
