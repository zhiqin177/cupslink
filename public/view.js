import {runs} from './segments.js'
import {brand,icon,hero,stationery,delivered,thread as flourish} from './art.js'
export const privateSite=globalThis.document?.documentElement?.dataset?.private==='true'
export const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
export const btn=(action,label,cls='soft',glyph='',attrs='')=>`<button type="button" class="${cls}" data-go="${esc(action)}" ${attrs}>${glyph?icon(glyph):''}${label}</button>`
export const tool=(action,label,glyph)=>btn(action,'','tool',glyph,`title="${label}" aria-label="${label}"`)
export const brief=(text,ico='lock')=>`<div class="brief">${icon(ico,17)}<span>${text}</span></div>`
// Share only formatters. Never retain conversation data or a stale "today".
const formatters=new Map()
export function date(t,s,full=false){
  if(!Number.isFinite(t))return '时间未记录'
  const zone=s.window?.zone||'Asia/Shanghai'
  let fmt=formatters.get(zone)
  if(!fmt){
    fmt={hm:new Intl.DateTimeFormat('zh-CN',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}),
      day:new Intl.DateTimeFormat('zh-CN',{timeZone:zone,month:'long',day:'numeric'})}
    if(formatters.size>=12)formatters.delete(formatters.keys().next().value)
    formatters.set(zone,fmt)
  }
  if(!full)return fmt.hm.format(t)
  const [m,d]=fmt.day.formatToParts(t).filter(x=>x.type!=='literal')
  const day=Number.parseInt(m.value)+' 月 '+Number.parseInt(d.value)+' 日'
  return full==='day'?day:day+'  '+fmt.hm.format(t)
}
export const hours=s=>!s.window?'时间未设置':s.window.start===s.window.end?'全天收件':s.window.start+' — '+s.window.end
export const live=s=>s.pair?.time??Date.now()
export const parts=s=>(s.rooms.at(-1)?.turns||[]).flatMap(t=>t.parts||[])
export const status={queued:'待投递',sent:'已送达',void:'已失效',expired:'已失效',cancelled:'已取消'}
export const alerts=s=>s.list.filter(e=>s.flags[e.id]?.alarm<=live(s))
export const unanswered=s=>s.mail.filter(m=>!m.mine&&!s.flags[m.id]?.seen&&!s.flags[m.id]?.mute&&!s.flags[m.id]?.later)
export const feedbackDue=(s,m)=>!m.parent&&m.status==='sent'&&Number.isFinite(m.delivered)&&m.delivered+172800000<=live(s)&&!s.flags[m.id]?.direct
export const linked=s=>s.pair?.active && s.pair.allowed.some(k=>k!=='原文')
export function landing(){
  const start=privateSite?btn('login','登录','primary','arrow'):btn('demo','双人试玩','primary','arrow')
  return `<div class="welcome">
    <header><b class="brand identity">传声筒</b><nav aria-label="开始使用">${privateSite?btn('privacy','隐私说明','plain'):btn('guide','怎么玩','plain')+btn('login','登录','access')}</nav></header>
    <section class="invitation">
      ${hero}
      <div class="welcomeCopy">
        <h1>两个人的声音</h1>
        <p>先在私聊里，说给自己听。<br>再挑几句，写封信给对方。</p>
        ${start}
        <small>${privateSite?'仅限两位受邀者':'一个人就能体验两端，请用虚构资料'}</small>
        ${btn('register',privateSite?'使用专属激活码':'创建本机账号','plain')}
      </div>
    </section>
    ${privateSite?'':`<footer>${btn('privacy','隐私说明','plain','lock')}<a href="/monitor" target="_blank" rel="noopener">运行状态${icon('arrow',15)}</a></footer>`}
  </div>`
}
export function shell(states,index) {
  return `<section class="station selected" data-user="${index}"></section>`
}
function dock(s,v) {
  const names=v.index?[s.pair?.peer,s.name]:[s.name,s.pair?.peer]
  const picker=s.demo?`<div class="trial">${btn('guide','试玩','guide')}
    <div class="switcher">${names.map((name,i)=>name?btn('switch:'+i,esc(name)+(v.newForPeer&&i!==v.index?'<b class="dot" aria-label="有新信"></b>':''),i===v.index?'chosen':'','',`aria-pressed="${i===v.index}"`):'').join('')}</div>
    ${s.pair?btn('clock',`<span>${date(live(s),s)}</span> 快进`,'timeControl'):''}
    ${btn('leave','退出','exit')}
  </div>`:`<div class="soloName wide"><b>${esc(s.name)}</b><small>${privateSite?'专属账号':'本人账号'}</small></div>`
  const entries=[['chat','私聊',0],['inbox','我的信箱',unanswered(s).length],['list','共同清单',alerts(s).length+s.list.filter(i=>i.proposal&&!i.proposal.mine).length]]
  return `<div class="dock">${brand}<nav class="wide" aria-label="${esc(s.name)}的空间">${entries.map(([key,label,n])=>
    btn('tab:'+key,icon(key==='inbox'?'mail':key,20)+label+badge(n),v.page===key?'active':'','',v.page===key?'aria-current="page"':'')
  ).join('')}</nav>${btn('settings','个人设置','wide','tune')}<div class="ripple wide" aria-hidden="true">${flourish}</div>${picker}</div>`
}
export const badge=n=>n?`<b class="count" aria-label="${n} 条待查看">${n}</b>`:''
function banner(s){
  if(s.pair?.active)return ''
  return btn('pair',s.pair?s.pair.paused?'已暂停投递 · 查看恢复方式':'核对昵称并确认约定':'邀请另一半，开启双人功能','notice','mail')
}
function heading(s,page){
  if(page==='chat')return `<header class="bar"><div>${tool('more','更多与正文字号','menu')}${alerts(s).length||s.list.some(x=>x.proposal&&!x.proposal.mine)?'<i class="dot"></i>':''}</div>${brand}<b class="chatTitle wide">我的私聊</b>
    <div><button class="wide tool historyToggle" type="button" popovertarget="chatRecords" aria-label="对话记录" title="对话记录">${icon('history')}</button>${btn('tab:inbox',icon('mail',22)+badge(unanswered(s).length),'tool','','aria-label="我的信箱" title="我的信箱"')}</div></header>`
  return `<header class="bar">${tool('tab:chat','返回私聊','back')}<b>${page==='list'?'共同清单':'我的信箱'}</b>${page==='list'?tool('more','更多','menu'):'<i></i>'}</header>`
}
export function station(s,v){
  return `${dock(s,v)}<div class="workspace ${v.page}">${v.page==='chat'?conversation(s,v):v.page==='inbox'?inbox(s,v):list(s)}</div>`
}
/* Keep a short Chinese ending together. Actual typed text and explicit breaks are untouched. */
const words=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'word'}):null;
function readable(s){
 return String(s??'').split('\n').map(line=>{
   const m=line.match(/([\p{Script=Han}]{4,12})([，、。！？…；：”」】）~～?!.]{0,2})$/u);
   if(!m||line.length>2500)return esc(line);
   let tail='';
   for(const atom of (words?[...words.segment(m[1])].map(o=>o.segment):[...m[1]]).reverse()){
     tail=atom+tail;if([...tail].length>=3)break
   }
   if([...tail].length>5)return esc(line);
   tail+=m[2];return esc(line.slice(0,-tail.length))+'<span class="unit">'+esc(tail)+'</span>'
 }).join('\n')
}
export const showText=s=>'<span class="userText" dir="auto">'+readable(s)+'</span>';

