import {id} from './storage.mjs'
const crisis=/自杀|自残|轻生|伤害自己|不想活|死了算|结束生命|结束自己的生命|活不下去|跳楼|想死|割腕|寻死|想不开了|被打了|现在有危险|killmyself|suicid/i
const conflict=/吵架|吵翻|气死|吵个不停|吵起来|恨死|滚开|大吵|激烈争执|正在争吵|气炸|打死|去死|砸东西|混蛋|马上分手|打起来|再也不想见/
export const sensitivity=/辞职|疾病|医院|病了|看病|就医|健康|诊断|抑郁|焦虑症|失眠|父母|家人|家里|爸爸|妈妈|家庭|财务|欠款|借钱|存款|房贷|收入|工资|薪水|性(?!格)|怀孕|债|身份证|密码|验证码|隐私|秘密|\d{8}/
const noLearn=/不要记|别记|不记|不用记|别存|不要保存|别保存|忘掉|忘了这|不许记|无需记|不留记录|(?:别|不要|不用|不许|不准|不能|不可以)(?:再|把.{1,16}?)?(?:记住|记下|记到|存入记忆|加入记忆)/
// Keep every existing restriction. Match additional prohibitions by their
// verb and recipient, so "不想打电话" isn't treated as "不想让他知道".
const originalBan=/(?:先|暂时)?不跟(?:他|她|对方)说|别(?:再|跟|对)?(?:告诉|说|发|分享|传|给|转)|不要(?:告诉|分享|发|转|跟|给|说|传)|不(?:能|许|要|想|用)?(?:外传|分享|转发|告诉|发给|让.*知道)|保密|仅自己|只在这里|只跟你说|不公开/
const ban=/(?:别|勿|禁止|严禁|不(?:可以|允许|同意|希望|愿意|应该|方便|可|准|能|许|要|得|想|用|该)?)/
const qualifier=/(?:你|被|再|去|帮我|替我|拿去|直接|随便|私下|擅自){0,3}(?:[把将].{1,32}?)?/
const transfer=/(?:转述|转告|转达|转给|转发|告诉|告知|外传|传出|传给|透露|泄露|泄漏|分享|发给|发出|寄给|公开|写进信|用于写信|说出去|说给|对外说|往外说|(?:跟|和|向|对|给).{1,10}?(?:说|提|讲|透露|看|发|知道)|让.{1,10}?(?:知道|听到|看到|看见|收到))/
const transferBan=new RegExp(ban.source+qualifier.source+transfer.source,'u')
const compact=text=>text.normalize('NFKC').replace(/[\s\p{P}\p{Cf}]/gu,'')
function noSend(text){
  const normalized=compact(text)
  return originalBan.test(text)||originalBan.test(normalized)||transferBan.test(normalized)||
    /(?:不可以|不能|不许|不准|不得|禁止)(?:说|讲|发|传|转)(?:出去|出去了|的|哦|啊)?$/.test(normalized)
}
export function risk(text){
  const normalized=compact(text)
  return crisis.test(normalized)?'help':conflict.test(normalized)?'calm':''
}
export const prohibited=s=>noSend(s)||Boolean(risk(s))
export function privateOnly(text) {
  const flat=compact(text)
  return prohibited(text)||sensitivity.test(flat)||noLearn.test(flat)||
    /记住这个|(?:别|不|勿|禁止|拒绝).{0,12}(?:上传|联网|上云|云端|传到|交给.{0,4}(?:AI|模型|豆包))|仅本地|只在本机|只在本地|只留本机|本地处理/i.test(flat)
}
function category(t) {
  return /安慰|陪我|建议|听我/.test(t)?'安慰方法':/喜欢|不爱|习惯|希望/.test(t)?'偏好':/相处|争论|沟通/.test(t)?'相处方式':/今天|昨天|周[末日一二三四五六]|刚刚/.test(t)?'事件':'事实'
}
export function newRoom(){return {id:id(),turns:[],blocked:'',declined:false,offered:false}}
const deny=(x,forget,hide)=>{
  if(forget) x.forget=true
  if(hide) x.hide=true
}
// A local clause binds to itself. A standalone prohibition can point back
// to earlier material, including across two chat turns in the same room.
function targets(text,candidates){
  if(/整段|全部|所有|都(?:不要|别|不许|不可以|不能|不准)/.test(text))return candidates
  const lead=text.split(/[，,；;]/)[0]
  if(lead!==text && lead.length>=2 && !noLearn.test(lead) && !noSend(lead)
    && !/上句|上一句|前一句|刚才|刚刚|上面|刚说|这句|那句|这件事|那件事|这段|那段|请|对了|等一下|不好意思|还有/.test(lead))return []
  const prev=candidates.slice(-1)
  const keyword=text.split(/这句|那句|这件事/)[0].trim()
  if(keyword && keyword.length<14)prev.push(...candidates.filter(x=>x.text.includes(keyword)))
  return prev
}

