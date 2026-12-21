import {icon} from './art.js'
document.querySelectorAll('[data-icon]').forEach(el=>{
  el.outerHTML=icon(el.dataset.icon,el.dataset.icon==='check'?16:20)
})
const el=id=>document.getElementById(id)
let busy=false
async function check(){
  if(busy) return
  busy=true
  let h=null
  try {h=await (await fetch('/health',{cache:'no-store',signal:AbortSignal.timeout(1800)})).json()} catch {}
  el('summary').textContent=h?.ok?'运行正常':h?'需要检查服务':'连接已断开'
  el('health').className=h?.ok?'ok':'bad'
  el('process').innerText=h?'PID '+h.pid:'不可达'
  el('store').innerText=h?h.storage?'正常':'异常':'未知'
  el('queue').innerText=h?h.queue?'正常':'异常':'未知'
  el('heartbeat').innerText=h?'最近心跳 '+new Date(h.last).toLocaleTimeString('zh-CN')+'　已运行 '+h.uptime.toLocaleString('zh-CN')+' 秒':'正在重连，若已关停可在项目内运行 npm start'
  const bar=document.createElement('i')
  bar.className=h?.ok?'ok':'bad'
  const graph=document.querySelector('.history')
  graph.appendChild(bar)
  if(graph.children.length>40) graph.firstElementChild.remove()
  busy=false
}
el('check').onclick=check
check()
setInterval(check,2000)
