// Independent, foreground-only evaluation. No server, accounts, recorder or storage.
import {createInterface} from 'node:readline/promises'
import {statSync} from 'node:fs'
import {join} from 'node:path'
import {labels,label,study,summary} from './feeling-counts.mjs'
import {audible} from '../lib/speech.mjs'
import {recognizer,modelPath} from '../lib/sensevoice.mjs'
import sherpa from 'sherpa-onnx-node'

let decode
function inspect(file){
  if(!file.endsWith('.wav')||!statSync(file).isFile()||statSync(file).size>1050000)throw Error()
  const {samples,sampleRate}=sherpa.readWave(file,false)
  try{
    if(sampleRate!==16000||samples.length<8000||samples.length>480000)throw Error()
    const pcm=Int16Array.from(samples,x=>Math.round(Math.max(-1,Math.min(1,x))*32767))
    const voiced=audible(Buffer.from(pcm.buffer))
    pcm.fill(0)
    if(!voiced)return null
    decode??=recognizer()
    return label(decode(samples).emotion)
  }finally{samples.fill(0)}
}

if(process.argv[2]==='--official'){
  const prediction=inspect(join(modelPath,'test_wavs/zh.wav'))
  console.log('公开样本 zh.wav，模型输出',labels.get(prediction)??'未判断','。没有本人自评，不能计算误判率。')
}else if(process.argv[2]==='--self'&&process.stdin.isTTY){
  const rl=createInterface({input:process.stdin,output:process.stdout,historySize:0})
  const score=study(),choices=[...labels.keys()]
  const show=()=>console.table({A:summary(score.people.A),B:summary(score.people.B)})
  console.log('仅使用新制且同意本次评测的 16 kHz 单声道 PCM WAV，0.5 至 30 秒。计数只本次有效，回车退出。')
  try {
    for(;;){
      const person=(await rl.question('匿名 A / B  ')).trim().toUpperCase()
      if(!person)break
      if(!['A','B'].includes(person))continue
      const answer=await rl.question('本人当时感受  0 无法标注  '+choices.map((k,i)=>(i+1)+' '+labels.get(k)).join('  ')+'  ')
      if(!/^[0-7]$/.test(answer))continue
      const actual=choices[Number(answer)-1]
      if(!actual){score.add(person,null,null);show();continue}
      const file=(await rl.question('仅本次主动提供的评测 WAV 路径，回车跳过  ')).trim()
      if(!file){score.add(person,null,null);show();continue}
      let guess
      try{guess=inspect(file)}catch{console.log('读取或推理失败，计入未判断。')}
      score.add(person,actual,guess)
      console.log('模型输出',labels.get(guess)??'未判断')
      show()
    }
    show()
  }finally{rl.close()}
}else console.log('停用中。--official 仅验证官方样本。--self 开始本次离线自评。')
