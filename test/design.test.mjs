import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {glyphs,icon} from '../public/art.js'
import {landing,shell,letter,station} from '../public/view.js'
import {sheetHtml} from '../public/sheets.js'
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url))
const hash=data=>createHash('sha256').update(data).digest('hex')
test('03 双杯、线性图标和安装图标有效，原始资产未覆盖',()=>{
  for(const [name,digest] of Object.entries({
    '01-Tide':'a7d31d74691745d81a946fb1c0a6b20d47dafa7af2c0f5dde6b56306f369a78e',
    '02-Phone':'f19e6155c2bf803678b8e9579fcabe2387e183787fcb45fc8c42c8e78a44d035',
    'stamp':'e601572f4d193e5f0ae1203d25eaf614b10167bd90b49f1447a33c0fe96798be',
    'strip':'c551dc658f935517708a75ec24e6665c06fa445d94a9cc79188d1fb8b23b1177'
  }))assert.equal(hash(read('assets/'+name+'.svg')),digest)
  const css=read('style.css').toString()
  for(const k of glyphs)assert.match(icon(k),/aria-hidden="true"/)
  assert.match(icon('cup',44),/M12 16C14 24 18 30 26 24.*#ff6045.*#406ceb/)
  assert.match(icon('cut'),/M6 3H3v5/)
  const icons='cup chat mail list lock clock tune history pen arrow back close check chev up book fast moon sun alert plus wave clip more'.split(' ').sort().map(k=>{
    assert.ok(css.includes('url("/assets/Icons/'+k+'.svg")'))
    return read('assets/Icons/'+k+'.svg')
  })
  assert.equal(hash(Buffer.concat(icons)),'934fd80ce8f48c73c86a2be783e22c653883ba02d51dd39955d19532e5db104a')
  const manifest=JSON.parse(read('app.webmanifest'))
  for(const {src,sizes,type} of manifest.icons) {
    const data=read(src.slice(1))
    if(type==='image/png')assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),sizes)
    else assert.deepEqual(data,read('assets/talk.svg'))
  }
  for(const f of ['app.webmanifest','style.css','art.js','sw.js','index.html','monitor.html'])
    assert.doesNotMatch(read(f).toString(),/cities|heart-thread|functional-icons|figma\.com/i)
})
test('一线之间 · 海湾首页与注册、引导、本机登录可用，信件正文不嵌图',()=>{
  const start=landing()
  assert.match(start,/你那里，<br>也起风了吗？/)
  assert.match(start,/class="poster" src="\/assets\/bay\.png" width="1254" height="1254" alt="[^"]*爱心/)
  assert.match(start,/href="\/monitor"/)
  for(const k of ['demo','guide','register','login','privacy'])assert.ok(start.includes('data-go="'+k+'"'))
  assert.doesNotMatch(start,/https?:\/\//)
  assert.match(sheetHtml('register'),/name="password"/)
  const mail=letter({lines:['测试'],topic:'日常',quotes:[]},{pair:{peer:'收信人'}})
  assert.match(mail,/class="letter"/)
  assert.doesNotMatch(mail,/<img|strip\.svg/)
  for(const piece of [sheetHtml('guide'),sheetHtml('login'),sheetHtml('register')]){
    assert.match(piece,/class="pair".*#ff6045/)
    assert.doesNotMatch(piece,/assets\/01-Tide\.svg/)
  }
})
test('03 · 试玩与本机分离，一次只呈现一个身份，不齐记录不补时间、署名或虚构信件',()=>{
  const a={name:'测试',demo:false,window:{zone:'Asia/Shanghai',start:'00:00',end:'00:00'},rooms:[{turns:[]}],memories:[],mail:[],flags:{},drafts:[],list:[]}
  const b={...a,name:'测试乙',demo:true,pair:{peer:'甲',active:true,allowed:['工作']}}
  const solo=shell([a],0)+station(a,{page:'chat',index:0})
  assert.doesNotMatch(solo,/switcher|data-user="1"|快进|虚构试玩|方案又改/)
  assert.match(solo,/data-user="0"/)
  assert.match(solo,/还没有对话记录/)
  const demo=shell([a,b],1)+station(b,{page:'inbox',index:1,filter:'all'})
  assert.equal((demo.match(/data-user=/g)||[]).length,1)
  assert.match(demo,/data-user="1"/)
  assert.match(demo,/信箱里静悄悄的/)
  b.mail.push({id:'old',status:'sent',lines:['过去的信']})
  const mail=station(b,{page:'inbox',index:1,filter:'all'})
  assert.match(mail,/时间未记录/)
  assert.match(mail,/来源未记录/)
  assert.doesNotMatch(mail,/本人手写|助手代拟/)
})