function bubbles(t,s,archive=false,compact=false,display) {
  const ai=t.parts.find(p=>p.role==='assistant')
  const ref=t.ref&&s.memories.find(m=>m.id===t.ref)
  const bubbles=runs(t).filter(p=>p.text.trim()).map(row=>{
    const flag=row.lock?`<span class="flag">${icon('lock',15)}不用于写信</span>`:''
    const label=flag+showText(row.text)
    const cls='spoken'+(row.lock?' blocked':'')
    return archive?`<span class="${cls}">${label}</span>`:btn('part:'+t.id+'.'+row.start,label,cls,'','title="选择、排除或管理记忆"')
  }).join('')
  return `<div class="turn" data-turn="${esc(t.id)}"><div class="bubble">${bubbles}</div></div>
    ${ai&&!compact?`<div class="hear"><div class="listener">${icon('listen',19)}倾听助手<small>${t.cloud?"文字助手":t.fallback?"规则回复 · 已回退":privateSite?"规则回复":"本机规则" }</small></div>
    <div class="reply">${showText(t.cloud?ai.text:display||ai.text)}</div>
    ${display&&t.cloud?'<div class="ref muted">语气辅助 · '+showText(display)+'</div>':''}
    ${ref?btn('mem:'+ref.id,(t.cloud?'相关记忆「':'参考了「')+esc(ref.text.slice(0,19))+'」','ref plain','book'):''}</div>`:''}`
}
export const history=(room,s,archive=false,liveChat=false,once)=>room.turns.map((t,i)=>{
  const next=room.turns[i+1]
  const acknowledgement=turn=>turn?.parts.some(x=>x.role==='assistant'&&x.ack&&!x.hide)
  const compact=liveChat&&!t.ref&&!t.offer&&acknowledgement(t)&&acknowledgement(next)
    && next.at>=t.at&&next.at-t.at<90000
  return bubbles(t,s,archive,compact,liveChat&&!next&&s.voiceAssist&&once?.turn===t.id?once.line:null)
}).join('')
function firstVisible(room){
  for(const turn of room.turns){
    const part=turn.parts.find(x=>x.role==='me'&&!x.hide)
    if(part)return part
  }
}
function records(s){
  const rooms=s.rooms.filter(r=>r.turns?.length).reverse()
  const today=date(live(s),s,'day')
  let previous=''
  const records=rooms.map(r=>{
    const last=r.turns.at(-1),day=date(last.at,s,'day'),label=day===today?'今天':'更早'
    const group=label!==previous?`<h4>${label}</h4>`:''
    previous=label
    const part=firstVisible(r)
    return group+btn('room:'+r.id,`<b>${esc(part?.text||'私密对话')}</b><small>${day===today?date(last.at,s):day}</small>`,r===s.rooms.at(-1)?'current':'')
  }).join('')
  return `<aside popover class="records" id="chatRecords"><h2>对话记录</h2>${btn('fresh','新对话','outline','plus')}
  <div class="roomLinks">${records||'<p>还没有对话记录</p>'}</div>${brief('仅自己可见')}</aside>`
}
const quietIntro=`<div class="vIntro">${stationery}<div class="reply">今天，想从哪里说起？</div><p>我在听。只说一句也可以。</p></div>`
function conversation(s,v){
  const room=s.rooms.at(-1)
  const active=room.turns.length
  const draft=s.drafts.find(d=>!d.parent&&!d.locked&&d.version===s.pair?.version)
  const action=draft?'edit:'+draft.id:active?'choose':'direct'
  const mark=btn('privacy',icon('lock',15)+(s.cloudAssist&&!room.blocked?'<span>文字助手 · 云端</span>':'<span><span class="aWord">私聊</span>仅自己可见</span>'),'scope')
  const write=room.blocked?btn(room.blocked,room.blocked==='help'?'求助方式':'私密草稿','short'):
    !linked(s)?btn('pair',s.pair?'共享约定':'邀请配对','short','mail'):
    btn(action,icon('pen',17)+(draft?'继续草稿':active?'选句写信':'直接写信'),'short')
  const text=`<textarea aria-label="${active?'私聊输入':'与倾听助手私聊'}" maxlength="1500" name="text" rows="1" placeholder="${active?'接着说…':'今天想聊点什么？'}" required></textarea>`
  const submit=`<button class="round" aria-label="发送到私聊" ${v.input?.trim()?'':'disabled'}>${icon('up',20)}</button>`
  const offer=room.turns.at(-1)?.offer&&!room.declined&&linked(s)&&!room.blocked
  const start=room.turns[0]?.at
  const day=date(start,s,'day')
  const time=Number.isFinite(start)?`<time class="chatDate">${day===date(live(s),s,'day')?'今天':day}　${date(start,s)}</time>`:''
  const body=`<section class="scroll sc dialogue">${banner(s)}${active?`<div class="log">${time}${history(room,s,false,true,v.once)}</div>`:quietIntro}
    ${offer?'<div class="offer">'+btn('decline','只想聊聊','soft')+write+'</div>':''}
    ${room.blocked?btn('fresh','新对话','plain','plus'):''}</section>
    <form data-submit="chat" class="composer write">
      <div class="context">${mark}${active?btn('manage',icon('cut',16)+'排除内容','manage'):''}${write}</div>
      <div class="typing">${text}${submit}</div></form>`
  return `${records(s)}<section class="talk">${heading(s,'chat')}${body}</section>`
}