// Reuse exactly the same source boundaries on new and historical turns.
// If a hard break splits the prohibition itself, its scope is ambiguous.
function sharingLocks(parts,prior,mark){
  const directives=parts.map(p=>noSend(p.text.trim()))
  if(parts.length>1&&!directives.includes(true)){
    const raw=parts.map(p=>p.text).join('').trim()
    if(noSend(raw)){
      for(const p of targets(raw,prior))mark(p)
      for(const p of parts)mark(p)
    }
  }
  for(const [i,p] of parts.entries()){
    if(directives[i]){
      mark(p)
      for(const target of targets(p.text.trim(),prior))mark(target)
    }
    prior.push(p)
  }
}

// Old parts may predate the current rule. Project stronger locks without
// writing back private history, changing source ids or re-segmenting text.
export function protectedRoom(room){
  const prior=[],added=new Set()
  const mark=p=>{if(!p.hide)added.add(p)}
  for(const turn of room.turns)sharingLocks(turn.parts.filter(p=>p.role==='me'),prior,mark)
  if(!added.size)return room
  return {...room,turns:room.turns.map(turn=>({...turn,
    parts:turn.parts.map(p=>added.has(p)?{...p,hide:true}:p)}))}
}
function split(raw,prior) {
  const out=[]
  // Trim for classification only. Keep spaces, punctuation and blank lines.
  let prefix=''
  for(const part of raw.match(/[^。！？!?\n]*[。！？!?\n]+|[^。！？!?\n]+$/g)||[raw]) {
    const text=part.trim()
    if(!text) {prefix+=part;continue}
    const secret=sensitivity.test(text)
    const forget=noLearn.test(text)
    if(forget)for(const x of targets(text,[...prior,...out]))x.forget=true
    out.push({id:id(),text:prefix+part,role:'me',hide:secret,forget,secret,kind:category(text)})
    prefix=''
  }
  if(prefix&&out.length)out.at(-1).text+=prefix
  sharingLocks(out,[...prior],p=>{p.hide=true})
  return out
}
export function remember(u,text,quote,source={},kind=category(text)) {
  const m={id:id(),kind,text,quote,...source,sensitive:sensitivity.test(text+quote),confidence:'本人确认'}
  u.memories.unshift(m)
  return m
}
function listen(text) {
  if(noLearn.test(text)){
    const rest=text.replace(noLearn,'')
    const intent=/只想聊|只听|听我说|陪陪我|只是想说|不想听建议/.test(rest)?'我在这里听。':
      /建议|主意|办法/.test(rest)&&!/别|不/.test(rest)?'可以先试一句「我现在希望你……」。':'好。'
    return intent+'这段话不加入「我的记忆」。私聊原文仍会保留。'
  }
  if(/建议|主意|办法/.test(text) && !/别|不|不用|不想/.test(text))
    return '可以先试一句「我现在希望你……」，只说眼下最需要的那件事。哪怕只是一起安静一会儿也好。'
  if(/改了三遍|反复改/.test(text)) return '来来回回改了这么多次，确实很累。'+(/不想听建议|就想.*听/.test(text)?'我先听你说，不急着找办法。':'想让我听一会儿，还是一起想想办法？')
  if(/不要建议|不想听建议|只想聊|听我说|陪陪我/.test(text)) return '好，我在这里听。可以说得乱一点，也可以就这样待一会儿。'
  if(/想你|想他|想她|想念|异地|好想见/.test(text)) return '想一个人的时候，距离好像一下子变长了。刚才是哪个瞬间，特别想和对方一起度过？'
  if(/累|疲惫|加班|忙|工作|压力/.test(text)) return '听起来，这一天下来消耗了你好多力气。你想先歇一歇，还是愿意说说最累的那一刻？'
  const recent=text.split(/但是|可是|然而|不过|却|后来|但/).at(-1)
  if(/委屈|难过|低落|哭|孤单|孤独|失望|烦|伤心|难受|落空|不开心|不高兴/.test(recent)&&!/不再|没那么|不难过|不伤心/.test(recent)) return '有些滋味，一个人扛着挺不好受的。这里不用撑着。你想让我先听，还是想听一点建议？'
  if(/开心|快乐|太棒|高兴|好消息/.test(recent)&&!/不|没|原本|本来|以为|假装|曾经/.test(recent)) return '听得出来你挺开心的。要是把这一刻留下来，最想记住哪个细节？'
  if(/安慰|喜欢|记住/.test(text)) return '谢谢你告诉我怎样陪你更舒服。你可以挑一句让我记住，下次也能改。'
  return null
}
// A possible one-turn alternative for the private screen only. Deliberately
// do not put it into turn.parts, which feed history, memory and quotations.
export function voiceLine(raw,tag){
  const text=compact(raw)
  if(risk(text)||sensitivity.test(text)||noLearn.test(text)||noSend(text)||
    /建议|办法|主意|怎么办|怎么做|帮我|陪我|听我|只想|只听|先听|就听|安慰|记住|记得|分享|转达|告诉|没|别|不|但|可是|然而/.test(text))return
  const good=/好消息|开心|高兴|快乐|太棒|好耶|成功了|通过了|考上|拿到|录取|获奖|中奖|喜欢|太好了/.test(text)
  const hard=/难过|伤心|低落|失望|烦|生气|气愤|激动|委屈|累|难受|哭|失败|压力|害怕|孤单|孤独|加班|拒绝|分手|糟|丢了|去世|痛|受伤/.test(text)
  if(tag==='<|HAPPY|>'&&!hard&&good)return '真好！我也想听听，这个好消息是怎么来的？'
  if(!good&&hard){
    if(tag==='<|SAD|>')return '我在。你慢慢说，我先安静地听一会儿。'
    if(tag==='<|ANGRY|>')return '嗯，我先听你讲。想从哪一段说起都可以。'
  }
}
export function talk(u,raw,now) {
  const room=u.rooms.at(-1)
  const prior=room.turns.flatMap(t=>t.parts.filter(p=>p.role==='me'))
  const parts=split(raw,prior)
  const level=risk(raw)
  if(level==='help'||!room.blocked) room.blocked=level
  const intent=/只想聊|不要分享|先不发|不想分享/.test(raw)
  if(intent) room.declined=true
  const offer=!room.blocked && !room.declined && !room.offered && !noSend(raw)
    && /想(让|给|告诉|和.*说|分享)|帮我转达/.test(raw)
  if(offer) room.offered=true
  const line=room.blocked==='help'?'先照顾好自己的安全。这里已经停止分享和代拟。':
    room.blocked==='calm'?'我们先停一停，让情绪有地方落下来。给自己留一句草稿就好。':listen(raw)
  const turn={id:id(),parts,at:now,offer}
  // Distinguish a short listening acknowledgement from a substantive answer.
  const ai={id:id(),role:'assistant',text:line||'嗯，我在听。',hide:Boolean(room.blocked),ack:!line}
  if(room.blocked) parts.forEach(p=>deny(p,true,true))
  if(!room.blocked && /^记住这个[!！。]?$/.test(raw.trim()) && prior.length) {
    ai.ack=false
    const last=prior.at(-1)
    if(!last.forget&&!last.secret&&!u.memories.some(m=>m.part===last.id)) {
      remember(u,last.text.slice(0,180),last.text,{room:room.id,part:last.id})
      ai.text='已记住上一句，你随时可以查看、修改或忘掉它。'
    } else ai.text='上一句无法自动保存或已经记过，可以在「我的记忆」里查看。'
    parts.forEach(p=>deny(p,true,true))
  }
  parts.push(ai)
  room.turns.push(turn)
  const revoked=new Set(prior.filter(x=>x.forget).map(x=>x.id))
  u.memories=u.memories.filter(m=>!revoked.has(m.part))
  // Private citations stay separate from quotable assistant text, and resolve by ID.
  const candidates=u.memories.filter(m=>!m.sensitive)
  const score=m=>[...new Set(raw)].filter(c=>m.text.includes(c)).length+(m.kind==='安慰方法'?2:0)
  const ref=candidates.sort((a,b)=>score(b)-score(a)).slice(0,6)[0]
  if(!room.blocked && ref && score(ref)>0) turn.ref=ref.id
  return turn
}

