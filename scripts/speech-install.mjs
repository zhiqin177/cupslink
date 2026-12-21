import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,createReadStream,existsSync,mkdirSync,mkdtempSync,renameSync,rmSync} from 'node:fs'
import {join} from 'node:path'

const name='sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17'
const url='https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2'
const root=join(import.meta.dirname,'../.models')
const target=join(root,'sensevoice-int8-20240717')
const checks=readFileSync(new URL('./sensevoice.sha256',import.meta.url),'utf8')
  .trim().split(/\r?\n/).map(line=>line.split('  '))
const expectedFiles=['model.int8.onnx','tokens.txt','test_wavs/zh.wav']
if(checks.length!==expectedFiles.length || checks.some(([hash,file],i)=>
  !/^[a-f0-9]{64}$/.test(hash) || file!==expectedFiles[i])) throw Error('模型校验清单不完整')
async function verify(file,expected) {
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(file))hash.update(chunk)
  if(hash.digest('hex')!==expected)throw Error('SHA-256 校验未通过，未安装 '+file)
}
async function checkFiles(dir){
  for(const [hash,file] of checks)await verify(join(dir,file),hash)
}
process.umask(0o077)
if(existsSync(target))await checkFiles(target)
else {
  mkdirSync(root,{recursive:true})
  const tmp=mkdtempSync(join(root,'download-'))
  try {
    const file=process.argv[2]||join(tmp,'release.tar.bz2')
    if(!process.argv[2])execFileSync('curl',['--fail','--location','--proto','=https','--retry','2','--max-time','900','-o',file,url],{stdio:'inherit'})
    await verify(file,'7d1efa2138a65b0b488df37f8b89e3d91a60676e416f515b952358d83dfd347e')
    execFileSync('tar',['xjf',file,'-C',tmp,...[...expectedFiles,'LICENSE'].map(x=>name+'/'+x)])
    await checkFiles(join(tmp,name))
    renameSync(join(tmp,name),target)
  } finally {rmSync(tmp,{recursive:true,force:true})}
}
console.log('SenseVoiceSmall INT8 · 校验通过',target)
