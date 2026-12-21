// DOM selections use UTF-16 offsets. Server and UI derive the same runs from
// immutable private parts. A manual exclusion never unlocks a rule-locked part.
const chars = new Intl.Segmenter('zh',{granularity:'grapheme'})
export const lengthOf=text=>[...chars.segment(text)].length
export function wholeChars(text,start,end) {
  const units=chars.segment(text)
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<end&&end<=text.length
    && units.containing(start)?.index===start && (end===text.length||units.containing(end)?.index===end)
}
export function runs(turn) {
  const out=[]
  let pos=0
  for (const p of turn.parts) {
    if(p.role!=='me')continue
    const limit=pos+p.text.length
    const cuts=[pos,limit]
    for(const r of turn.omit||[]) {
      if(r.start>pos&&r.start<limit)cuts.push(r.start)
      if(r.end>pos&&r.end<limit)cuts.push(r.end)
    }
    cuts.sort((a,b)=>a-b)
    for(let i=1;i<cuts.length;i++) {
      const start=cuts[i-1],end=cuts[i]
      if(end===start)continue
      const lock=p.hide?'rule':turn.omit?.find(r=>r.start<=start&&r.end>=end)?.key||''
      const text=p.text.slice(start-pos,end-pos)
      let row=out.at(-1)
      if(!row||row.lock!==lock){
        row={id:turn.id,role:'me',start,end,lock,text:'',parts:[]}
        out.push(row)
      }
      row.end=end
      row.text+=text
      row.parts.push({id:p.id,start,end})
    }
    pos=limit
  }
  return out
}
export function candidates(room,assistant=false){
  if(!room||room.blocked)return []
  return room.turns.flatMap(turn=>{
    const list=runs(turn).filter(r=>!r.lock&&r.text.trim())
    if(assistant)for(const p of turn.parts)if(p.role==='assistant'&&!p.hide)
      list.push({id:p.id,start:0,end:p.text.length,text:p.text,role:p.role,parts:[{id:p.id,start:0,end:p.text.length}]})
    return list
  })
}
export const refOf=({id,start,end})=>({id,start,end})
export const contains=(row,ref)=>row.id===ref.id&&ref.start>=row.start&&ref.end<=row.end
export const overlaps=(a,b)=>a.id===b.id&&a.start<b.end&&b.start<a.end
export const clipText=(row,ref)=>row.text.slice(ref.start-row.start,ref.end-row.start)
export function lineError(lines) {
  if(lines.length>3)return '现在有 '+lines.length+' 行，最多 3 行。请合并换行或删减内容。'
  const i=lines.findIndex(line=>lengthOf(line)>180)
  if(i>=0)return '第 '+(i+1)+' 行有 '+lengthOf(lines[i])+' 字，请缩到 180 字以内。'
  if(lines.flatMap(line=>line.split(/[。！？!?]+/)).filter(x=>x.trim()).length>3)return '请精简到三句以内。'
  return ''
}
