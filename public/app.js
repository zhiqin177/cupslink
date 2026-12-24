import {runs,candidates,refOf,contains,clipText,wholeChars,lengthOf,lineError} from './segments.js'
import {privateSite,showText,linked,attachments,landing,shell,station,alerts,unanswered,live,date,filtered} from './view.js'
import {rangeSheet,sheetHtml,steps} from './sheets.js'
const $=sel=>document.querySelector(sel)
const root=$('#app'),sheet=$('#sheet')
let tokens=[],states=[],views=[],selected=0,modal=null,busy=false,syncing=false,epoch=0,timer
// Short, interruptible entrances. Never keep the previous page for a crossfade.
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const moving=new Set()
function play(el,id,frames,duration=200,elapsed=0){
  if(!el?.animate||document.hidden||reduced.matches||elapsed>=duration)return
  for(const a of el.getAnimations())if(a.id===id)a.cancel()
  const a=el.animate(frames,{duration,easing:'cubic-bezier(.2,.7,.27,1)',id})
  if(elapsed>0)a.currentTime=elapsed
  moving.add(a)
  a.onfinish=a.oncancel=()=>moving.delete(a)
}
function settleMotion(){
  document.documentElement.classList.toggle('sleep',document.hidden)
  if(reduced.matches||document.hidden)for(const a of moving)a.cancel()
}
settleMotion()
reduced.addEventListener?.('change',settleMotion)
document.addEventListener('visibilitychange',settleMotion)
function reveal(el,back=false){
  // Keep the dialog opaque so the previous page never bleeds through the text.
  if(el===sheet)return play(el,'navigate',[{translate:back?'-7px 0':'0 9px'},{translate:'0 0'}],185)
  play(el,'navigate',[{opacity:.63,translate:back?'-7px 0':'0 9px'},{opacity:1,translate:'0 0'}],185)
}
function presentMail(p,v){
  const letter=p.querySelector('.thread[data-mail]')
  if(!letter){delete v.presentation;return}
  const {mail,state,side}=letter.dataset
  const key=mail+':'+state
  // Marking a letter as seen can refresh its DOM during the entrance.
  if(key!==v.presentation?.key)v.presentation={key,start:performance.now()}
  const elapsed=performance.now()-v.presentation.start
  const paper=letter.querySelector('.paper')
  const badge=letter.querySelector('.journey,.delivered')
  if(state==='queued'){
    play(paper,'fold',[{opacity:.6,scale:'1 .94'},{opacity:1,scale:'1 1'}],300,elapsed)
    play(badge,'waiting',[{opacity:.3,scale:'.42 1'},{opacity:.85,scale:'1 1'}],415,elapsed)
  }else if(state==='sent'){
    if(side==='in')play(paper,'unfold',[{opacity:.52,translate:'0 -9px',clipPath:'inset(0 0 33% 0)'},{opacity:1,translate:'0 0',clipPath:'inset(0)'}],425,elapsed)
    play(badge,'delivered',[{opacity:0,translate:'-24px 4px'},{opacity:1,translate:'0 0'}],390,elapsed)
  }
}
let composing=false
let voice
// Progressive loading keeps text available on an older running server too.
try{
  const {voiceInput}=await import('./voice.js')
  voice=voiceInput({
    read:()=>({ready:!busy&&!modal&&views[selected]?.page==='chat',composing,
      token:tokens[selected],room:states[selected]?.rooms.at(-1)?.id}),
    resize,
    submit(text,ticket){
      const box=root.querySelector('.composer textarea')
      if(!box||box.value||busy||composing||sheet.open)return
      box.value=text
      box.dispatchEvent(new Event('input',{bubbles:true}))
      const data=new FormData(box.form)
      if(ticket)data.set('ticket',ticket)
      handle(box.form,'chat',data)
    }
  })
}catch{/* Typing and letters do not depend on speech. */}
function font(value){
  const size=[16,17,20].includes(+value)?+value:16
  document.documentElement.style.setProperty('--tx',size+'px')
  document.documentElement.classList.toggle('big',size===20)
  try{localStorage.setItem('cups-font',String(size))}catch{}
  return size
}
let fontSize=16
try{fontSize=font(localStorage.getItem('cups-font'))}catch{}
function reserveNotice(){
  const el=$('#toast')
  const height=el.textContent?Math.ceil(el.getBoundingClientRect().height):0
  document.documentElement.style.setProperty('--notice',height+'px')
}
new ResizeObserver(reserveNotice).observe($('#toast'))
function toast(text){
  const el=$('#toast')
  clearTimeout(timer)
  el.textContent=text
  reserveNotice()
  timer=setTimeout(()=>{el.textContent='';reserveNotice()},3200)
}
function close(){
  const returning=sheet.open
  clearTimeout(modal?.autosave)
  modal=null
  sheet.close()
  sheet.innerHTML=''
  delete sheet.dataset.layout
  if(history.state?.sheet)history.back()
  if(!root.childElementCount&&states[selected]) {
    const v=views[selected]
    const restore=v.page==='chat'&&v.scrollRoom===states[selected].rooms.at(-1).id&&v.topAtOpen!==undefined
    build()
    if(restore) {
      const dialogue=$('.dialogue')
      if(dialogue) {
        dialogue.scrollTop=v.topAtOpen
        v.follow=dialogue.scrollTop+dialogue.clientHeight>=dialogue.scrollHeight-8
      }
    }
    delete v.topAtOpen
  }
  if(returning)reveal(root.querySelector(".workspace,.welcomeCopy"),true)
}
function focusTitle(){
  sheet.scrollTop=0
  sheet.querySelector('#sheetTitle')?.focus({preventScroll:true})
}
function open(mode,id='',i=selected,body) {
  const state=states[i]
  const html=body??sheetHtml(mode,id,state)
  toast('')
  clearTimeout(modal?.autosave)
  const draft=state?.drafts.find(d=>d.id===id)
  if((mode==='preview'||mode==='edit')&&html.includes('重新核对</h2>'))mode='stale'
  modal={mode,id,i,bond:state?.pair?.id,version:state?.pair?.version,revision:draft?.revision,stamp:draft?.stamp??''}
  sheet.dataset.layout=mode==='edit'&&draft?.parent?'reply':mode
  sheet.innerHTML=html
  if(sheet.querySelector('[name=fontSize]'))sheet.querySelector('[name=fontSize]').value=fontSize
  if(mode==='edit'&&sheet.querySelector('[name=lines]')) {
    sheet.querySelector('[name=lines]').value=(draft.lines||[]).join('\n')
    modal.editor=crypto.randomUUID()
    modal.seq=0
    modal.saved=0
  }
  if(!sheet.open) {
    if(!history.state?.sheet)history.pushState({sheet:true},'')
    sheet.showModal()
  }
  if(['choose','attach','edit','delay','preview','stale','range','conflict'].includes(mode)){
    const dialogue=$('.dialogue')
    if(dialogue) {
      const v=views[i]
      v.scrollRoom=state.rooms.at(-1).id
      v.topAtOpen=v.follow?undefined:dialogue.scrollTop
    }
    root.replaceChildren()
    toast('')
  }
  reveal(sheet)
  focusTitle()
  validateUI()
  measureProof()
  requestAnimationFrame(measureProof)
}
// Picker subpages keep their parent in memory only, outside the rendered DOM.
const readRefs=(f,name)=>f.getAll(name).map(value=>JSON.parse(value))
function topicFor(s,text='') {
  const best=/工作|加班|开会|公司|项目|方案/.test(text)?'工作':
    /想念|想你|很想见/.test(text)?'想念':
    /下周|计划|约好|订票/.test(text)?'计划':
    /心情|开心|沮丧|难过/.test(text)?'心情':'日常'
  return s.pair.allowed.includes(best)?best:s.pair.allowed.find(k=>k!=='原文')
}
function sourceRow(s,input) {
  const ref=JSON.parse(input.value)
  return candidates(s.rooms.at(-1),input.name==='quotes').find(row=>contains(row,ref))
}
function placeCuts(){
  for(const cut of sheet.querySelectorAll('.option .cut:not([hidden])')) {
    const option=cut.parentElement,text=option.querySelector('.userText')
    const range=document.createRange()
    range.selectNodeContents(text)
    const edge=option.getBoundingClientRect().right-cut.offsetWidth-14
    const bottom=text.getBoundingClientRect().bottom
    option.classList.toggle('trail',[...range.getClientRects()].every(b=>!b.width||b.bottom<bottom-32||b.right<=edge))
  }
}
function setChoice(option,row,ref) {
  if(!row)throw Error('片段已变化，请重新选择')
  const field=option.querySelector('input')
  field.value=JSON.stringify(ref)
  option.querySelector('.userText').outerHTML=showText(clipText(row,ref))
  const cut=option.querySelector('.cut')
  if(cut) {
    cut.hidden=!field.checked
    cut.textContent=row.start===ref.start&&row.end===ref.end?'截取片段':'调整片段'
    requestAnimationFrame(placeCuts)
  }
}
function openRange(row,i,fromChat,option) {
  const s=states[i],room=s.rooms.at(-1)
  const previous=option&&suspend()
  open('range','',i,rangeSheet(row,{fromChat,excerpt:!!option,canWrite:linked(s)&&!room.blocked,locked:!!room.blocked}))
  Object.assign(modal,{row,option,previous,fromChat})
  const t=sheet.querySelector('.sample')
  t.value=row.text
  if(option) {
    const ref=JSON.parse(option.querySelector('input').value)
    if(ref.start!==row.start||ref.end!==row.end)t.setSelectionRange(ref.start-row.start,ref.end-row.start)
  }
  refreshRange()
}
function selectedRange(){
  const t=sheet.querySelector('.sample')
  if(!t)return
  const {selectionStart:a,selectionEnd:b}=t
  const r=modal.row
  if(wholeChars(r.text,a,b)&&r.text.slice(a,b).trim())return {id:r.id,start:r.start+a,end:r.start+b}
}
function refreshRange(){
  if(modal?.mode!=='range'||modal.row?.lock||!sheet.querySelector('.sample'))return
  const ref=selectedRange()
  const text=ref?clipText(modal.row,ref):''
  $('#partnote').textContent=ref?'已选 '+lengthOf(text)+' 字':'可长按或拖动选字'
  $('#portion').textContent=text
  const quick=sheet.querySelector('[data-go=quick]')
  if(quick){
    quick.textContent=ref?'用选段写信':'用这条写信'
    sheet.querySelector('[data-go=omit]').textContent=ref?'排除选段':'排除整条'
  }else sheet.querySelector('footer .primary').disabled=!ref
}
function suspend(){
  const prev=modal,parent=document.createDocumentFragment()
  const scroll=sheet.scrollTop,y=sheet.querySelector('.sc')?.scrollTop||0
  const layout=sheet.dataset.layout
  parent.append(...sheet.childNodes)
  return {prev,parent,scroll,y,layout}
}
function pick(mode){
  const data=new FormData(sheet.querySelector('form'))
  const prev=modal,s=states[prev.i]
  const previous=suspend()
  open(mode,'',prev.i)
  modal.previous=previous
  if(mode==='delay')sheet.querySelector('[value="'+data.get('delay')+'"]').checked=true
  else if(mode==='attach'){
    const d=prev.editor&&s.drafts.find(x=>x.id===prev.id)
    const refs=d?(d.quoteRefs??[]):readRefs(data,'quotes')
    if(d&&!d.quoteRefs&&d.quotes?.length){
      // Do not expand an older whole-sentence grant to an adjacent sentence.
      for(const row of candidates(s.rooms.at(-1),true))for(const p of row.parts)
        if(d.quoteIds?.includes(p.id))refs.push({id:row.id,start:p.start,end:p.end})
    }
    for(const input of sheet.querySelectorAll('[name=quotes]')) {
      const row=sourceRow(s,input)
      const matches=refs.filter(ref=>contains(row,ref))
      for(const [n,ref] of matches.entries()){
        let option=input.closest('.option')
        if(n){const clone=option.cloneNode(true);option.after(clone);option=clone}
        option.querySelector('input').checked=true
        setChoice(option,row,ref)
      }
    }
    validateUI()
  }
}
function returnFromPicker(){
  const {prev,parent,scroll,y,layout}=modal.previous
  modal=prev
  sheet.replaceChildren(parent)
  sheet.dataset.layout=layout
  reveal(sheet,true)
  focusTitle()
  sheet.scrollTop=scroll
  if(sheet.querySelector('.sc'))sheet.querySelector('.sc').scrollTop=y
  validateUI()
}
function issue(error,i){
  if(error.status===401&&tokens.length){reset();return toast('登录已过期，请重新进入')}
  if(error.reason==='help'||error.reason==='calm') {
    if(error.reason==='help'||states[i]?.rooms.at(-1).blocked==='calm')return open(error.reason,'',i)
  }
  if(sheet.open){
    const msg=sheet.querySelector('.error')
    if(!msg)return toast(error.message)
    msg.textContent=error.message
    msg.scrollIntoView({block:'nearest'})
    sheet.querySelector('[name=password]')?.setAttribute('aria-invalid','true')
  }else toast(error.message)
}
async function request(op,data={},i=selected,keepalive=false){
  let r
  const cloud=states[i]?.cloudAssist===true&&(op==='chat'||op==='suggest'||(op==='draft'&&!data.manual))
  const mark=cloud&&$(op==='chat'?'.composer .scope > span':op==='suggest'?'.suggestions [data-go^="suggest:"]':'#sheet .submitRow .primary')
  const old=mark&&[...mark.childNodes]
  if(mark){
    mark.setAttribute('aria-live','polite')
    mark.textContent=op==='chat'?'回应中…':'整理中…'
  }
  try {
    r=await fetch('/api/'+op,{method:'POST',keepalive,headers:{'Content-Type':'application/json',...(tokens[i]?{Authorization:'Bearer '+tokens[i]}:{})},body:JSON.stringify(cloud?{...data,cloud:true}:data),signal:AbortSignal.timeout(cloud?16500:5000)})
  } catch {
    $('#network').hidden=false
    throw Object.assign(Error('无法连接，请检查服务后核对最新状态'),{unknown:true})
  } finally {
    if(mark){mark.removeAttribute('aria-live');mark.replaceChildren(...old)}
  }
  $('#network').hidden=true
  if(r.status===204&&op==='state')return {unchanged:true}
  const out=await r.json().catch(()=>{throw Object.assign(Error('请核对最新状态'),{unknown:true})})
  if(!r.ok)throw Object.assign(Error(out.error||'请刷新重试'),{status:r.status,reason:out.reason,consent:out.consent})
  if(out.state&&out.cursor)pollCursor.set(out.state,out.cursor)
  return out
}
// Edits stay inside this account's encrypted draft. Neither pagehide nor a
// successful checkpoint can create a preview revision or schedule delivery.
function scheduleSave(){
  const m=modal
  if(!m?.editor)return
  clearTimeout(m.autosave)
  m.seq++
  $('#saveStatus').textContent='保存中…'
  m.autosave=setTimeout(()=>savePending(m).catch(()=>{}),220)
}
async function savePending(m=modal){
  if(!m?.editor||m!==modal||m.saved===m.seq)return
  clearTimeout(m.autosave)
  const data=new FormData(sheet.querySelector('form'))
  const {id,editor,seq,stamp,bond}=m
  try {
    const out=await request('checkpoint',{
      id,editor,seq,stamp,bond,text:data.get('lines'),topic:data.get('topic')??undefined,
      tone:data.get('tone')||'',delay:+data.get('delay'),useSuggestion:m.adopted===true
    },m.i,true)
    if(m!==modal&&m!==modal?.previous?.prev||seq!==m.seq)return
    m.saved=seq
    m.stamp=out.stamp
    const d=states[m.i].drafts.find(d=>d.id===id)
    if(d)d.stamp=out.stamp
    if(m===modal) {
      $('#saveIssue').hidden=true
      $('#saveStatus').textContent='草稿已保存'
    }
  } catch(error) {
    if(m===modal&&seq===m.seq&&m.saved!==seq) {
      $('#saveIssue p').textContent=error.message
      $('#saveIssue').hidden=false
      $('#saveStatus').textContent='尚未保存'
    }
    throw error
  }
}
const pane=i=>$('[data-user="'+i+'"]')
function resize(t){
  if(t.closest('.firstMessage'))return
  const old=t.scrollTop
  t.style.height='auto'
  const max=Math.min(145,window.innerHeight*(window.innerHeight<=430?.22:.28))
  t.style.height=Math.max(parseFloat(getComputedStyle(t).lineHeight),Math.min(max,t.scrollHeight))+'px'
  t.scrollTop=old
}
function render(i,scroll) {
  const s=states[i],v=views[i],p=pane(i)
  if(!p||!s||i!==selected)return
  const old=p.querySelector('.scroll')?.scrollTop||0
  const left=p.querySelector('.summaries,.roomLinks')?.scrollTop||0
  const focus=p.contains(document.activeElement)&&document.activeElement.name==='text'?document.activeElement:null
  const range=focus?[focus.selectionStart,focus.selectionEnd]:null
  const previous=p.dataset.page
  p.dataset.page=v.page
  p.innerHTML=station(s,v)
  const prompt=!!(s.voiceAssist&&!s.demo&&!v.input&&!v.voiceNotified&&v.page==='chat')
  voice?.mount(p.querySelector('.composer'),prompt)
  if(prompt)v.voiceNotified=true
  const scroller=p.querySelector('.scroll')
  const aside=p.querySelector('.summaries,.roomLinks')
  if(aside&&scroll!=='reset')aside.scrollTop=left
  const t=p.querySelector('textarea')
  if(t&&p.offsetWidth) {
    t.value=v.input
    if(voice)voice.update()
    else resize(t)
    if(range){t.focus({preventScroll:true});t.setSelectionRange(...range)}
  }
  if(v.page==='chat'&&!s.rooms.at(-1).turns.length&&scroll==='bottom')scroll='top'
  if(v.page==='chat'){
    if(scroll)v.follow=scroll==='bottom'||!s.rooms.at(-1).turns.length
    scroller.addEventListener('scroll',()=>{
      if(scroller.isConnected&&v.page==='chat')v.follow=scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-8
    },{passive:true})
  }
  scroller.scrollTop=scroll==='bottom'||v.page==='chat'&&v.follow?scroller.scrollHeight:scroll?0:old
  if(v.page==='inbox')presentMail(p,v)
  else delete v.presentation
  if(previous!==v.page&&!focus)reveal(p.querySelector('.workspace'),v.page==='chat'&&!!previous)
}
function build(){
  if(!states[selected])return
  root.innerHTML=shell(states,selected)
  render(selected,views[selected].page==='chat'?'bottom':'top')
}
function reset(){
  voice?.cancel()
  voice?.forget()
  close()
  epoch++
  tokens=[];states=[];views=[];selected=0
  sessionStorage.removeItem('cups')
  root.innerHTML=landing()
  toast('')
}
const initial=index=>({index,page:index?'inbox':'chat',filter:'all',input:'',alarms:0})
async function enter(auth,registering=false){
  tokens=auth
  sessionStorage.setItem('cups',JSON.stringify(tokens))
  // Registration opens pairing in the same history entry. Popping the
  // registration dialog first can close its replacement on a fast response.
  if(!registering)close()
  selected=0
  states=[]
  views=tokens.map((_,index)=>initial(index))
  states[0]=(await request('state',{cursor:''},0)).state
  build()
}
function changed(i,s,scroll){
  const old=states[i]
  if(!old||i!==selected)return
  const v=views[i]
  const rel=old.pair?.id!==s.pair?.id
  if(!scroll && JSON.stringify(old)===JSON.stringify(s) && alerts(s).length===v.alarms)return
  if(unanswered(s).length>unanswered(old).length&&!sheet.open)toast('收件箱有一封新信')
  const n=alerts(s).length
  if(n>v.alarms&&!sheet.open)toast('共同清单里有一条提醒')
  v.alarms=n
  if(s.demo&&s.mail.some(m=>m.mine&&m.status==='sent'&&!old.mail.some(x=>x.id===m.id&&x.status==='sent')))v.newForPeer=true
  const prior=old.rooms.at(-1),current=s.rooms.at(-1)
  const appended=v.page==='chat'&&prior?.id===current?.id&&current?.turns.length>prior?.turns.length
  states[i]=s
  if(rel)Object.assign(v,{focus:null,newForPeer:false,uncertain:null,filter:'all'})
  render(i,scroll)
  if(appended&&!sheet.open&&v.follow){
    const fresh=pane(i)?.querySelector('.log .turn:not(:has(~ .turn))')
    if(fresh&&fresh.dataset.turn===current.turns.at(-1).id){
      const frames=[{opacity:.3,translate:'0 -7px'},{opacity:1,translate:'0 0'}]
      play(fresh,'arrival',frames,250)
      if(fresh.nextElementSibling?.matches('.hear'))play(fresh.nextElementSibling,'answer',frames,325)
    }
  }
}
const pollCursor=new WeakMap()
async function sync(){
  if(syncing||busy||composing||document.hidden||voice?.active())return
  if(!tokens.length) {
    if(!$('#network').hidden)try{$('#network').hidden=(await fetch(privateSite?'/app.webmanifest':'/health')).ok}catch{}
    return
  }
  syncing=true
  const original=epoch,i=selected
  try {
    const current=states[i]
    const out=await request('state',{cursor:pollCursor.get(current)||''},i)
    if(busy||composing||original!==epoch||voice?.active())return
    if(out.unchanged){
      if(current&&states[i]===current){
        if(alerts(current).length!==views[i].alarms)changed(i,current)
        if(!sheet.open)await seen(i)
      }
      return
    }
    const s=out.state
    if(!states[i]) {states[i]=s;build();return}
    const invalid=modal?.i===i&&(modal.bond!==s.pair?.id||modal.version!==s.pair?.version)
    const preview=modal?.mode==='preview'&&s.drafts.find(d=>d.id===modal.id)
    const changedRoom=['choose','range','attach','manage'].includes(modal?.mode)&&
      JSON.stringify(states[i].rooms.at(-1))!==JSON.stringify(s.rooms.at(-1))
    const obsolete=modal?.editor&&!s.drafts.some(d=>d.id===modal.id&&!d.locked)
    changed(i,s)
    pollCursor.set(states[i],out.cursor)
    if(!sheet.open)await seen(i)
    if(changedRoom)return open('stale','',i)
    if(invalid||obsolete||modal?.mode==='preview'&&preview?.revision!==modal.revision) {
      if(['preview','edit','choose','delay','attach','range'].includes(modal.mode)){
        if(modal.mode==='preview'&&s.mail.some(m=>m.id===modal.id))return showSent(i,modal.id)
        if(modal.editor&&modal.seq!==modal.saved) {
          $('#saveIssue').hidden=false
          $('#saveStatus').textContent='尚未保存'
          $('#saveIssue p').textContent='共享约定发生变化，请先复制本页文字。'
          return
        }
        open('stale',modal.id,i)
      } else {close();toast('配对或约定发生变化，请重新核对')}
    }
  }catch(err){if(err.status===401&&original===epoch)issue(err,i)}
  finally{syncing=false}
}
function showSent(i,id){
  const m=states[i].mail.find(item=>item.id===id)
  Object.assign(views[i],{page:'inbox',filter:m?.parent&&m.status==='sent'?'all':'out',focus:id,result:true,uncertain:null})
  close()
  build()
}
async function changeIdentity(i,mailId) {
  if(sheet.open||!states[selected]?.demo||!tokens[i]||i===selected)return
  const old=selected
  delete views[old].once
  toast('')
  root.replaceChildren()
  states[old]=null
  // Unsubmitted text remains only in this tab's per-identity memory.
  selected=i
  const v=views[i]
  v.newForPeer=false;v.focus=null
  try {
    const {state}=await request('state',{cursor:''},i)
    states[i]=state
    if(mailId||unanswered(state).length)Object.assign(v,{page:'inbox',filter:'all',focus:mailId})
    build()
    await seen(i)
  }catch(e){
    if(!states[i]){
      selected=old
      root.innerHTML='<div class="loading">连接中断，恢复后将重新载入原身份。</div>'
    }
    throw e
  }
}
async function seen(i) {
  const s=states[i],v=views[i]
  if(!s||v.page!=='inbox'||v.filter==='drafts'||v.uncertain||sheet.open)return
  const all=filtered(s,v)
  const m=all.find(x=>x.id===v.focus)||all[0]
  if(!m||m.mine||s.flags[m.id]?.seen||!pane(i)?.querySelector('.thread[data-mail="'+m.id+'"]'))return
  const original=epoch
  const {state}=await request('flags',{id:m.id,seen:true,bond:s.pair.id},i)
  if(epoch===original&&i===selected)changed(i,state)
}
function lines(data) {
  const lines=data.get('lines').split(/\r?\n/)
  const error=lineError(lines)
  if(error)throw Error(error)
  return lines
}
async function act(action,i,f,target) {
  const [op,key]=action.split(':')
  const id=key||modal?.id
  const v=views[i],s=states[i],p=s?.pair,room=s?.rooms.at(-1)
  const values=f?Object.fromEntries(f):{}
  const show=(mode,k='')=>open(mode,k,i)
  const done=text=>{close();if(text)toast(text)}
  const send=async(method,body={},scroll)=>{
    const out=await request(method,{bond:p?.id,...body},i)
    if(out.state)changed(i,out.state,scroll)
    return out
  }
  const inbox=()=>{Object.assign(v,{page:'inbox',filter:'all',focus:null,result:false,uncertain:null});render(i,'reset')}
  const draft=async(args)=>{
    const out=await send('draft',args)
    show('edit',out.draft)
    if(out.cloudFallback)sheet.querySelector('.meta')?.replaceChildren('本次按规则整理，请核对原意。')
  }
  const updateRange=async(method,body,consent)=>{
    const fromChat=modal.fromChat
    try {
      await send(method,{...body,consent})
      if(fromChat)return done(body.restore?'已解除排除，写信时仍需选择':'已排除，仅留在私聊')
      return show('manage')
    } catch(error) {
      if(error.reason!=='sourceConflict')throw error
      open('conflict','',i,'<h2 id="sheetTitle" tabindex="-1">这段话已用于写信</h2><div class="stack"><p></p><button class="soft" data-go="close">返回，保留原状</button><button class="danger" data-go="agreeRemove">确认排除并清理</button><div class="error" role="alert"></div></div>')
      sheet.querySelector('p').textContent=error.message
      modal.pending={method,body,consent:error.consent}
      modal.fromChat=fromChat
    }
  }
  if(f)switch(op) {
    case 'register':
    case 'login':
      await enter((await request(privateSite&&op==='register'?'activate':op,values)).tokens,op==='register')
      if(op==='register')show('pair')
      return
    case 'chat':{
      const ticket=values.ticket||voice?.take(values.text)
      const out=await request('chat',{bond:p?.id,text:values.text,room:room.id,ticket},i)
      v.once=out.listenOnce?{turn:out.turn,line:out.listenOnce}:null
      // A keystroke after submit belongs to the next message.
      if(v.input.startsWith(values.text))v.input=v.input.slice(values.text.length)
      changed(i,out.state,'bottom')
      if(states[i].rooms.at(-1).blocked)show(states[i].rooms.at(-1).blocked)
      return
    }
    case 'join':await send(op,values);return show('pair')
    case 'hours':await send('hours',{...values,quiet:f.has('quiet')});return done('收件时间已更新')
    case 'agree':await send(op,{version:modal.version,permissions:f.getAll('permissions')});return done(states[i].pair.active?'共享约定已更新':'已确认，等待另一方')
    case 'draft':{
      const parts=f.has('manual')?[]:readRefs(f,'parts')
      const available=candidates(room)
      const text=parts.map(ref=>{
        const row=available.find(x=>contains(x,ref))
        if(!row)throw Error('内容已变化，请重新选择')
        return clipText(row,ref)
      }).join('')
      return draft({parts,quotes:readRefs(f,'quotes'),topic:topicFor(s,text),room:room.id,manual:f.has('manual'),delay:10})
    }
    case 'attach':return act('approveQuotes',i,f)
    case 'delay': {
      returnFromPicker()
      const minutes=+values.minutes
      sheet.querySelector('input[name=delay]').value=minutes
      sheet.querySelector('[data-go=schedule] small').textContent=steps.find(([n])=>n===minutes)[1]
      scheduleSave()
      return
    }
    case 'edit':
      await send('preview',{id,stamp:modal.stamp,topic:values.topic,useSuggestion:modal.adopted===true,lines:lines(f),tone:values.tone||'',delay:+values.delay})
      return show('preview',id)
    case 'confirm':{
      if(modal.mode!=='preview'||modal.i!==selected||!modal.revision||modal.bond!==p?.id||modal.version!==p.version)
        return show('stale',id)
      measureProof()
      if(sheet.querySelector('.moreToReview'))return act('moreProof',i)
      const proof=sheet.querySelector('.proof')
      play(proof.querySelector('.paper'),'gather',[{scale:'1 1'},{scale:'.98 .92',opacity:.7}],225)
      proof.querySelectorAll('button').forEach(b=>b.disabled=true)
      proof.querySelector('.proofNotice').textContent='正在提交，请稍候。'
      proof.querySelector('.submitRow').innerHTML='<button class="primary" disabled>正在提交…</button>'
      proof.querySelector('.when').textContent='正在确认投递结果，请勿重复发送。'
      try {
        await send('confirm',{id,revision:modal.revision})
        showSent(i,id)
      }catch(error) {
        if(error.status===401)throw error
        if(!error.status||error.status>=500) {
          Object.assign(v,{page:'inbox',filter:'out',focus:null,uncertain:id})
          return close()
        }
        if(error.status===409||error.status===403||error.status===404){
          const current=await request('state',{},i).catch(()=>null)
          if(current)changed(i,current.state)
          if(states[i].mail.some(x=>x.id===id))return showSent(i,id)
          return show('stale',id)
        }
        show('preview',id)
        throw error
      }
      return
    }
    case 'propose':await send(op,{...values,id},'top');return done('已提交，等待对方确认')
    case 'remember':
    case 'saveMail':
    case 'preference':
    case 'editMemory':
      await send(op,{...values,room:room.id,id});return done('已保存到我的记忆')
    case 'privateNote':await send(op,values);return done('已保存，仅自己可见')
    case 'feedback':await send('flags',{id,...values,score:+values.score});return done('已记录')
    case 'erase':await send(op,values);reset();return toast('账号数据已删除')
  }
  switch(op) {
    case 'cloudAssist':
    case 'voiceAssist':
      v.once=null
      await send(op,{enabled:!s[op]})
      target.setAttribute('aria-checked',String(states[i][op]))
      return
    case 'nav':
      close()
      return act('tab:'+key,i)
    case 'direct':
      return draft({room:room.id,topic:topicFor(s),manual:true,delay:10})
    case 'fresh':
      if(!s.drafts.some(d=>!d.parent)&&!v.input)return act('new',i)
      return show('fresh')
    case 'part':case 'block': {
      const [turnId,pos]=key.split('.')
      const turn=room.turns.find(t=>t.id===turnId)
      const row=turn&&runs(turn).find(r=>r.start===+pos)
      if(!row)throw Error('内容已变化，请重新打开')
      return openRange(row,i,op==='part')
    }
    case 'excerpt': {
      const option=target.closest('.option')
      const field=option.querySelector('input')
      const row=sourceRow(s,field)
      if(!field.checked||!row)throw Error('内容已变化，请重新选择')
      return openRange(row,i,false,option)
    }
    case 'useClip':case 'useWhole': {
      const {row,option}=modal
      const ref=op==='useWhole'?refOf(row):selectedRange()
      if(!ref)return
      returnFromPicker()
      setChoice(option,row,ref)
      return validateUI()
    }
    case 'quick': {
      const {row}=modal
      const ref=selectedRange()||refOf(row)
      const topic=topicFor(s,clipText(row,ref))
      return draft({room:room.id,topic,parts:[ref],manual:false,delay:10})
    }
    case 'restore':case 'omit':case 'omitAll':case 'omitClip': {
      const {row}=modal
      const ref=op==='omitAll'?refOf(row):selectedRange()
      if(!ref&&op==='omitClip')return
      const data=op==='restore'?{id:row.id,restore:row.lock}:ref||refOf(row)
      return updateRange('excludeRange',{...data,room:room.id})
    }
    case 'agreeRemove':return updateRange(modal.pending.method,modal.pending.body,modal.pending.consent)
    case 'merge': {
      const t=sheet.querySelector('textarea')
      if(modal.original!==undefined){
        t.value=modal.original
        delete modal.original
      }else{
        modal.original=t.value
        t.value=t.value.replace(/\n+/g,' ')
      }
      validateUI()
      scheduleSave()
      t.focus({preventScroll:true})
      sheet.querySelector('.sc').scrollTop=0
      return
    }
    case 'dropLocal':return close()
    case 'close':
      if(modal.previous)return returnFromPicker()
      if(modal.reselect)return show('edit',modal.reselect)
      if(modal.mode==='range'&&!modal.fromChat)return show('manage')
      if(modal.mode==='preview') {
        // The revision is consumed only on explicit confirmation. Leaving the
        // proof must revoke it first; failure keeps the current identity locked.
        await send('reopen',{id,revision:modal.revision})
        return done('草稿已保存，仅自己可见')
      }
      if(modal.editor) {
        // handle() already required a successful checkpoint. A failed refresh
        // must not trap the editor; stale drafts still require a valid stamp.
        try{await send('state')}catch(error){
          if(!error.unknown)throw error
          return done('已保存，连接恢复后更新草稿列表')
        }
        toast('草稿已保存，仅自己可见')
      }
      return close()
    case 'approveQuotes':case 'detach': {
      const refs=op==='detach'?[]:readRefs(f,'quotes')
      if(refs.length>8)throw Error('最多另附 8 条原文')
      const prev=modal.previous.prev
      if(prev.editor) {
        const result=await send('attachments',{id:prev.id,stamp:prev.stamp,quotes:refs})
        const updated=result.state.drafts.find(x=>x.id===prev.id)
        prev.stamp=updated.stamp
        returnFromPicker()
        $('#quoted').innerHTML=attachments(updated,result.state,true)
      } else {
        returnFromPicker()
        const approved=$('#approvedQuotes')
        approved.replaceChildren()
        for(const ref of refs){
          const field=document.createElement('input')
          field.name='quotes';field.value=JSON.stringify(ref);field.type='hidden';approved.append(field)
        }
      }
      sheet.querySelector('[data-go=attach] small').textContent=refs.length?'已附 '+refs.length+' 条':'未附'
      return
    }
    case 'attach':return pick('attach')
    case 'schedule':return pick('delay')
    case 'retry':return savePending()
    case 'focusEditor':return sheet.querySelector('textarea').focus()
    case 'finishTyping':return sheet.querySelector('textarea').blur()
    case 'explain':{
      const hint=sheet.querySelector('.suggestions>.muted')
      hint.hidden=!hint.hidden
      return
    }
    case 'moreProof':{
      const body=sheet.querySelector('.proofBody')
      body.scrollBy({top:body.clientHeight*.84,behavior:'instant'})
      return measureProof()
    }
    case 'backChat':close();return act('tab:chat',i)
    case 'returnMail':return inbox()
    case 'verify':{
      const id=v.uncertain
      await send('state')
      if(states[i].mail.some(x=>x.id===id))return showSent(i,id)
      Object.assign(v,{uncertain:null,filter:'drafts'})
      render(i,'reset')
      return toast('我发的信中暂无这封信，请核对草稿后再决定')
    }
    case 'demo':return enter((await request('demo')).tokens)
    case 'logout':await Promise.all(tokens.map((_,j)=>request('logout',{},j)));return reset()
    case 'copy':
      await navigator.clipboard.writeText(s.invite.code)
      sheet.querySelector('[data-go="copy"]').textContent='已复制'
      return
    case 'invite':case 'revoke':case 'resume':
      await send(op);return show('pair')
    case 'receive':return changeIdentity(1-i,id)
    case 'switch':return changeIdentity(+key)
    case 'tab':
      Object.assign(v,{page:key,filter:'all',focus:null,result:true})
      render(i,key==='chat'?'bottom':'reset')
      return seen(i)
    case 'detail':case 'locate':{
      if(op==='locate')v.filter=s.flags[id]?.later?'later':'all'
      v.focus=id;v.result=true
      render(i,'top')
      return seen(i)
    }
    case 'filter':Object.assign(v,{filter:key,focus:null,result:true});render(i,'reset');return seen(i)
    case 'new':
      await send('newRoom')
      v.page='chat'; v.input=''
      render(i,'top')
      return done()
    case 'decline':await send(op);return toast('好，慢慢说。今天可以只聊聊')
    case 'manual':{
      const data=new FormData(sheet.querySelector('form'))
      data.append('manual','yes')
      return act('draft',i,data)
    }
    case 'redo':
      // Reselecting never silently deletes a person's saved changes.
      await send('state')
      show('choose')
      modal.reselect=id
      return
    case 'edit':{
      const revision=modal?.mode==='preview'?modal.revision:s.drafts.find(x=>x.id===id)?.revision
      if(revision)await send('reopen',{id,revision})
      return show('edit',id)
    }
    case 'reply':
      await seen(i)
      return draft({parent:id,manual:true})
    case 'suggest':{
      const {suggestion,suggestionCloud}=await send('suggest',{id})
      const tip=sheet.querySelector('.suggestions .tip')
      tip.querySelector('small').textContent=suggestionCloud?'文字助手':'规则建议'
      tip.querySelector('p').textContent=suggestion
      tip.hidden=false
      return
    }
    case 'insert':{
      const input=sheet.querySelector('[name=lines]')
      const tip=sheet.querySelector('.suggestions .tip')
      input.value+=(input.value.trim()?'\n':'')+tip.querySelector('p').textContent
      modal.adopted=true
      validateUI()
      scheduleSave()
      tip.hidden=true
      input.focus()
      return
    }
    case 'advance':
      await send('advance',{minutes:+key})
      return done()
    case 'stopSend':
      try{await send('cancel',{id})}
      catch(e){
        if(e.status!==409)throw e
        await send('state')
      }
      return showSent(i,id)
    case 'mute':case 'later':case 'read':
      await send('flags',{id,seen:true,...(op==='mute'?{mute:!s.flags[id]?.mute}:{later:op==='later'})})
      if(op==='read'){inbox();v.focus=id;render(i,'top')}else if(op==='later'){v.focus=null;render(i,'top');toast('已放入「稍后看」')}
      else toast(op==='later'?'已放入「稍后看」':'已更新静音设置')
      return
    case 'hide':return updateRange('exclude',{room:room.id,id,hide:true})
    case 'forgetPart':
      await send('exclude',{room:room.id,id,hide:false})
      return show('turn',modal.id)
    case 'correct':case 'incorrect':
      await send('rateMemory',{id,accurate:op==='correct'})
      return show('mem',id)
    case 'dismiss':await send('remind',{id,minutes:0});return toast('已清除这次提醒')
    case 'remind':await send('remind',{id:modal.id,minutes:+key});return done(+key?'已设置站内提醒':'提醒已清除')
    case 'accept':case 'reject':
      await send('decide',{id,key:s.list.find(x=>x.id===id).proposal.key,accept:op==='accept'})
      return toast(op==='accept'?'约定已生效':'提议已撤下')
    case 'sure':
      await send(key,{id:modal.id,...(key==='abandon'?{stamp:modal.stamp}:{})})
      return done('已完成')
    default:return show(op,key)
  }
}
async function handle(target,action,form) {
  if(voice?.active()){
    voice.cancel()
    if(action==='chat')return
  }
  if(action!=='chat')voice?.forget()
  if(busy||composing)return
  if(sheet.open&&!sheet.contains(target))return
  const i=Number(target.closest('[data-user]')?.dataset.user??modal?.i??selected)
  if(i!==selected)return
  busy=true;epoch++
  const editing=modal?.editor&&['close','edit','redo','abandon','schedule','attach','suggest'].includes(action.split(':')[0])?sheet.querySelector('form'):null
  try{
    if(editing){
      editing.inert=true
      await savePending()
    }
    await act(action,i,form,target)
  }
  catch(err){issue(err,i)}
  finally{if(editing)editing.inert=false;busy=false;sync()}
}
function measureProof(){
  const body=sheet.querySelector('.proofBody')
  if(!body)return
  const remaining=body.scrollHeight-body.clientHeight-body.scrollTop
  const names=body.querySelector('.endNames')
  const before=body.classList.contains('longProof')
  const namesHeight=before?names?.offsetHeight+17:0
  const long=body.scrollHeight-namesHeight>body.clientHeight+2
  if(before!==long)body.classList.toggle('longProof',long)
  const more=(before===long?remaining:body.scrollHeight-body.clientHeight-body.scrollTop)>2&&body.clientHeight>0
  body.closest('.review').classList.toggle('moreToReview',more)
}
function validateUI(){
  const form=sheet.querySelector('form')
  if(!form)return
  const main=form.querySelector('.submitRow .primary')
  switch(form.dataset.submit){
    case 'attach':case 'draft':{
      const quote=form.dataset.submit==='attach'
      const n=form.querySelectorAll(quote?'[name=quotes]:checked':'[name=parts]:checked').length
      const max=quote?8:12
      $('#count').textContent=n>max?'最多选 '+max+' 条':'已选 '+n+' 条'
      main.disabled=!n||n>max
      if(quote)main.textContent='附上 '+n+' 条原文'
      break
    }
    case 'edit': {
      let warning=''
      const input=form.querySelector('textarea')
      const text=input.value.trim()
      warning=lineError(input.value.split('\n'))
      main.disabled=!text||!!warning
      $('#limitIssue').textContent=warning||'最多 3 行、三句，每行 180 字。自动折行不计。'
      $('#limitIssue').classList.toggle('bad',!!warning)
      const merge=sheet.querySelector('[data-go=merge]')
      merge.hidden=modal.original===undefined&&input.value.split('\n').length<=3
      merge.textContent=modal.original===undefined?'把换行换成空格':'撤销合并'
      input.setAttribute('aria-invalid',warning?'true':'false')
      break
    }
    case 'login':case 'register':
      main.disabled=[...form.querySelectorAll('input')].some(x=>!x.value.trim()||x.value.length<x.minLength)
      break
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-go]')
  if(b)handle(b,b.dataset.go)
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  handle(e.target,e.target.dataset.submit,new FormData(e.target))
})
document.addEventListener('change',e=>{
  validateUI()
  if(modal?.editor&&e.target.closest('form[data-submit=edit]')&&e.target.tagName==='SELECT')return scheduleSave()
  if(e.target.name==='fontSize'){
    fontSize=font(e.target.value)
    const t=root.querySelector('.composer textarea')
    if(t)resize(t)
    viewport()
  }
  if(!['choose','attach'].includes(modal?.mode)||!['parts','quotes'].includes(e.target.name))return
  const row=sourceRow(states[selected],e.target)
  if(row)setChoice(e.target.closest('.option'),row,refOf(row))
})
document.addEventListener('input',e=>{
  if(e.target.name==='lines'&&modal)delete modal.original
  if(sheet.open&&!composing)validateUI()
  if(!composing&&e.target.closest('form[data-submit=edit]'))scheduleSave()
  const panel=e.target.closest('.station')
  if(panel&&e.target.tagName==='TEXTAREA') {
    views[panel.dataset.user].input=e.target.value
    if(voice)voice.changed()
    else {
      panel.querySelector('button[aria-label="发送到私聊"]').disabled=!e.target.value.trim()
      resize(e.target)
    }
  }
})
document.addEventListener('select',refreshRange)
document.addEventListener('selectionchange',refreshRange)
document.addEventListener('compositionstart',e=>{
  composing=true
  if(e.target.closest('.composer'))voice?.changed()
})
document.addEventListener('compositionend',e=>{
  composing=false
  if(e.target.closest('.composer'))voice?.update()
  if(e.target.closest('form[data-submit=edit]')){validateUI();scheduleSave()}
})
document.addEventListener('keydown',e=>{
  if(!e.isComposing&&e.keyCode!==229&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&e.target.closest('.composer')) {
    e.preventDefault()
    e.target.form?.requestSubmit()
  }
})
sheet.addEventListener('cancel',e=>{e.preventDefault();if(!busy)handle(sheet,'close')})
sheet.addEventListener('scroll',e=>{if(e.target.classList?.contains('proofBody'))measureProof()},true)
sheet.addEventListener('load',measureProof,true)
window.addEventListener('popstate',async()=>{
  if(!sheet.open)return
  if(!busy)await handle(sheet,'close')
  if(sheet.open&&!history.state?.sheet)history.pushState({sheet:true},'')
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)savePending().catch(()=>{})
  else sync()
})
window.addEventListener('pagehide',()=>{
  savePending().catch(()=>{})
  if(modal?.mode==='preview'){
    const {bond,id,revision,i}=modal
    request('reopen',{bond,id,revision},i,true).catch(()=>{})
  }
})
window.addEventListener('pageshow',sync)
function viewport(){
  const vv=window.visualViewport
  if(vv&&vv.scale!==1)return
  const h=vv?.height||innerHeight
  document.documentElement.style.setProperty('--vh',h+'px')
  const focused=document.activeElement
  const typing=focused.matches('.composer textarea,.letterEdit textarea')&&(h<540||innerHeight-h>125)
  document.body.classList.toggle('typing',typing)
  document.body.classList.toggle('shortKeyboard',typing&&h<375)
  document.documentElement.style.setProperty('--vvTop',(vv?.offsetTop??0)+'px')
  if(typing){
    if(focused.closest('.composer')){
      const scroller=pane(selected)?.querySelector('.scroll')
      if(scroller&&views[selected]?.follow)scroller.scrollTop=scroller.scrollHeight
    } else requestAnimationFrame(()=>focused.scrollIntoView({block:'nearest'}))
  }
  requestAnimationFrame(()=>{
    const messages=pane(selected)?.querySelector('.dialogue')
    if(messages&&views[selected]?.follow)messages.scrollTop=messages.scrollHeight
    placeCuts()
    measureProof()
  })
}
window.visualViewport?.addEventListener('resize',viewport)
window.visualViewport?.addEventListener('scroll',()=>{
  document.documentElement.style.setProperty('--vvTop',window.visualViewport.offsetTop+'px')
})
window.addEventListener('resize',viewport)
document.addEventListener('focusin',viewport)
document.addEventListener('focusout',()=>requestAnimationFrame(viewport))
viewport()
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
root.innerHTML=landing()
try{
  busy=true
  if(history.state?.sheet)history.replaceState(null,'')
  if(location.pathname==='/trial') {
    history.replaceState(null,'','/')
    await enter((await request('demo')).tokens)
  } else {
    const saved=JSON.parse(sessionStorage.getItem('cups')||'[]')
    if(saved.length)await enter(saved)
  }
}catch(err){issue(err,0)}
finally{busy=false}
setInterval(sync,2200)
