import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import sherpa from 'sherpa-onnx-node'
import {recognizer,modelPath} from '../lib/sensevoice.mjs'
import {transcript} from '../lib/speech.mjs'
import {voiceLine} from '../lib/listener.mjs'

console.log('sherpa-onnx',sherpa.version,'onnxruntime',sherpa.onnxruntimeVersion)
const official=sherpa.readWave(join(modelPath,'test_wavs/zh.wav'),false)
const start=performance.now()
const decode=recognizer()
console.log('load ms',Math.round(performance.now()-start))
function check(title,{samples,sampleRate}){
  const before=performance.now()
  const result=decode(samples,sampleRate)
  const ms=Math.round(performance.now()-before)
  console.log(title,Number((samples.length/sampleRate).toFixed(2)),'s →',transcript(result.text),ms,'ms')
  return result
}
const cold=check('official',official)
console.log('load + first ms',Math.round(performance.now()-start),'emotion field:',typeof cold.emotion)
for(let n=0;n<3;n++)check('warm',official)
if(process.platform==='darwin'){
  for(const text of ['明天下午三点半，在地铁站见。','小林，今晚我不加班。','我不是不想去，我是怕迟到。','王小明，周五晚上七点不要等我。','太好了！我有一个好消息！','今天心里有点难受。']){
    const bytes=execFileSync('swift',['-module-cache-path',join(tmpdir(),'cups-speech-modules'),join(import.meta.dirname,'speech-fixture.swift'),text],{timeout:30000,maxBuffer:4000000})
    const sampleRate=bytes.readUInt32LE(0)
    const samples=new Float32Array(bytes.buffer.slice(bytes.byteOffset+4,bytes.byteOffset+bytes.length))
    const result=check(text,{samples,sampleRate})
    console.log('仅测试语料，是否触发语气变化',!!voiceLine(result.text,result.emotion))
    samples.fill(0)
    bytes.fill(0)
  }
}
