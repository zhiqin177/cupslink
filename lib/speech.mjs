import {fork} from 'node:child_process'
import {Problem} from './service.mjs'
import {voiceLine} from './listener.mjs'

const unclear=()=>new Problem('没听清，请重试或打字',422)
const unavailable=()=>new Problem('本机转写暂不可用，可以继续打字',503)

// Mono, signed little-endian PCM at 16 kHz. Require several audible frames,
// excluding a quiet microphone, DC offset or a single click.
export function audible(bytes){
  const pcm=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.length/2)
  let count=0
  for(let i=0;i+320<=pcm.length;i+=320){
    let sum=0,power=0
    for(let j=i;j<i+320;j++){
      const sample=pcm[j]
      sum+=sample; power+=sample*sample
    }
    if(power/320-(sum/320)**2>90**2&&++count>=6)return true
  }
  return false
}
export function transcript(text){
  if(typeof text!=='string')throw unclear()
  const plain=text.replace(/<\|[^<>]*\|>/gu,'').trim()
  if(!/[\p{L}\p{N}]/u.test(plain)||plain.length>1500||/[<>\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(plain))throw unclear()
  return plain
}

// One local decoder, no waiting list. Killing a failed or cancelled native
// process cannot take down the text service or leave a stale IPC response.
function decoder(){
  let child,idle
  function close(){
    clearTimeout(idle)
    child?.kill('SIGKILL')
    child=null
  }
  function decode(bytes,signal,assist){
    clearTimeout(idle)
    child??=fork(new URL('./speech-child.mjs',import.meta.url),[],{
      execArgv:[],stdio:['ignore','ignore','ignore','ipc'],serialization:'advanced'
    })
    const proc=child
    return new Promise((resolve,reject)=>{
      const fail=()=>{cleanup();close();reject(unavailable())}
      const success=text=>{
        cleanup()
        idle=setTimeout(close,90000)
        idle.unref()
        resolve(text)
      }
      function cleanup(){
        proc.off('message',success)
        proc.off('exit',fail)
        proc.off('error',fail)
        signal.removeEventListener('abort',fail)
      }
      proc.once('message',success)
      proc.once('exit',fail)
      proc.once('error',fail)
      signal.addEventListener('abort',fail,{once:true})
      try{proc.send({bytes,assist},err=>{if(err&&child===proc)fail()})}catch{fail()}
    })
  }
  return {decode,close}
}
export function speech({engine=decoder(),timeout=15000}={}){
  let current=null
  async function handle(req,res,check){
    const size=Number(req.headers['content-length'])
    if(req.headers['content-type']!=='audio/pcm'||req.headers['content-encoding'])throw new Problem('音频格式有误',415)
    if(!Number.isInteger(size)||size%2||size<16000)throw new Problem('说话时间太短，请重试',400)
    if(size>960000)throw new Problem('每次最多说 30 秒',413)
    if(current)throw new Problem('正在处理另一段语音，请稍后重试',429)
    const abort=new AbortController()
    current=abort
    const stop=()=>abort.abort()
    const timer=setTimeout(()=>{
      stop()
      if(!req.complete)req.destroy()
    },timeout)
    res.once('close',stop)
    const bytes=Buffer.alloc(size)
    try{
      let offset=0
      for await(const chunk of req){
        if(offset+chunk.length>size)throw new Problem('音频过长',413)
        offset+=chunk.copy(bytes,offset)
        chunk.fill(0)
      }
      if(abort.signal.aborted||offset!==size)throw unavailable()
      if(!audible(bytes))throw unclear()
      const before=check()
      const result=await engine.decode(bytes,abort.signal,before.enabled)
      if(abort.signal.aborted)throw unavailable()
      const after=check()
      const text=transcript(result.text)
      const line=before.enabled&&after.enabled&&before.revision===after.revision?
        voiceLine(text,result.emotion):undefined
      return {text,line,revision:after.revision}
    }finally{
      clearTimeout(timer)
      res.off('close',stop)
      bytes.fill(0)
      current=null
    }
  }
  return {handle,close(){current?.abort();engine.close()}}
}
