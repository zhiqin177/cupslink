import {runtime} from './lib/http.mjs'
import {id} from './lib/storage.mjs'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'

process.umask(0o077)
const path=join(import.meta.dirname,'.local')
const control=id()+id()
function shutdown(){
  server.close()
  server.closeAllConnections()
  clearInterval(watch)
}
const {server,start,health}=runtime({path,control,shutdown})
server.on('error',err=>{
  console.error(err.code==='EADDRINUSE'?'4327 已占用，请先运行 npm run status。':'无法启动本地服务。')
  process.exit(1)
})
function show(){
  const h=health()
  console.log(new Date().toLocaleTimeString('zh-CN'),'· PID',h.pid,'· 存储',h.storage?'正常':'异常','· 投递',h.queue?'正常':'异常')
}
const watch=setInterval(show,60000)
start(()=>{
  writeFileSync(join(path,'control'),control,{mode:0o600})
  console.log('传声筒    http://127.0.0.1:4327/')
  console.log('倾听助手  本机规则')
  console.log('实时监控  http://127.0.0.1:4327/monitor    Ctrl+C 停止')
  show()
})
process.once('SIGINT',shutdown)
process.once('SIGTERM',shutdown)
