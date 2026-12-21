import {id,digest} from './storage.mjs'

// A ticket, including a neutral one, looks identical to the browser. Only
// a digest of the exact transcript and a possible display line are retained.
export function voiceTurns(){
  const tickets=new Map()
  const recent=new Map()
  function repeat(token,ticket,room,text){
    if(typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket))return
    const item=recent.get(digest(token+ticket))
    if(item?.room===room.id&&item.hash===digest(text)&&room.turns.some(t=>t.id===item.turn))return item.turn
  }
  function drop(token,ticket){
    const key=digest(token),item=tickets.get(key)
    if(!item||ticket!==undefined&&item.ticket!==ticket)return
    clearTimeout(item.timer)
    tickets.delete(key)
    return item
  }
  function issue(token,room,text,line,revision,now){
    drop(token)
    const ticket=id()+id()
    const key=digest(token)
    const timer=setTimeout(()=>{if(tickets.get(key)?.ticket===ticket)tickets.delete(key)},30000)
    timer.unref()
    tickets.set(key,{room,ticket,hash:digest(text),line,revision,until:now+30000,timer})
    return ticket
  }
  function take(token,ticket,room,text,user,now,turn){
    const entry=drop(token)
    if(!entry||!ticket||ticket!==entry.ticket||room.id!==entry.room||entry.hash!==digest(text))return
    if(turn){
      const key=digest(token+ticket)
      const timer=setTimeout(()=>recent.delete(key),60000)
      timer.unref()
      recent.set(key,{room:room.id,turn,hash:entry.hash,timer})
    }
    if(user.voiceAssist===false||room.blocked||entry.revision!==user.voiceRevision||now>=entry.until)return
    return entry.line
  }
  return {issue,take,repeat,drop,close(){
    for(const map of [tickets,recent]){
      for(const {timer} of map.values())clearTimeout(timer)
      map.clear()
    }
  }}
}
