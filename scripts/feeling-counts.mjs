export const labels=new Map([
  ['NEUTRAL','平静'],['HAPPY','高兴'],['SAD','难过'],['ANGRY','生气'],
  ['FEARFUL','害怕'],['DISGUSTED','厌恶'],['SURPRISED','惊讶']
])
export function label(tag){
  const key=typeof tag==='string'?tag.match(/^<\|([A-Z]+)\|>$/)?.[1]:null
  return labels.has(key)?key:null
}
function counters(){
  return {eligible:0,judged:0,wrong:0,skipped:0,unknown:0,other:0,otherWrong:0,otherUnknown:0,calmWrong:0}
}
export function study(){
  const people={A:counters(),B:counters()}
  return {people,add(person,actual,predicted){
    if(!Object.hasOwn(people,person))throw Error('仅限匿名 A 或 B')
    const s=people[person]
    if(!labels.has(actual)){s.skipped++;return}
    s.eligible++
    const outside=actual!=='NEUTRAL'
    if(!labels.has(predicted)){
      s.unknown++
      if(outside)s.otherUnknown++
      return
    }
    s.judged++
    if(outside)s.other++
    if(actual!==predicted){
      s.wrong++
      if(outside)s.otherWrong++
      else s.calmWrong++
    }
  }}
}
export function ratio(a,b){
  return b?a+'/'+b+' ('+(100*a/b).toFixed(1)+'%)':'无分母'
}
export function summary(s){
  return {
    可标注:s.eligible,已判:s.judged,错判率:ratio(s.wrong,s.judged),未判断:s.unknown,
    覆盖率:ratio(s.judged,s.eligible),本人跳过:s.skipped,
    平静误判率:ratio(s.calmWrong,s.judged-s.other),
    非平静误判率:ratio(s.otherWrong,s.other),非平静未判:s.otherUnknown
  }
}
