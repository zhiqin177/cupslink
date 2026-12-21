import {privateOnly} from './listener.mjs'
import {lineError} from '../public/segments.js'

// Build text from server-resolved parts only. No account, memory or audio metadata.
const message=(role,content)=>({role,content})
export function conversation(room,revision) {
  if(room.blocked)return
  const turns=room.turns, last=turns.length-1, messages=[]
  let remaining=3600
  for(let i=last;i>=Math.max(0,last-3);i--) {
    const t=turns[i], mine=t.parts.filter(p=>p.role==='me')
    if(i!==last&&(!revision||t.cloud!==revision))break
    if(t.omit?.length||mine.some(x=>x.hide||x.secret||x.forget))break
    const text=mine.map(p=>p.text).join('')
    if(privateOnly(text)||text.length>remaining)break
    messages.unshift(message('user',text))
    remaining-=text.length
  }
  // Previous model replies can paraphrase a now excluded message. Never replay
  // them. Only consecutive, still eligible user turns form the context.
  return messages.length?messages:undefined
}

export function material(lines) {
  if(!lines.length||lines.some(privateOnly)||privateOnly(lines.join('')))return
  return [message('user',lines.join('\n'))]
}

// An unusable generation falls back to the existing rules. Preview and delivery
// still apply their own authorization and text checks.
export function usable(kind,text,messages) {
  if(typeof text!=='string'||!text.trim()||text.length>600||
    /[\x00-\x09\x0b-\x1f\u202a-\u202e\u2066-\u2069]|~~~|\x60\x60\x60|<[^>]+>|https?:\/\/|已(?:替你|帮你)?(?:发送|转达|投递|记住|保存|删除)/i.test(text))return false
  if(kind==='chat')return true
  if(lineError(text.split('\n'))||privateOnly(text))return false
  if(kind==='reply')return !text.includes('\n')&&text.length<=100
  // Be conservative with a change of intent or a rewritten appointment.
  const source=messages[0].content
  const facts=s=>s.match(/不|没|别|勿|无需|无须|拒绝|明天|今天|昨晚|今晚|明晚|后天|昨天|他|她|电话|通话|周[一二三四五六日天末]|[一二三四五六七八九十两]+点(?:半)?|\d+(?:[:：]\d+)?/g)||[]
  return JSON.stringify(facts(source))===JSON.stringify(facts(text))&&
    (!/不|没|别|勿|拒绝|电话|通话/.test(source)||source.replace(/[\s\p{P}]/gu,'')===text.replace(/[\s\p{P}]/gu,''))
}
