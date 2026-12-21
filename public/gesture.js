export const holdTime=350
export const moved=(start,x,y)=>Math.hypot(x-start.x,y-start.y)>10

// Enter the actual edit target before considering the vertical cancel lane.
// In the gap between lanes, releasing must never count as a normal send.
export function destination(start,x,y,edit,previous){
  const up=start.y-y,right=(x-start.x)*(start.flip?-1:1)
  if(edit&&right>=24&&up>=56&&x>=edit.left-5&&x<=edit.right+5&&y>=edit.top-12&&y<=edit.bottom+8)return 'edit'
  if(up<=36&&up>=-35&&Math.abs(right)<48)return 'normal'
  if(up>=56||previous==='cancel')return 'cancel'
  return 'uncertain'
}

export function dwell(text){
  return Math.max(3000,Math.min(12000,145*[...text].length))
}
