// Only the fixed fictional pairs, one fresh synthesis and ASR stream per line.
// PCM stays in pipes and RAM. No access to accounts, microphone or user files.
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import sherpa from 'sherpa-onnx-node'
import {recognizer} from '../lib/sensevoice.mjs'
import {audible,transcript} from '../lib/speech.mjs'
import pairs from './mandarin-pairs.json' with {type:'json'}

const decode=recognizer()
function recognize(text){
  const {status,stdout:bytes}=spawnSync('swift',['-module-cache-path',join(tmpdir(),'cups-speech-modules'),
    join(import.meta.dirname,'speech-fixture.swift'),text],{timeout:60000,maxBuffer:4000000})
  if(status!==0||!bytes?.length)throw Error('需要 macOS 本机 Tingting 和 Swift')
  const hz=bytes.readUInt32LE(0)
  const input=new Float32Array(bytes.buffer.slice(bytes.byteOffset+4,bytes.byteOffset+bytes.length))
  bytes.fill(0)
  const mono=new sherpa.LinearResampler(hz,16000).flush(input)
  input.fill(0)
  const pcm=Int16Array.from(mono,x=>Math.round(Math.max(-1,Math.min(1,x))*32767))
  mono.fill(0)
  try{
    const duration=(pcm.length/16000).toFixed(3)
    if(pcm.length<8000||pcm.length>480000)return [duration,'未识别，时长超出范围']
    if(!audible(Buffer.from(pcm.buffer)))return [duration,'未识别，未通过音量门槛']
    const samples=Float32Array.from(pcm,x=>x/32768)
    try{
      const {text:raw}=decode(samples,16000)
      return [duration,transcript(raw)]
    }finally{samples.fill(0)}
  }finally{pcm.fill(0)}
}
console.log('组别\t合成输入\t秒\t实际转写')
for(const id of Object.keys(pairs).sort()){
  for(const [side,text] of Object.entries(pairs[id])){
    console.log([id+side,text,...recognize(text)].join('\t'))
  }
}
for(const [side,part] of Object.entries(pairs['08'])){
  const text=part.replaceAll('。','')
  console.log(['08'+side+' 无标点',text,...recognize(text)].join('\t'))
}
