import {runs,candidates,contains,overlaps,wholeChars,clipText,refOf,lineError} from '../public/segments.js'
import {scryptSync,timingSafeEqual} from 'node:crypto'
import {id,digest,openStore} from './storage.mjs'
import {voiceTurns} from './voice-turn.mjs'
import {conversation,material,usable} from './assistant.mjs'
import {hour,lifetime,topics,scopes,anytime,active,allowed,clock,permitted} from './relay.mjs'
import {newRoom,talk,remember,compose,replyTo,risk,prohibited,sensitivity,protectedRoom} from './listener.mjs'

export class Problem extends Error {
  constructor(message,status=400,reason=''){super(message);this.status=status;this.reason=reason}
}
function need(ok,message='操作无效，请刷新重试',status=400){if(!ok)throw new Problem(message,status)}
function str(value,size=180,empty=false){
  need(typeof value==='string' && value.length<=size && (empty||value.trim()) && !/[\x00-\x08\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(value),'请检查文字长度与内容')
  return value.trim()
}
const unique=(values,max=20)=>{
  need(Array.isArray(values)&&values.length<=max&&values.every(v=>typeof v==='string'))
  return [...new Set(values)]
}
const find=(arr,key)=>{
  const item=arr.find(a=>a.id===key)
  need(item,'内容不存在或已失效',404)
  return item
}
function safe(text){
  const r=risk(text)
  if (r) throw new Problem(r==='help'?'已停止分享，请先照顾好自己的安全':'先缓一缓，这次请留在私聊里',422,r)
  need(!prohibited(text),'请去掉标为保密的句子')
}
function schedule(x){
  const zone=str(x.zone,70)
  try { clock(zone) } catch { throw new Problem('请选择有效时区') }
  const result={zone,quiet:x.quiet===true}
  for (const k of ['start','end','from','to']) {
    need(typeof x[k]==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x[k]),'请填写完整时间')
    result[k]=x[k]
  }
  return result
}
function newPair(a,b,demo,time) {
  const p={id:id(),people:[a.id,b.id],names:{[a.id]:a.name,[b.id]:b.name},
    permissions:{},version:1,windows:{[a.id]:a.window,[b.id]:b.window},paused:false,resume:[],mail:[],list:[]}
  a.bond=b.bond=p.id
  a.invite=b.invite=null
  if(demo) {
    p.permissions[a.id]=[...scopes]
    p.permissions[b.id]=[...scopes]
    p.time=Date.parse('2026-12-12T18:25:00+08:00')
    p.expires=time+24*hour
  }
  return p
}
function publicMail(p,u) {
  return p.mail.filter(m=>m.from===u.id || (m.to===u.id&&m.status==='sent')).map(m=>{
    const {id,parent,topic,lines,tone,quotes,ai,status,delivered}=m
    const mine=m.from===u.id
    const out={id,parent,mine,topic,lines,tone,quotes,ai,status,delivered}
    if(mine) Object.assign(out,{sentAt:m.sentAt,after:m.after,expires:m.expires})
    return out
  })
}
function project(u,p,time,assistant) {
  const rooms=u.rooms.map(protectedRoom)
  // Never persist refreshed flags over old drafts. A previously approved
  // private copy remains readable, but cannot be resumed or sent.
  const hidden=new Set(rooms.flatMap(room=>partsOf(room).filter(part=>part.hide).map(part=>part.id)))
  const drafts=u.drafts.map(d=>d.parts.some(id=>hidden.has(id))?{...d,locked:true,revision:undefined}:d)
  const state={name:u.name,demo:u.demo,window:u.window,rooms,memories:u.memories,
    voiceAssist:u.voiceAssist!==false,cloudAssist:assistant?u.cloudAssist===true:undefined,
    invite:u.invite?.expires>time?u.invite:null,flags:u.flags,drafts,pair:null,mail:[],list:[]}
  if(p) {
    const peer=p.people.find(k=>k!==u.id)
    state.pair={id:p.id,peer:p.names[peer],side:p.people.indexOf(u.id),active:active(p),paused:p.paused,
      resumed:p.resume.includes(u.id),time:p.time,version:p.version,allowed:allowed(p),
      mine:p.permissions[u.id],theirs:p.permissions[peer]}
    state.mail=publicMail(p,u)
    state.list=p.list.map(({id,value,proposal})=>({id,value,proposal:proposal?
      {key:proposal.key,value:proposal.value,mine:proposal.by===u.id}:null}))
  }
  return state
}
function partsOf(room) {return room.turns.flatMap(t=>t.parts)}
function removeSources(u,p,room,part) {
  const sources=r=>r.room===room && (!part||r.parts.includes(part))
  u.drafts=u.drafts.filter(d=>!sources(d))
  if(p) p.mail=p.mail.filter(m=>m.from!==u.id || m.status==='sent'||!u.receipts.some(r=>sources(r)&&r.id===m.id))
  u.receipts=u.receipts.filter(r=>!sources(r))
}
function canWrite(u,p) {
  need(active(p),'需要先完成双方约定，并保持投递开启',403)
  const reason=u.rooms.at(-1).blocked
  if(reason) throw new Problem('这次内容只留在私聊中',422,reason)
}
// Accept references, never supplied text. Older clients can still select an
// intact sentence by id. A partial exclusion disables that legacy route too.
function resolveRefs(room,refs,quote=false) {
  need(Array.isArray(refs)&&refs.length<=(quote?8:12),'超出本次可选数量')
  const available=candidates(room,quote)
  const rows=refs.map(ref=>{
    if(typeof ref==='string') {
      const part=find(partsOf(room),ref)
      const row=available.find(r=>r.parts.some(p=>p.id===ref && p.end-p.start===part.text.length))
      need(row,'这句仅限私聊',403)
      const {start,end}=row.parts.find(p=>p.id===part.id)
      ref={id:row.id,start,end}
    }
    need(ref&&typeof ref.id==='string'&&Object.keys(ref).every(k=>['id','start','end'].includes(k)),'片段格式有误')
    const row=available.find(r=>contains(r,ref))
    need(row,'片段不可用，请从当前对话重新选择',403)
    need(wholeChars(row.text,ref.start-row.start,ref.end-row.start)&&Number.isSafeInteger(ref.start)&&Number.isSafeInteger(ref.end),'请完整选取文字')
    const text=clipText(row,ref)
    need(text.trim(),'请先选取文字')
    const parts=row.parts.filter(p=>p.start<ref.end&&ref.start<p.end).map(p=>p.id)
    return {ref:refOf(ref),index:available.indexOf(row),parts,role:row.role,text}
  }).sort((a,b)=>a.index-b.index||a.ref.start-b.ref.start)
  need(rows.every((r,i)=>!i||!overlaps(rows[i-1].ref,r.ref)),'请选择不重叠的片段')
  return rows
}
function setSources(d,source,material,quotes) {
  const room=protectedRoom(source)
  const chosen=resolveRefs(room,material)
  const originals=resolveRefs(room,quotes,true)
  d.materialRefs=chosen.map(x=>x.ref)
  d.quoteRefs=originals.map(x=>x.ref)
  d.material=[...new Set(chosen.flatMap(x=>x.parts))]
  d.quoteIds=[...new Set(originals.flatMap(x=>x.parts))]
  d.parts=[...new Set([...d.material,...d.quoteIds])]
  d.quotes=originals.map(({role,text})=>({role,text}))
  return chosen.map(x=>x.text)
}
function checkedSources(u,d) {
  if(!d.room)return
  const source=find(u.rooms,d.room)
  need(!d.locked&&!source.blocked&&source===u.rooms.at(-1),'请从当前对话重新选择',409)
  const room=protectedRoom(source)
  need(!partsOf(room).some(p=>p.hide&&d.parts.includes(p.id)),'来源已受保护，不能发送',409)
  if(!d.materialRefs){
    // Pre-03 private drafts can cite whole parts, never a newly hidden range.
    for(const pid of d.parts)resolveRefs(room,[pid],true)
    return
  }
  resolveRefs(room,d.materialRefs)
  const quotes=resolveRefs(room,d.quoteRefs,true)
  need(quotes.length===d.quotes.length&&quotes.every(({role,text},i)=>d.quotes[i].text===text&&d.quotes[i].role===role),'所附原文已变化',409)
}
function affectedBy(r,room,range,ids) {
  if(r.room!==room.id)return false
  if(!range||!r.materialRefs)return r.parts.some(pid=>ids.has(pid))
  return [...r.materialRefs,...r.quoteRefs].some(x=>overlaps(x,range))
}
function revoke(u,p,room,range,ids,consent,auto=false) {
  const hit=r=>affectedBy(r,room,range,ids)
  const drafts=u.drafts.filter(hit)
  const pending=u.receipts.filter(r=>hit(r)&&p?.mail.some(m=>m.id===r.id&&m.status==='queued'))
  if(!drafts.length&&!pending.length)return
  if(auto) {
    // A later "don't share" or safety signal takes effect immediately.
    // Retain the private copy without allowing confirmation.
    for(const d of drafts){d.locked=true;delete d.revision}
  } else {
    const key=digest(JSON.stringify([room.id,range,[...ids],drafts.map(d=>[d.id,d.stamp,d.revision]),pending.map(r=>r.id)]))
    if(consent!==key) {
      const msg=[drafts.length&&drafts.length+' 份相关草稿及附件将被删除',pending.length&&pending.length+' 封待投递信将被取消'].filter(Boolean).join('，')
      const error=new Problem(msg+'。私聊原文会保留。',409,'sourceConflict')
      error.consent=key
      throw error
    }
    u.drafts=u.drafts.filter(d=>!hit(d))
  }
  if(pending.length) {
    p.mail=p.mail.filter(m=>!pending.some(r=>r.id===m.id))
    u.receipts=u.receipts.filter(r=>!pending.includes(r))
  }
}
function editExclusion(u,p,room,b) {
  need(b.room===room.id,'请从当前对话选择',409)
  const turn=find(room.turns,b.id)
  const rows=runs(find(protectedRoom(room).turns,b.id))
  if(b.restore!==undefined) {
    const entry=turn.omit?.find(r=>r.key===b.restore)
    need(entry&&!room.blocked&&rows.some(row=>row.lock===b.restore),'不能解除规则保护',403)
    turn.omit=turn.omit.filter(r=>r!==entry)
    return
  }
  const row=rows.find(r=>contains(r,b)&&!r.lock)
  need(!room.blocked&&row,'只能选择这条消息中未排除的部分',403)
  need(Number.isSafeInteger(b.start)&&Number.isSafeInteger(b.end)&&wholeChars(row.text,b.start-row.start,b.end-row.start)&&clipText(row,b).trim(),'请完整选取文字')
  const range=refOf(b)
  const ids=new Set(row.parts.filter(r=>r.start<b.end&&b.start<r.end).map(r=>r.id))
  revoke(u,p,room,range,ids,b.consent)
  turn.omit??=[]
  turn.omit.push({start:b.start,end:b.end,key:id()})
}
function finalLines(lines) {
  need(Array.isArray(lines)&&lines.length<=3&&lines.every(x=>typeof x==='string'&&!/[\n\r]/.test(x)),'最多手动分三行')
  lines.forEach(x=>str(x,4096,true))
  need(lines.join('').trim(),'请写下想说的话')
  const error=lineError(lines)
  need(!error,error)
  return lines
}
// Only the editor that still owns this version may replace a draft. Legacy
// drafts have no stamp until their first checkpoint. Preview never auto-sends.
function checkEdit(d,b) {
  need((d.stamp??'')===(b.stamp??''),'草稿已在其他页面更新，本页没有覆盖它',409)
}
function assertRights(u,p,d) {
  canWrite(u,p)
  need(p.id===d.bond && d.version===p.version && permitted(p,d),'约定或对象已改变，请重新整理',409)
  checkedSources(u,d)
}
export function service({path,time=Date.now,writer=compose,assistant,slots}) {
  const cursors=new Map()
  if(slots!==undefined&&(!Array.isArray(slots)||slots.length!==2||new Set(slots).size!==2||
    !slots.every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x))))throw Error('需要两个独立的激活凭证摘要')
  const db=openStore(path,uid=>cursors.delete(uid))
  if(slots)db.run('CREATE TABLE IF NOT EXISTS claimed(slot INTEGER PRIMARY KEY CHECK(slot IN(0,1)))')
  const voice=voiceTurns()
  const jobs=new Map()
  const sign=(u,now)=>{
    const token=id()+id()
    db.run('INSERT INTO session VALUES (?,?,?)',digest(token),u.id,now+(u.demo?24:168)*hour)
    return token
  }
  function create(name,login,password,demo,now) {
    const uid=id(), salt=id()
    const u={id:uid,name,demo,rooms:[newRoom()],memories:[],window:anytime(),flags:{},drafts:[],receipts:[]}
    if(assistant){u.cloudAssist=true;u.cloudRevision=id()}
    db.run('INSERT INTO account VALUES (?,?,?,?,?,NULL)',uid,login,salt,demo?null:scryptSync(password,salt,32),demo?now+24*hour:null)
    db.save(u)
    return u
  }
  function session(token,wall){
    const auth=db.session(digest(token),wall)
    need(auth,'会话已结束，请重新登录',401)
    return auth.uid
  }
  function checkRoom(token,room){
    const uid=session(token,time())
    const user=db.user(uid)
    need(room&&user.rooms.at(-1).id===room,'请重新打开当前对话',409)
    return {enabled:user.voiceAssist!==false,revision:user.voiceRevision}
  }
  // Only a random revision, an expiry and SQLite's change counter survive.
  // Both clients of the same account share it until that account changes.
  function rememberCursor(uid,state,external){
    const marker={id:id(),external,until:state.invite?.expires??Infinity}
    if(cursors.size>=256&&!cursors.has(uid))cursors.delete(cursors.keys().next().value)
    cursors.set(uid,marker)
    return marker.id
  }
  // Validate and prepare synchronously. Wait with NO SQLite transaction held,
  // then read the latest vault and re-run authorization before committing.
  function request(op,b={},token='',signal) {
    if(op==='state'&&typeof b?.cursor==='string') {
      const wall=time(),uid=session(token,wall)
      const version=db.dataVersion()
      const last=cursors.get(uid)
      const current=last&&last.external===version&&last.until>wall
      if(current&&last.id===b.cursor)return {unchanged:true}
      const result=transact(op,b,token)
      return {...result,cursor:current?last.id:rememberCursor(uid,result.state,version)}
    }
    const out=transact(op,b,token)
    return out.plan?complete(out.plan,op,b,token,signal):out
  }
  async function complete(plan,op,b,token,signal) {
    const {uid,kind,messages,stamp}=plan
    need(!jobs.has(uid),'上一条还在处理，请稍等',409)
    const abort=new AbortController()
    jobs.set(uid,abort)
    try {
      const combined=signal?AbortSignal.any([signal,abort.signal]):abort.signal
      let text
      try {text=await assistant.generate(kind,messages,combined)}catch {}
      need(!combined.aborted,'请求已取消，没有写入结果',409)
      return transact(op,b,token,{stamp,text:usable(kind,text,messages)?text:null})
    } finally {jobs.delete(uid)}
  }
  function transact(op,b,token,completion) {
    need(b && typeof b==='object'&&!Array.isArray(b))
    const wall=time()
    return db.transaction(()=>{
      if(slots)need(!['register','demo'].includes(op),'此服务仅限两位已授权用户',403)
      if(op==='activate'){
        need(slots&&typeof b.activation==='string','无法激活',403)
        const slot=slots.indexOf(digest(b.activation.trim()))
        need(slot>=0&&!db.get('SELECT slot FROM claimed WHERE slot=?',slot)&&
          db.get('SELECT COUNT(*) AS n FROM account').n<2,'激活码无效或已经使用',403)
        need(str(b.password,128).length>=12,'密码至少 12 位')
        db.run('INSERT INTO claimed VALUES (?)',slot)
        op='register'
      }
      if(op==='demo') {
        const a=create('纸杯甲',null,null,true,wall)
        const z=create('纸杯乙',null,null,true,wall)
        Object.assign(z.window,{start:'19:00',end:'22:00'})
        const p=newPair(a,z,true,wall)
        talk(a,'方案又改了三遍，今天工作有点累。我都想辞职了。辞职这句别记，也别告诉他。我不想听建议，就是想等他忙完打个电话。',p.time-300000)
        db.save(a); db.save(z); db.savePair(p,wall)
        return {tokens:[sign(a,wall),sign(z,wall)]}
      }
      if(op==='register'||op==='login') {
        const login=db.index(str(b.login,32).toLowerCase())
        const pass=str(b.password,128)
        need(pass.length>=8,'密码至少 8 位')
        const row=db.get('SELECT uid,hash,salt FROM account WHERE login=?',login)
        if(op==='register') {
          need(!row,'账号已使用，换一个或直接登录',409)
          const name=str(b.name,12)
          need(!/[\r\n]/.test(name))
          const u=create(name,login,pass,false,wall)
          return {tokens:[sign(u,wall)]}
        }
        const hash=scryptSync(pass,row?.salt??id(),32)
        need(row && timingSafeEqual(row.hash,hash),'账号或密码有误',401)
        return {tokens:[sign({id:row.uid},wall)]}
      }
      const uid=session(token,wall),u=db.user(uid)
      let p=u.bond?db.pair(u.bond):null
      if(p) need(p.people.includes(uid),'关系无效',403)
      const peer=p?.people.find(k=>k!==uid)
      const now=p?.time??wall
      const room=u.rooms.at(-1)
      const result={}
      const online=assistant&&u.cloudAssist&&b.cloud===true
      const previous=room.turns.at(-1)?.id
      const ask=(kind,messages,version)=>{
        if(!online||!messages) {
          need(!completion,'设置已变化，请重新操作',409)
          return {}
        }
        const stamp=digest(JSON.stringify([uid,u.cloudRevision,room.id,previous,p?.id,p?.version,kind,messages,version]))
        if(!completion)return {plan:{uid,kind,messages,stamp}}
        need(completion.stamp===stamp,'对话或授权已更新，请重新操作',409)
        if(!completion.text)result.cloudFallback=true
        return {text:completion.text}
      }
      const reply=(m,stamp)=>{
        need(m.status==='sent'&&m.to===uid,'无法回复这张卡',403)
        // Both accounts must still allow cloud processing. Old letters and
        // letters sent before an opt-out cannot be uploaded later.
        const author=online&&m.cloudRevision&&db.user(m.from)
        const allowed=author?.cloudAssist&&author.cloudRevision===m.cloudRevision
        return ask('reply',allowed?material(m.lines):undefined,stamp)
      }
      const checkPair=()=>need(p && p.id===b.bond,'配对已变更，请重新打开',409)
      const incoming=()=>{
        const m=find(p.mail,b.id)
        need(m.status==='sent'&&m.to===uid,'没有访问权限',403)
        return m
      }
      const removeInvite=key=>db.run('DELETE FROM invite WHERE uid=?',key)
      switch(op) {
        case 'state': return {state:project(u,p,wall,assistant)}
        case 'logout':
          voice.drop(token)
          db.run('DELETE FROM session WHERE token=?',digest(token))
          return {}
        case 'dropVoice':
          need(typeof b.ticket==='string')
          voice.drop(token,b.ticket)
          return {}
        case 'cloudAssist':
          need(assistant&&typeof b.enabled==='boolean')
          if(u.cloudAssist!==b.enabled) {
            jobs.get(uid)?.abort()
            u.cloudAssist=b.enabled
            u.cloudRevision=id()
          }
          break
        case 'voiceAssist':
          need(typeof b.enabled==='boolean')
          voice.drop(token)
          u.voiceAssist=b.enabled
          u.voiceRevision=id()
          break
        case 'invite': {
          need(!p&&!u.demo,'请先解除已有配对')
          removeInvite(uid)
          u.invite={code:id().slice(0,10).toUpperCase(),expires:now+24*hour}
          db.run('INSERT INTO invite VALUES (?,?,?)',db.index(u.invite.code),uid,u.invite.expires)
          break
        }
        case 'revoke':
          removeInvite(uid); u.invite=null
          break
        case 'join': {
          need(!p&&!u.demo,'已配对或处于试玩中')
          const row=db.get('SELECT uid FROM invite WHERE code=? AND expires>?',db.index(str(b.code,16).toUpperCase()),wall)
          need(row && row.uid!==uid,'邀请码无效、已使用或已过期')
          const a=db.user(row.uid)
          need(!a.bond&&!a.demo)
          p=newPair(a,u,false,wall)
          removeInvite(uid); removeInvite(a.id); db.save(a)
          break
        }
        case 'agree': {
          checkPair()
          need(b.version===p.version,'对方刚刚修改了约定，请重新核对',409)
          const next=unique(b.permissions)
          need(next.every(x=>scopes.includes(x)))
          const prev=p.permissions[uid]||[]
          // Tightening also clears the other side's old grant. Reopening requires two votes.
          if(p.permissions[peer]) p.permissions[peer]=p.permissions[peer].filter(x=>!prev.includes(x)||next.includes(x))
          p.permissions[uid]=next
          p.version++
          break
        }
        case 'hours':
          u.window=schedule(b)
          if(p) p.windows[uid]=u.window
          break
        case 'pause':
          checkPair()
          p.paused=true; p.resume=[]; p.version++
          break
        case 'resume':
          checkPair(); need(p.paused)
          if(!p.resume.includes(uid)) p.resume.push(uid)
          if(p.resume.length===2) {p.paused=false;p.resume=[];p.version++}
          break
        case 'unlink':
        case 'erase': {
          if(op==='erase'&&!u.demo){
            const row=db.get('SELECT salt,hash FROM account WHERE uid=?',uid)
            need(timingSafeEqual(row.hash,scryptSync(str(b.password,128),row.salt,32)),'密码有误',403)
          }
          if(p) {
            checkPair()
            db.run('DELETE FROM pair WHERE bond=?',p.id)
            for(const who of [u,db.user(peer)]) {
              who.bond=null; who.drafts=[]; who.receipts=[]; who.flags={}
              removeInvite(who.id); who.invite=null; db.save(who)
            }
            p=null
          } else need(op==='erase')
          if(op==='erase') {
            db.run('DELETE FROM account WHERE uid=?',uid)
            return {}
          }
          break
        }
        case 'advance':
          checkPair(); need(u.demo && p.time && [10,35,60,1440,2880].includes(b.minutes))
          p.time+=b.minutes*60000
          break
        case 'chat': {
          need(b.room===room.id,'请重新打开当前对话',409)
          str(b.text,1500)
          const raw=b.text.replace(/\r\n?/g,'\n')
          const existing=voice.repeat(token,b.ticket,room,raw)
          if(existing)return {turn:existing,state:project(u,p,wall,assistant)}
          const turn=talk(u,raw,now)
          const generated=ask('chat',online?conversation(room,u.cloudRevision):undefined)
          if(generated.plan)return generated
          if(generated.text) {
            turn.cloud=u.cloudRevision
            // A conversational response may refer to an earlier private turn.
            // It is not an independently transferable quotation.
            Object.assign(turn.parts.at(-1),{text:generated.text,ack:false,hide:true})
          } else if(result.cloudFallback)turn.fallback=true
          const display=voice.take(token,b.ticket,room,raw,u,wall,turn.id)
          if(display)result.listenOnce=display
          const hidden=partsOf(room).filter(x=>room.blocked||x.hide)
          if(hidden.length)revoke(u,p,room,null,new Set(hidden.map(x=>x.id)),null,true)
          result.turn=turn.id
          break
        }
        case 'decline': room.declined=true; break
        case 'newRoom':
          if(room.turns.length) u.rooms.push(newRoom())
          u.drafts=u.drafts.filter(d=>d.parent)
          break
        case 'privateNote':
          need(room.blocked==='calm'); room.note=str(b.text,800,true)
          break
        case 'deleteRoom': {
          find(u.rooms,b.id)
          removeSources(u,p,b.id)
          u.memories=u.memories.filter(x=>x.room!==b.id)
          u.rooms=u.rooms.filter(r=>r.id!==b.id)
          if(b.id===room.id) u.rooms.push(newRoom())
          break
        }
        case 'excludeRange':
          editExclusion(u,p,room,b)
          break
        case 'remember':
        case 'exclude': {
          const source=find(u.rooms,b.room)
          const part=find(partsOf(source),b.id)
          if(op==='exclude') {
            if(b.hide) {
              revoke(u,p,source,null,new Set([part.id]),b.consent)
              part.hide=true
            } else {
              part.forget=true
              u.memories=u.memories.filter(m=>m.part!==part.id)
            }
          } else {
            need(!source.blocked && !part.forget && part.role==='me'&&!u.memories.some(m=>m.part===part.id),'这句已记住或已排除')
            remember(u,str(b.text),part.text,{room:b.room,part:part.id},part.kind)
          }
          break
        }
        case 'preference': {
          const text=str(b.text)
          remember(u,text,text,{manual:true},'安慰方法')
          break
        }
        case 'saveMail': {
          checkPair()
          const m=incoming()
          remember(u,str(b.text),m.lines.join('\n'),{fromMail:true},'来信')
          break
        }
        case 'editMemory': {
          const m=find(u.memories,b.id)
          m.text=str(b.text); m.sensitive=sensitivity.test(m.text+m.quote); m.edited=true
          break
        }
        case 'rateMemory':
          need(typeof b.accurate==='boolean')
          find(u.memories,b.id).accurate=b.accurate
          break
        case 'forget': {
          const m=find(u.memories,b.id)
          if(m.part) find(partsOf(find(u.rooms,m.room)),m.part).forget=true
          u.memories=u.memories.filter(x=>x.id!==m.id)
          break
        }
        case 'draft': {
          checkPair(); canWrite(u,p)
          need([0,10,60,180].includes(b.delay??0))
          const d={id:id(),from:uid,to:peer,bond:p.id,version:p.version,lines:[],tone:'',parts:[],quotes:[],parent:null,ai:!b.manual}
          if(b.parent) {
            need(b.parts===undefined&&b.quotes===undefined,'回信不能附带来源',403)
            const m=find(p.mail,b.parent)
            need(m.status==='sent'&&m.to===uid,'无法回复这张卡',403)
            d.topic=m.topic; d.parent=m.id
            assertRights(u,p,d)
            if(d.ai) {
              const generated=reply(m)
              if(generated.plan)return generated
              d.lines=[generated.text||replyTo(m.lines)]
              d.cloud=!!generated.text
            }
          } else {
            need(b.room===room.id,'请从当前对话选择')
            d.topic=str(b.topic,8)
            need(topics.includes(d.topic),'请选择允许的话题')
            d.room=room.id
            const input=setSources(d,room,b.parts??[],b.quotes??[])
            need(!b.manual||!input.length,'手写不使用整理材料')
            assertRights(u,p,d)
            if(d.ai) {
              need(input.length,'先勾选本次想整理的句子，也可以直接手写')
              need(input.join('\n').length<=4096,'本次选择太长，请分几次整理')
              const cleared=online&&!partsOf(room).some(x=>d.material.includes(x.id)&&x.forget)
              const generated=ask('draft',cleared?material(input):undefined)
              if(generated.plan)return generated
              let output
              try {output=generated.text?{lines:generated.text.split('\n'),tone:''}:writer(input)}
              catch {throw new Problem('整理暂时不可用，可以重试或手写',503,'retry')}
              d.lines=output.lines;d.tone=output.tone
              d.cloud=!!generated.text
            }
          }
          d.delay=b.delay??0
          u.drafts.unshift(d)
          result.draft=d.id
          break
        }
        case 'attachments': {
          checkPair()
          const d=find(u.drafts,b.id)
          checkEdit(d,b)
          assertRights(u,p,d)
          need(!d.parent&&!d.revision&&d.room===room.id,'请返回近况草稿后选择原文',409)
          need(d.materialRefs||d.material||!d.parts.length,'旧草稿缺少来源记录，请重新选句',409)
          setSources(d,room,d.materialRefs??d.material??[],b.quotes)
          assertRights(u,p,d)
          d.stamp=id()
          delete d.writer
          break
        }
        case 'suggest': {
          checkPair()
          const d=find(u.drafts,b.id)
          assertRights(u,p,d)
          need(d.parent&&!d.revision,'请从回信编辑页打开')
          const received=find(p.mail,d.parent)
          const generated=reply(received,d.stamp)
          if(generated.plan)return generated
          d.suggestion=generated.text||replyTo(received.lines)
          result.suggestionCloud=!!generated.text
          result.suggestion=d.suggestion
          break
        }
        case 'checkpoint': {
          checkPair()
          const d=find(u.drafts,b.id)
          assertRights(u,p,d)
          need(!d.revision,'已进入预览，请返回修改',409)
          const editor=str(b.editor,64)
          need(Number.isSafeInteger(b.seq)&&b.seq>0)
          if(d.writer?.editor===editor) {
            // Bursts and pagehide keepalive requests may arrive out of order.
            if(b.seq<=d.writer.seq)return {stamp:d.stamp}
          } else checkEdit(d,b)
          if(!d.parent) {
            need(topics.includes(b.topic),'请选择有效话题')
            d.topic=b.topic
          }
          assertRights(u,p,d)
          str(b.text,4096,true)
          need([0,10,60,180].includes(b.delay))
          d.delay=b.delay
          // Preserve unfinished lines exactly. Only preview can validate and
          // approve the final three lines and create a confirmation ID.
          d.lines=b.text.split('\n')
          d.tone=d.parent?'':str(b.tone??'',15,true)
          if(d.parent && d.suggestion && (b.useSuggestion===true||b.text.includes(d.suggestion)))d.ai=true
          d.writer={editor,seq:b.seq}
          d.stamp=id()
          db.save(u)
          return {stamp:d.stamp}
        }
        case 'abandon':
          checkEdit(find(u.drafts,b.id),b)
          u.drafts=u.drafts.filter(d=>d.id!==b.id)
          break
        case 'reopen':
          checkPair()
          {
            const d=find(u.drafts,b.id)
            checkedSources(u,d)
            need(!d.revision||d.revision===b.revision,'预览已更新，请重新打开',409)
            delete d.revision
          }
          break
        case 'saveDraft': {
          checkPair()
          const d=find(u.drafts,b.id)
          checkEdit(d,b)
          if(!d.parent && b.topic!==undefined) {
            need(topics.includes(b.topic),'请选择有效话题')
            d.topic=b.topic
          }
          assertRights(u,p,d)
          need(!d.revision && Array.isArray(b.lines)&&b.lines.length<=3,'请重新打开草稿',409)
          d.lines=finalLines(b.lines)
          if(d.parent && d.suggestion && (b.useSuggestion===true || d.lines.join('').includes(d.suggestion)))d.ai=true
          d.tone=d.parent?'':str(b.tone??'',15,true)
          need([0,10,60,180].includes(b.delay??0))
          d.delay=b.delay??0
          break
        }
        case 'preview': {
          checkPair()
          const d=find(u.drafts,b.id)
          checkEdit(d,b)
          if(!d.parent && b.topic!==undefined) {
            need(topics.includes(b.topic),'请选择有效话题')
            d.topic=b.topic
          }
          assertRights(u,p,d)
          need(!d.revision,'已有更新，请关闭后再编辑',409)
          need(Array.isArray(b.lines)&&b.lines.length<=3,'近况最多三行')
          need(!('quotes' in b||'parts' in b),'请单独核对附件')
          d.lines=finalLines(b.lines)
          if(d.parent && d.suggestion && (b.useSuggestion===true || d.lines.join('').includes(d.suggestion)))d.ai=true
          d.tone=d.parent?'':str(b.tone??'',15,true)
          safe(d.lines.join('')+d.tone+d.quotes.map(x=>x.text).join(''))
          need([0,10,60,180].includes(b.delay??0))
          if(d.writer||b.stamp!==undefined) {delete d.writer;d.stamp=id()}
          d.delay=b.delay??0;d.revision=id()
          result.draft=d.id
          break
        }
        case 'confirm': {
          checkPair()
          need(Object.keys(b).every(k=>['bond','id','revision'].includes(k)),'内容有变化，请重新预览')
          const sent=u.receipts.find(r=>r.id===b.id)
          if(sent) {need(sent.revision===b.revision,'预览已更新',409);break}
          const d=find(u.drafts,b.id)
          need(d.revision && d.revision===b.revision,'请重新预览再确认',409)
          assertRights(u,p,d)
          const {id:mid,parent,from,to,topic,lines,tone,quotes,ai,version,bond}=d
          safe(lines.join('')+tone+quotes.map(x=>x.text).join(''))
          p.mail.push({id:mid,parent,from,to,topic,lines,tone,quotes,ai,bond,approval:version,
            cloudRevision:assistant&&u.cloudAssist?u.cloudRevision:undefined,
            sentAt:now,after:now+d.delay*60000,expires:now+lifetime,status:'queued'})
          u.receipts.push({id:mid,revision:d.revision,room:d.room,parts:d.parts,materialRefs:d.materialRefs,quoteRefs:d.quoteRefs,version,at:now})
          u.drafts=u.drafts.filter(x=>x.id!==mid)
          break
        }
        case 'cancel': {
          checkPair()
          const m=find(p.mail,b.id)
          need(m.from===uid&&m.status==='queued','只能取消自己的待投递内容',409)
          m.status='cancelled'
          break
        }
        case 'flags': {
          checkPair()
          const m=find(p.mail,b.id)
          need(m.status==='sent')
          const f=u.flags[m.id]??={}
          if('later' in b || 'mute' in b || 'seen' in b) {
            incoming()
            if('later' in b) f.later=b.later===true
            if('mute' in b) f.mute=b.mute===true
            if('seen' in b) f.seen=true
          }
          if('direct' in b) {
            need(!m.parent&&now>=m.delivered+lifetime&&['yes','no','skip'].includes(b.direct),'送达满 48 小时后可反馈')
            f.direct=b.direct
            if(b.score) { need([1,2,3,4,5].includes(b.score)); f.score=b.score }
          }
          break
        }
        case 'propose': {
          checkPair();canWrite(u,p)
          const value=str(b.value,120); safe(value)
          let entry
          if(b.id) entry=find(p.list,b.id)
          else {entry={id:id(),value:null};p.list.push(entry)}
          need(!entry.proposal,'请先处理待确认的提议')
          if(b.date) need(typeof b.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(b.date)&&Number.isFinite(Date.parse(b.date)))
          entry.proposal={key:id(),by:uid,value:{text:value,date:b.date||''}}
          break
        }
        case 'decide': {
          checkPair()
          const item=find(p.list,b.id)
          need(active(p)&&item.proposal?.key && b.key===item.proposal.key,'提议已更新，请重新确认')
          if(b.accept===true) {
            need(item.proposal.by!==uid,'请等对方确认',403)
            item.value=item.proposal.value
            for(const who of [u,db.user(peer)]) {delete who.flags[item.id];db.save(who)}
          }
          item.proposal=null
          if(!item.value)p.list=p.list.filter(x=>x.id!==item.id)
          break
        }
        case 'remind': {
          checkPair()
          const item=find(p.list,b.id)
          need(item.value&&[0,10,60,1440].includes(b.minutes))
          if(b.minutes) u.flags[b.id]={alarm:now+b.minutes*60000}
          else delete u.flags[b.id]
          break
        }
        default: throw new Problem('找不到此操作',404)
      }
      db.save(u)
      if(p) db.savePair(p,wall)
      const state=project(u,p,wall,assistant)
      return {...result,state,cursor:rememberCursor(uid,state,db.dataVersion())}
    })
  }
  return {request,checkRoom,issueVoice:voice.issue,deliver:db.deliver,clean:db.clean,check:db.check,
    close(){for(const job of jobs.values())job.abort();voice.close();db.close()}}
}
