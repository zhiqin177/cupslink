const rate=16000
export const maxSeconds=30
export function microphone({signal,onLimit,onLost}){
  let context,stream,node,source,started=false
  let samples,used=0,energy=0
  const lost=()=>{if(started)onLost()}
  function close(){
    started=false
    if(node){node.port.onmessage=null;node.port.close();node.disconnect()}
    source?.disconnect()
    stream?.getTracks().forEach(t=>t.stop())
    context?.close().catch(()=>{})
    samples?.fill(0)
    context=source=node=stream=samples=null
    signal.removeEventListener('abort',close)
  }
  async function open(){
    signal.throwIfAborted()
    signal.addEventListener('abort',close,{once:true})
    if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode||!window.AudioContext)throw Error()
    context=new AudioContext({sampleRate:rate})
    if(context.sampleRate!==rate)throw Error()
    const media=navigator.mediaDevices.getUserMedia({
      audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false
    }).then(input=>{
      if(signal.aborted||!context){
        input.getTracks().forEach(t=>t.stop())
        throw Error()
      }
      stream=input
    })
    await Promise.all([media,context.resume(),context.audioWorklet.addModule('/pcm.js')])
    signal.throwIfAborted()
    const track=stream.getAudioTracks()[0]
    if(!track||track.readyState!=='live'||context.state!=='running')throw Error()
    track.addEventListener('ended',lost)
    track.addEventListener('mute',lost)
    context.onstatechange=()=>{if(context?.state!=='running')lost()}
    source=context.createMediaStreamSource(stream)
    node=new AudioWorkletNode(context,'mono-pcm',{channelCount:1,channelCountMode:'explicit'})
    node.onprocessorerror=lost
    samples=new Int16Array(rate*maxSeconds)
    node.port.onmessage=({data})=>{
      if(!started)return
      if(used+data.length>=samples.length){data.fill(0);onLimit();return}
      samples.set(data,used)
      used+=data.length
      let power=0
      for(const n of data)power+=n*n
      energy=Math.max(energy*.88,Math.sqrt(power/data.length)/32768)
      data.fill(0)
    }
    source.connect(node).connect(context.destination)
    started=true
  }
  return {open,close,level:()=>energy,stop(){
    const result=samples.slice(0,used)
    close()
    return result
  }}
}

export async function transcribe({room,token},samples,signal){
  let response
  try{
    response=await fetch('/api/transcribe',{
      method:'POST',headers:{Authorization:'Bearer '+token,'X-Chat-Room':room,'Content-Type':'audio/pcm'},
      body:samples,cache:'no-store',redirect:'error',mode:'same-origin',signal
    })
  }finally{samples.fill(0)}
  const out=await response.json()
  if(!response.ok||typeof out.text!=='string'||out.text.length>1500||!/[\p{L}\p{N}]/u.test(out.text)||/[<>]/.test(out.text)){
    throw Object.assign(Error(),{status:response.status})
  }
  return {text:out.text,ticket:response.headers.get('X-Voice-Turn')}
}

export function discardVoice({token},ticket){
  if(ticket)fetch('/api/dropVoice',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({ticket}),keepalive:true,cache:'no-store',redirect:'error',mode:'same-origin'}).catch(()=>{})
}
