// The native library and its per-stream metadata live only in this process.
import {recognizer} from './sensevoice.mjs'
const decode=recognizer()
process.on('message',({bytes,assist})=>{
  const pcm=new Int16Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length))
  const samples=Float32Array.from(pcm,n=>n/32768)
  pcm.fill(0)
  bytes.fill(0)
  try{
    const {text,emotion}=decode(samples)
    process.send({text,emotion:assist?emotion:undefined})
  }finally{samples.fill(0)}
})
process.on('disconnect',()=>process.exit(0))