export const provenance=m=>m.ai===true?(m.parent?'助手代拟':'选句整理'):m.ai===false?(m.parent?'亲笔回信':'本人手写'):'来源未记录'
const mailMeta=m=>provenance(m)+(m.topic?' · '+esc(m.topic):'')+(m.tone?' · '+esc(m.tone):'')
export function attachments(m,s,own){
  return (m.quotes||[]).map(x=>`<section class="raw"><h4><b>${icon('clip',16)}所附原文</b><span>${x.role==='me'?esc(own?s.name:s.pair.peer):'倾听助手'}</span></h4><p>${showText(x.text)}</p></section>`).join('')
}
export const names=s=>`<b>${esc(s.name)}</b> ${icon('arrow',19)} <b>${esc(s.pair.peer)}</b>`
export function letter(m,s,preview=false,art=true,draft=false) {
  const mine=m.mine||preview||draft
  const from=mine?s.name:s.pair.peer,to=mine?s.pair.peer:s.name
  const title=(from?.length||0)+(to?.length||0)>10?`<div class="longroute"><div><span>发件人</span><b>${esc(from)}</b></div><div><span>收件人</span><b>${esc(to)}</b></div></div>`:
    `<div class="route"><b>${esc(from)}</b>${icon('arrow',19)}<b>${esc(to)}</b></div>`
  return `<div class="paper"><div class="authorLine">${title}<span class="meta">${mailMeta(m)}</span></div>
    <div class="letter">${m.lines?.length?m.lines.map(showText).join(''):draft?'还没动笔':'暂无正文'}</div>
    ${attachments(m,s,mine)}</div>`
}
export function resultCard(title,desc,kind='alert'){
  return `<div class="result"><div class="${kind==='check'?'success':'warning'}">${icon(kind,34)}</div><h3>${title}</h3><p>${desc}</p></div>`
}
function actions(m,s){
  const f=s.flags[m.id]||{}
  const draft=s.drafts.find(d=>d.parent===m.id&&d.version===s.pair?.version)
  const can=s.pair.active&&s.pair.allowed.includes(m.topic)
  const reply=can?btn(draft?'edit:'+draft.id:'reply:'+m.id,draft?'继续回信':'写回信','primary','pen'):''
  const secondary=btn((f.later?'read:':'later:')+m.id,f.later?'移回信箱':'稍后看','plain')+btn('mute:'+m.id,f.mute?'取消静音':'静音','plain')+btn('saveMail:'+m.id,'记住','plain')
  return `<div class="row letterActions ${m.parent?'answer':''}">${m.parent?reply+secondary:secondary+reply}</div>`
}
// Only a sender receives after and sentAt. This describes the user's own
// minimum delay, never an estimate of the other account's availability.
export function waiting(m) {
  if(!m.mine||m.status!=='queued'||!Number.isFinite(m.sentAt)||!Number.isFinite(m.after))return ''
  const delay=new Map([[10,'10 分钟'],[60,'1 小时'],[180,'3 小时']]).get((m.after-m.sentAt)/60000)
  return delay?'已选从确认时起至少等 '+delay+'。':''
}
function thread(m,s,v) {
  const f=s.flags[m.id]||{}
  const peer=esc(s.pair.peer)
  const parent=m.parent&&s.mail.find(x=>x.id===m.parent)
  const queued=m.status==='queued'
  const sent=m.status==='sent'
  const at=date(m.delivered,s,true)
  const receipt=m.mine&&m.parent&&sent&&parent&&!s.flags[parent.id]?.later
  const delivery=m.mine?
    queued?`<div class="line">${brief('待投递','clock')}<span class="journey">${flourish}</span>${btn('cancel:'+m.id,'取消发送','plain alert')}</div>
      <small>${date(m.sentAt,s,true)} 确认发送</small>`:`<div class="postmark">${brief('已送达　·　'+at,'check')}${delivered}</div>`:
    `<div class="postmark"><div><h3>${peer}的${m.parent?'回信':'来信'}</h3><time>已送达 · ${at}<span class="desktopMeta"> /　${mailMeta(m)}</span></time></div>${sent?delivered:stationery}</div>`
  const reason=m.status==='cancelled'?'这封信没有送达'+peer+'。':m.status==='expired'?'这封信在 48 小时内未能送达。<br>'+peer+'没有收到它。':'共享约定发生变化，这封信没有送达。'
  if(!sent&&!queued&&v.result!==false)return `<article class="thread">${resultCard(m.status==='cancelled'?'已取消发送':'信件已失效',reason,m.status==='cancelled'?'x':'clock')}${btn('returnMail','返回收件箱','primary')}${m.status!=='cancelled'?btn('tab:chat','回到私聊','plain'):''}</article>`
  const link=m.parent&&parent?btn('locate:'+parent.id,'查看'+(parent.mine?'我发的信':'收到的信')+icon('chev'),'jump','mail'):''
  const replies=s.mail.filter(x=>x.parent===m.id&&!s.flags[x.id]?.later)
  const preview=receipt?`<time>${date(parent.delivered,s,true)}</time>${letter(parent,s,false,false)}
    <div class="postmark">${brief('我的回信已送达　·　'+at,'check')}${delivered}</div>${letter(m,s,false,false)}`:
    `<div class="activity ${queued?'queued':''}">${sent||queued?delivery:brief(status[m.status]+' · '+reason,'clock')}</div>${letter(m,s)}${link}`
  return `<article data-state="${esc(m.status)}" data-side="${m.mine?'out':'in'}" class="thread ${receipt?'receipt':''}" data-mail="${m.id}">
    ${preview}
    ${queued?`<p class="queuedHint">${waiting(m)}按对方的收件时间送达。确认后满 <span class="unit">48 小时</span><span class="unit">仍未送达，</span>这封信才会失效。</p>
      ${s.demo?btn('clock','推进试玩时间','soft','fast'):''}`:''}
    ${!m.mine?actions(m,s):''}
    ${replies.map(x=>btn('locate:'+x.id,(x.mine?'我的回信 · '+status[x.status]:peer+'的回信')+icon('chev'),'jump','mail')).join('')}
    ${sent&&s.demo&&m.mine?btn('receive:'+m.id,'切换到'+peer+'收信'+icon('arrow'),'soft deliver'):''}
    ${feedbackDue(s,m)?btn('feedback:'+m.id,'48 小时后 · 自愿反馈','soft','help'):f.direct?'<small>已记录个人反馈</small>':''}
  </article>`
}
export function filtered(s,v) {
  if(v.filter==='drafts')return s.drafts
  return s.mail.filter(m=>v.filter==='later'?s.flags[m.id]?.later:v.filter==='out'?m.mine:!s.flags[m.id]?.later)
    .reverse().sort((a,b)=>(b.delivered??b.sentAt??0)-(a.delivered??a.sentAt??0))
}
function draftEntry(d,s){
  return `<article class="draft">${brief(d.locked?'来源已被保护，仅保留本人副本，不能发送':'草稿仅自己可见')}${letter(d,s,false,false,true)}
   <div class="line">${btn('abandon:'+d.id,'放弃草稿','plain alert')}${btn('edit:'+d.id,d.parent?'继续回信':'继续编辑','primary','pen')}</div></article>`
}
function inbox(s,v) {
  const items=filtered(s,v)
  const selected=items.find(m=>m.id===v.focus)||items[0]
  const draft=v.filter==='drafts'
  const tabs=[['all','全部'],['out','我发的'],['later','稍后看'],['drafts','草稿'+(s.drafts.length?' '+s.drafts.length:'')]]
  const filters=tabs.map(([key,label])=>btn('filter:'+key,label,key===v.filter?'on':'plain','','aria-pressed="'+(key===v.filter)+'"')).join('')
  const today=date(live(s),s,'day')
  const directory=items.map(m=>{
    const t=m.delivered??m.sentAt
    const label=draft?(m.parent?'回信':'草稿'):m.mine?(m.parent?'我的回信':'我发的')+' · '+status[m.status]:esc(s.pair.peer)+(m.parent?'的回信':'的来信')
    const day=draft?'':date(t,s,'day')
    const time=day===today?date(t,s):day
    return btn('detail:'+m.id,`<span class="line"><b>${label}</b><small>${time}</small></span><span>${esc(m.lines?.[0]||'还没动笔')}</span>`,selected===m?'current':'')
  }).join('')
  const empty=`<div class="empty">${stationery}
    <h3>${v.filter==='all'?'信箱里静悄悄的':draft?'还没有草稿':v.filter==='later'?'暂时没有搁置的来信':'还没有寄出信件'}</h3>
    <p>${v.filter==='all'?'新的近况和回信都会出现在这里。':draft?'未发送的草稿仅自己可见。':'有空再来就好。'}</p>
    <b>我的收件时间　${hours(s)}</b>${btn('hours','收件时间','outline','clock')}</div>`
  const body=v.uncertain?resultCard('发送结果待核实','暂时无法确认这封信有没有发出。<br>请先查看收件箱，避免重复发送。')+btn('verify','查看我发的信','primary'):
    selected?(draft?draftEntry(selected,s):thread(selected,s,v))+
      (items.length>1?`<div class="mobile otherMail"><h4>其他信件</h4>${directory}</div>`:''):empty
  return `<aside class="directory">${heading(s,'inbox')}<div class="filters">${filters}</div>
    <div class="wide summaries">${directory||'<p>暂时没有'+(draft?'草稿':'信件')+'</p>'}</div>
    ${btn('hours','我的收件时间','wide plain','clock')}</aside>
    <div class="scroll mailbox"><div>${banner(s)}${body}${selected?btn('hours','我的收件时间'+icon('chev',16),'mobile hoursLink','clock'):''}</div></div>`
}
export const listValue=v=>`<p>${esc(v.text)}</p>${v.date?`<small>${esc(v.date)}</small>`:''}`
function list(s){
  const editable=s.pair?.active
  return `${heading(s,'list')}<div class="scroll promises">${banner(s)}${s.list.length?s.list.map(item=>{
    const p=item.proposal,alarm=s.flags[item.id]?.alarm
    return `<article class="entry">
    ${item.value?`<div class="entryBody">${brief('双方已确认','check')}${listValue(item.value)}
    <div class="line">${editable&&!p?btn('propose:'+item.id,'修改','plain'):''}
    ${btn((alarm&&alarm<=live(s)?'dismiss:':'alarm:')+item.id,alarm?alarm<=live(s)?'提醒到啦 · 知道了':'提醒 '+date(alarm,s,true):'提醒我','plain')}</div></div>`:''}
    ${p?`<div class="entryBody">${brief((p.mine?'等待对方确认':esc(s.pair.peer)+'提议')+(item.value?'变更':''),'list')}${listValue(p.value)}
    ${editable&&p.mine?btn('reject:'+item.id,'撤销提议','plain alert'):''}</div>
    ${editable&&!p.mine?`<div class="row">${btn('reject:'+item.id,'暂不同意','outline')}${btn('accept:'+item.id,'确认约定','primary')}</div>`:''}`:''}</article>`
  }).join(''):`<div class="empty">${stationery}<h3>把期待写在一起</h3><p>下次见面，或一件想一起做的小事。<br>双方确认后，才会成为共同约定。</p></div>`}
  ${editable?btn('propose','提出新约定',s.list.length?'soft':'primary','plus'):''}</div>`
}
