import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {glyphs,icon,mark,voiceHeart} from '../public/art.js'
import {landing,shell,letter,station} from '../public/view.js'
import {sheetHtml} from '../public/sheets.js'
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url))
test('轻扬版 · 站点图标、应用图标、首页和录音卡使用同一版资源',()=>{
  for(const f of ['index.html','monitor.html','art.js','app.webmanifest']){
    const refs=read(f).toString().match(/\/(?:assets\/[\w.-]+|bay\.css|app\.webmanifest)(?:\?[^"'\s]+)?/g)
    assert.ok(refs?.length,f)
    for(const ref of refs)assert.match(ref,/\?v=lift10$/,f+' '+ref)
  }
  for(const k of glyphs)assert.match(icon(k),/aria-hidden="true"/)
  assert.match(mark,/class="whisperMark"/)
  for(const img of [mark,voiceHeart])assert.match(img,/talk-512\.png\?v=lift10/)
  const svg=read('assets/talk.svg').toString()
  const tile=Buffer.from(svg.match(/href="data:image\/png;base64,([^"]+)"/)[1],'base64')
  assert.equal(tile.readUInt32BE(16),96)
  assert.equal(tile.readUInt32BE(20),96)
  assert.equal(tile[25],6)
  assert.equal(read('assets/talk-512.png')[25],6)
  assert.match(icon('cut'),/M6 3H3v5/)
  const manifest=JSON.parse(read('app.webmanifest'))
  assert.ok(manifest.icons.some(i=>i.purpose==='maskable'&&i.sizes==='512x512'))
  for(const {src,sizes,type} of manifest.icons) {
    const data=read(src.slice(1).split('?')[0])
    assert.equal(type,'image/png')
    assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),sizes)
  }
  for(const f of ['app.webmanifest','style.css','art.js','sw.js','index.html','monitor.html'])
    assert.doesNotMatch(read(f).toString(),/cities|heart-thread|functional-icons|assets\/Icons\/|bay\.png|figma\.com/i)
})
test('两个人的声音 · 纸心首页与注册、引导、本机登录可用，信件正文不嵌图',()=>{
  const start=landing()
  assert.match(start,/两个人的声音/)
  assert.match(start,/class="whisperHero"/)
  assert.match(start,/class="glance"/)
  assert.match(start,/src="\/assets\/logo\.svg\?v=lift10"/)
  assert.doesNotMatch(start,/threadLine/)
  const logo=read('assets/logo.svg').toString()
  assert.match(logo,/<path id="outline"/)
  assert.doesNotMatch(logo,/<(?:image|foreignObject|script)\b|data:|href="(?!#)/i)
  for(const name of ['README.md','README.en.md']){
    assert.match(read('../'+name).toString(),/<img src="public\/assets\/logo\.svg"/)
  }
  assert.doesNotMatch(start,/cottonMark|pearl|duet|ribbonHero|ribbonMark/)
  assert.doesNotMatch(start,/bay\.png|poster/)
  assert.match(start,/href="\/monitor"/)
  for(const k of ['demo','guide','register','login','privacy'])assert.ok(start.includes('data-go="'+k+'"'))
  assert.doesNotMatch(start,/\b(?:src|href)="https?:\/\//)
  assert.match(sheetHtml('register'),/name="password"/)
  const mail=letter({lines:['测试'],topic:'日常',quotes:[]},{pair:{peer:'收信人'}})
  assert.match(mail,/class="letter"/)
  assert.doesNotMatch(mail,/<img|strip\.svg/)
  for(const piece of [sheetHtml('guide'),sheetHtml('login'),sheetHtml('register')]){
    assert.match(piece,/class="paperHeart"/)
    assert.doesNotMatch(piece,/assets\/01-Tide\.svg/)
  }
})
test('试玩与本机分离，一次只呈现一个身份，不齐记录不补时间、署名或虚构信件',()=>{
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
