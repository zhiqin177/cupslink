import {readFileSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
const cmd=process.argv[2]
const origin='http://127.0.0.1:4327'
const check=()=>fetch(origin+'/health',{signal:AbortSignal.timeout(1500),redirect:'error'}).then(r=>r.json()).catch(()=>null)
const h=await check()
if(cmd==='status') {
  if(h?.app==='cupslink') console.log(h)
  else console.log('传声筒尚未启动或服务不可达')
  if(!h?.ok) process.exitCode=1
} else if(['restart','stop'].includes(cmd)) {
  if(h?.app==='cupslink'){
    const token=readFileSync(new URL('./.local/control',import.meta.url),'utf8')
    const reply=await fetch(origin+'/control',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token}})
    if(!reply.ok) throw Error('当前窗口无法管理此实例')
    await pause(300)
    if(await check()) throw Error('请在原项目终端中检查进程状态')
    console.log('传声筒已停止')
  } else if(h) throw Error('端口被其他应用占用')
  else console.log('服务未运行或不可达')
  if(cmd==='restart') await import('./server.mjs')
}
