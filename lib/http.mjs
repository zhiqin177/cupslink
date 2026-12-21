import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {service,Problem} from './service.mjs'
import {speech} from './speech.mjs'

const files={'/':'index.html','/monitor':'monitor.html','/trial':'index.html',
  '/voice.js':'voice.js','/capture.js':'capture.js','/gesture.js':'gesture.js','/pcm.js':'pcm.js','/voice.css':'voice.css',
  ...Object.fromEntries(['app.js','segments.js','view.js','art.js','sheets.js','style.css','monitor.js','sw.js','app.webmanifest','bay.css','assets/bay.png','assets/01-Tide.svg','assets/strip.svg','assets/stamp.svg','assets/02-Phone.svg','assets/talk.svg','assets/talk-192.png','assets/talk-512.png','assets/tide-192.png','assets/tide-512.png',
    ...'cup chat mail list lock clock tune history pen arrow back close check chev up book fast moon sun alert plus wave clip more'.split(' ').map(name=>'assets/Icons/'+name+'.svg')].map(x=>['/'+x,x]))}
const types={html:'text/html',css:'text/css',js:'text/javascript',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png'}
export function runtime({path,control,shutdown,port=4327,now=Date.now,speechOptions,assistant,site}={}) {
  if(site){
    const {slots,origin}=site
    if(!slots || (origin && (typeof origin!=='string' || !URL.canParse(origin) ||
        !origin.startsWith('https://') || new URL(origin).origin!==origin)))throw Error('私有站点配置不完整')
  }
  const app=service({path,time:now,assistant,slots:site?.slots})
  const voice=speech(speechOptions)
  let last=0, storage=false, healthy=false,cleaned=0,checked=0
  function tick(){
    const t=Date.now()
    try {
      if(t-cleaned>60000){app.clean(now()); cleaned=t}
      app.deliver(now())
      if(t-checked>15000||!storage){storage=app.check();checked=t}
      last=t;healthy=true
    } catch {healthy=false;storage=false}
  }
  tick()
  const timer=setInterval(tick,1000)
  timer.unref()
  const limits=new Map()
  function limit(key,max) {
    const t=Date.now()
    if(!limits.has(key)||limits.get(key).until<t) limits.set(key,{until:t+60000,hits:0})
    if(++limits.get(key).hits>max) throw new Problem('操作太频繁，请稍后再试',429)
  }
  function health(){
    const queue=healthy&&Date.now()-last<5000
    return {ok:queue&&storage,queue,storage,last,pid:process.pid,uptime:Math.floor(process.uptime()),app:'cupslink',model:assistant?.model}
  }
  const server=createServer(async(req,res)=>{
    const json=(body,status=200)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(body))
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'")
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Permissions-Policy','geolocation=(), microphone=(), camera=()')
    try {
      const host=req.headers.host
      const actual=server.address().port
      const internal=['127.0.0.1:'+actual,'localhost:'+actual].includes(host)
      const web=site?.origin&&site.origin==='https://'+host&&req.headers['x-forwarded-proto']==='https'
      if(!internal&&!web)return json({},403)
      const url=req.url.split('?')[0]
      if(site&&['/trial','/control','/monitor','/monitor.js','/api/demo','/api/register'].includes(url))return json({},404)
      if(!internal&&url==='/health')return json({},404)
      if(req.method==='GET'||req.method==='HEAD'){
        if(url==='/'||url==='/trial')res.setHeader('Permissions-Policy','geolocation=(), microphone=(self), camera=()')
        if(url==='/health'){
          const h=health()
          return json(h,h.ok?200:503)
        }
        if(!Object.hasOwn(files,url)) return json({},404)
        const name=files[url]
        let data=readFileSync(resolve(import.meta.dirname,'../public',name))
        if(site&&name==='index.html')data=data.toString().replace('<html lang="zh-CN">','<html lang="zh-CN" data-private="true">')
        const ext=name.split('.').at(-1)
        if(['png','svg'].includes(ext)) res.setHeader('Cache-Control','private, max-age=300, must-revalidate')
        res.writeHead(200,{'Content-Type':types[ext]+(['svg','png'].includes(ext)?'':'; charset=utf-8')})
        return res.end(data)
      }
      if(req.method!=='POST') return json({},405)
      const authorization=req.headers.authorization
      if(url==='/control'&&control&&authorization==='Bearer '+control&&!req.headers.origin) {
        json({ok:true})
        res.once('finish',()=>shutdown())
        return
      }
      if(!/^\/api\/[a-zA-Z]+$/.test(url)) return json({},404)
      if(req.headers.origin!==(web?site.origin:'http://'+host)) return json({},403)
      const token=authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]||''
      if(url==='/api/transcribe'){
        const check=()=>app.checkRoom(token,req.headers['x-chat-room'])
        check()
        limit('transcribe',30)
        const {text,line,revision}=await voice.handle(req,res,check)
        res.setHeader('X-Voice-Turn',app.issueVoice(token,req.headers['x-chat-room'],text,line,revision,now()))
        return json({text})
      }
      if(req.headers['content-type']!=='application/json')return json({},403)
      let size=0
      const chunks=[]
      for await (const chunk of req) {
        if((size+=chunk.length)>32768) return json({},413)
        chunks.push(chunk)
      }
      let input
      try {input=JSON.parse(Buffer.concat(chunks).toString('utf8'))} catch {return json({error:'请求格式有误'},400)}
      const action=url.slice(5)
      if(action==='activate'&&!site)return json({},404)
      if(site&&['activate','login'].includes(action))limit('access',10)
      if(['register','login','erase','join','demo'].includes(action)) limit(action,35)
      const abort=new AbortController()
      res.once('close',()=>{if(!res.writableEnded)abort.abort()})
      const out=await app.request(action,input,token,abort.signal)
      if(!res.destroyed){
        if(out.unchanged){res.writeHead(204);res.end()}
        else json(out)
      }
    } catch(e) {
      if(res.destroyed)return
      if(e instanceof Problem) return json({error:e.message,reason:e.reason,consent:e.consent},e.status)
      if(e.code==='ENOENT') return json({},404)
      json({error:'本地服务暂时不可用，请重试'},503)
    }
  })
  server.on('close',()=>{clearInterval(timer);voice.close();app.close()})
  return {server,health,tick,start:cb=>server.listen(port,'127.0.0.1',cb)}
}