// This is the entire share adapter. It never sees the user, room, or source ids.
export function compose(selected) {
  const combined=selected.join('')
  const phrases=[]
  let tone=''
  if(!/不|没|别|并非|无须/.test(combined)){
    if (/累|疲惫/.test(combined)) tone='有点累'
    if (/开心|高兴/.test(combined)) tone='开心'
    if (/想念|想你/.test(combined)) tone='想念'
  }
  for(const sentence of selected) {
    // Preserve the full selection unless it is a simple, unambiguous
    // statement. A mention of a phone call does not imply an invitation.
    if(/^我?(?:不想听建议|不用帮我想办法|不要建议)[。！]?$/.test(sentence))phrases.push('不用帮我想办法。')
    else if(/今天工作.*累/.test(sentence)&&
      !/[我他她你不没别勿等约时周晚早明昨后]|电话|通话|打给|打来|联系|回拨|致电|[一二三四五六七八九十零两\d]点/.test(sentence))phrases.push('今天工作有点累。')
    else phrases.push(sentence)
  }
  return {lines:phrases.join('\n').split('\n'),tone}
}
export function replyTo(lines) {
  const text=lines.join('')
  const recent=text.split(/但是|可是|然而|不过|却|后来|但/).at(-1)
  return /电话|通话|打给|打来|回拨|致电/.test(text)?'我看到了，谢谢你告诉我。':
    /高兴|好开心|很开心/.test(recent)&&!/不|没|以为|本来|原本/.test(recent)?'我也替你开心，等见面时再听你细细说。':
    /累|难过|伤心|失望|不开心|不高兴/.test(recent)?'辛苦啦，想抱抱你。你想说的时候，我在听。':'谢谢你愿意告诉我。我们找个都方便的时间聊聊，好吗？'
}
