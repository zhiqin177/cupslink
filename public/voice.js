import {icon,voiceHeart} from './art.js'
import {esc} from './view.js'
import {holdTime,moved,destination,dwell} from './gesture.js'
import {microphone,maxSeconds,transcribe,discardVoice} from './capture.js'

const mic='<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="2" width="8" height="12.4" rx="4"/><path d="M4.75 10.5v.7a7.25 7.25 0 0 0 14.5 0v-.7M12 18.5v3.25m-3.2 0h6.4"/></svg>'
// Read the recent level envelope from the centre out. Sampling the envelope
// at successively older instants moves peaks without animating silent input.
const sampleMs=1000/30,historySize=19
function cord(levels,echo=false){
  const top=[],bottom=[]
  const count=levels.length-1
  // Keep both roots behind the opaque paper, including at maximum level.
  for(let i=0;i<=count;i++){
    const t=i/count,x=240*t
    const envelope=Math.min(1,t*5)**2*(1-t*t)
    const y=44+(echo?2.3:-1.5)*(1-t*t)+levels[i]*envelope*(echo?-18:36)
    const half=(echo ? .45 : .92)*(1-t**1.7)
    top.push([x,y-half])
    bottom.push([x,y+half])
  }
  // Quadratic arcs share tangents at neighbouring sample midpoints.
  function edge(points){
    const point=([x,y])=>x.toFixed(1)+' '+y.toFixed(2)
    let d=point(points[0])
    for(let i=1;i<count;i++){
      const [x,y]=points[i],next=points[i+1]
      d+='Q'+point(points[i])+' '+point([(x+next[0])/2,(y+next[1])/2])
    }
    return d+'L'+point(points[count])
  }
  return 'M'+edge(top)+'L'+edge(bottom.reverse())+'Z'
}
const quiet=Array(historySize).fill(0)
const still=[cord(quiet),cord(quiet,true)]
const wing=`<svg class="liveSilk" viewBox="0 0 240 88" preserveAspectRatio="none">
  <path d="${still[0]}"/><path class="silkEcho" d="${still[1]}"/>
</svg>`
const liveHeart=`<div class="voicePaper rest" aria-hidden="true">
  ${wing}<div class="heartSeat">${voiceHeart}</div>${wing}
</div>`
const action=(name,label,style='soft')=>'<button type="button" data-v="'+name+'" class="'+style+'">'+label+'</button>'
const buttons=(name,label,cancel='取消')=>'<div class="vButtons">'+action('cancel',cancel)+action(name,label,'primary')+'</div>'
const status=(text,glyph='')=>'<div class="vStatus"><b>'+glyph+text+'</b><span class="private">'+icon('lock',15)+'仅自己可见</span></div>'
const copy=text=>'<p class="vCopy" role="status">'+text+'</p>'
const waitEdit=()=>buttons('edit',icon('pen',17)+'先编辑')
const target=(name,label)=>'<div data-to="'+name+'" class="vTarget">'+label+'</div>'
const errors={
  denied:['无法使用麦克风','可在设备或浏览器设置中开启麦克风权限。'],
  silent:['没听清，未发送','靠近麦克风，再说一遍试试。'],
  short:['说话时间太短，未发送','请再说一遍，或继续打字。'],
  long:['录音已达 30 秒，未发送','请分几次说，或继续打字。'],
  failed:['转文字失败，未发送','可以重新说一遍，或继续打字。'],
  unsupported:['这里暂时不能录音','请继续打字，已输入的内容会保留。'],
  lost:['录音中断，未发送','可以重新说一遍，或继续打字。'],
  busy:['正在转写，未发送','请稍后再说，或继续打字。'],
  timeout:['转文字超时，未发送','请重新说一遍，或继续打字。']
}

export function voiceInput({read,resize,submit}){
  let form,box,talk,stage,notice,current,press,noticeTimer,granted=false
  function mount(el,prompt=false){
    cancel()
    form=el
    box=form?.querySelector('textarea')
    if(!box)return
    talk=form.closest('.talk')
    form.insertAdjacentHTML('afterbegin','<div role="status" class="vNotice" hidden></div>')
    form.querySelector('.round').insertAdjacentHTML('beforebegin','<div aria-hidden="true" class="vHold"></div>'+action('mic',mic,'vMic'))
    talk.insertAdjacentHTML('beforeend','<aside class="vStage" role="dialog" aria-label="语音输入" hidden></aside>')
    stage=talk.querySelector('.vStage')
    notice=form.querySelector('.vNotice')
    if(prompt){
      notice.textContent='语气辅助试用中，可在「更多」关闭'
      notice.hidden=false
    }
    update()
  }
  function layout(change){
    const log=talk.querySelector('.dialogue')
    const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<8
    change()
    if(bottom)log.scrollTop=log.scrollHeight
  }
  function note(message){
    clearTimeout(noticeTimer)
    layout(()=>{
      notice.hidden=!message
      notice.innerHTML=message?icon(/取消|中断/.test(message)?'x':'check',17)+esc(message):''
    })
    const n=notice
    if(message)noticeTimer=setTimeout(()=>{if(n===notice&&box?.isConnected)layout(()=>{n.hidden=true})},2500)
  }
  function update(){
    if(!box?.isConnected)return
    const {composing}=read()
    const typed=!!box.value.length||composing
    layout(()=>{
      form.querySelector('.typing').classList.toggle('nonempty',typed)
      form.querySelector('.round').disabled=!box.value.trim()||composing
      const button=form.querySelector('.vMic')
      button.disabled=composing
      button.setAttribute('aria-label',typed?'语音补充，完成后手动插入':'点按录音，完成后只回填')
      box.placeholder=typed?'':'点按打字，按住说话'
      resize(box)
    })
  }
  function show(kind,html){
    talk.classList.add('voiceOn')
    stage.hidden=false
    stage.className='vStage '+kind
    stage.innerHTML=html
    for(const el of talk.querySelectorAll('.sc,.bar,.write'))el.inert=true
    talk.style.setProperty('--vcover',Math.max(0,stage.offsetHeight-form.offsetHeight+12)+'px')
    if(current.keyboard)stage.querySelector('button')?.focus({preventScroll:true})
  }
  function release(){
    if(!press)return
    const {id,hit,timer}=press
    press=null
    clearTimeout(timer)
    hit.classList.remove('down')
    if(talk.hasPointerCapture(id))talk.releasePointerCapture(id)
  }
  function stopReview(s){
    clearTimeout(s.sendAt)
    clearTimeout(s.countdown)
  }
  function stopResources(s){
    clearInterval(s.clock)
    clearTimeout(s.watch)
    stopReview(s)
    s.abort.abort()
    if(s.ticket)discardVoice(s,s.ticket)
    s.ticket=null
  }
  function cancel(message=''){
    release()
    const s=current
    if(!s)return
    current=null
    stopResources(s)
    talk.classList.remove('voiceOn')
    for(const el of talk.querySelectorAll('.sc,.bar,.write'))el.inert=false
    stage.hidden=true
    stage.replaceChildren()
    if(message&&box?.isConnected)note(message)
    if(s.keyboard&&box?.isConnected)form.querySelector('.vMic').focus({preventScroll:true})
  }
  function active(s){
    if(!s||current!==s)return false
    const ctx=read()
    if(ctx.token===s.token&&ctx.room===s.room&&ctx.ready&&box===s.box&&box?.isConnected&&
       !document.hidden&&document.hasFocus())return true
    cancel()
    return false
  }
  function error(s,key){
    if(current!==s)return
    release()
    stopResources(s)
    s.phase='error'
    const [title,detail]=errors[key]
    show('trouble','<h3><span class="err">'+icon('x',18)+'</span>'+title+'</h3>'+copy(detail)+
      '<div class="vButtons">'+action('dismiss','知道了')+action('type','继续打字','primary')+'</div>')
  }
  function problem(s,err){
    if(current!==s||s.abort.signal.aborted)return
    if(err.name==='NotAllowedError'||err.name==='SecurityError'){granted=false;return error(s,'denied')}
    error(s,'lost')
  }
  async function permission(s){
    if(s.phase!=='ask'||!active(s))return
    s.phase='authorizing'
    show('ask',copy('请在浏览器中允许使用麦克风。')+'<div class="vButtons">'+action('cancel','取消','plain')+'</div>')
    s.watch=setTimeout(()=>cancel('授权已中断，请重新开始录音'),30000)
    try{
      const input=await navigator.mediaDevices.getUserMedia({audio:true,video:false})
      input.getTracks().forEach(t=>t.stop())
      if(!active(s))return
      granted=true
      cancel('已允许，请重新开始录音')
    }catch(err){problem(s,err)}
  }
  async function begin(hold,keyboard=false){
    const ctx=read()
    if(current||!ctx.ready||ctx.composing||!box?.isConnected||hold&&(!press||box.value))return
    note('')
    const s=current={...ctx,box,hold,keyboard,phase:'starting',edit:!hold,aim:'normal',
      draft:box.value,at:box.selectionEnd,changed:false,abort:new AbortController()}
    if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext||!window.AudioWorkletNode)return error(s,'unsupported')
    try{
      let state
      try{state=(await navigator.permissions.query({name:'microphone'})).state}catch{}
      if(!active(s))return
      if(state==='denied')return error(s,'denied')
      if(state==='prompt'||state!=='granted'&&!granted){
        release()
        s.phase='ask'
        return show('ask','<h3>'+mic+'允许使用麦克风？</h3>'+copy('用来把你说的话转成文字。授权后请重新开始录音。')+buttons('grant','继续','暂不'))
      }
      s.watch=setTimeout(()=>error(s,'lost'),10000)
      s.input=microphone({signal:s.abort.signal,onLimit:()=>error(s,'long'),onLost:()=>error(s,'lost')})
      await s.input.open()
      if(!active(s)||s.phase!=='starting')return
      clearTimeout(s.watch)
      s.phase='live'
      s.start=performance.now()
      const header=status('正在听 <span class="time" aria-hidden="true">00:00</span>','<i class="vDot"></i>')
      // Keep the original gesture targets and footer at their established heights.
      const spacer='<div aria-hidden="true" class="vWave"></div>'
      if(hold){
        const targets=[target('cancel',icon('x',18)+'上滑取消'),target('edit',icon('pen',17)+'滑到这里编辑')]
        if(press.flip)targets.reverse()
        show('recording',liveHeart+header+'<div class="vTargets">'+targets.join('')+'</div>'+spacer+'<div class="vCue" role="status">松开转文字到私聊</div>')
      }else show('handsfree',liveHeart+header+spacer+copy(s.draft?'完成后可插入，保留已写内容。':'完成后只填入输入框。')+buttons('finish','完成'))
      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
      const paper=stage.querySelector('.voicePaper')
      const wings=paper.querySelectorAll('.liveSilk')
      const levels=quiet.slice()
      let level=0,rest=true
      const time=stage.querySelector('.time')
      s.clock=setInterval(()=>{
        if(!active(s))return
        const elapsed=(performance.now()-s.start)/1000
        if(elapsed>=maxSeconds)return error(s,'long')
        const clock='00:'+String(Math.floor(elapsed)).padStart(2,'0')
        if(time.textContent!==clock)time.textContent=clock
        if(document.hidden)return
        const energy=reduced.matches?0:s.input.level()
        const target=energy<.003?0:Math.min(1,energy**.58*1.85)
        if(!target&&rest)return
        if(reduced.matches){level=0;levels.fill(0)}
        level+=(target-level)*(target>level ? .48 : .3)
        if(level<.012)level=0
        levels.pop()
        levels.unshift(level*Math.sin(elapsed*Math.PI*6.6))
        rest=!level&&!levels.some(Boolean)
        paper.classList.toggle('rest',rest)
        if(!rest)paper.classList.add('sounding')
        paper.style.setProperty('--energy',level?level.toFixed(3):'0')
        const paths=rest?still:[cord(levels),cord(levels,true)]
        for(const svg of wings){
          svg.firstElementChild.setAttribute('d',paths[0])
          svg.lastElementChild.setAttribute('d',paths[1])
        }
      },sampleMs)
    }catch(err){problem(s,err)}
  }
  function aim(x,y){
    const s=current
    if(!s?.hold||s.phase!=='live'||!press)return
    const area=stage.querySelector('[data-to=edit]').getBoundingClientRect()
    const next=destination(press,x,y,area,s.aim)
    if(next===s.aim)return
    s.aim=next
    const edit=next==='edit',stop=next!=='normal'&&!edit
    stage.className='vStage recording '+(edit?'editing':stop?'cancel':'')
    stage.querySelector('.vCue').innerHTML=edit?icon('pen',18)+'松开只回填，不发送':stop?icon('x',19)+'松开取消':'松开转文字到私聊'
  }
  function pending(s){
    show('waiting',status('正在转文字','<i class="vProgress"></i>')+
      copy(s.edit?(s.draft?'仅供插入，原文字保留。':'只回填，不发送。'):'可先编辑，或取消这次转写。')+
      (s.edit?'<div class="vButtons">'+action('cancel','取消','plain')+'</div>':waitEdit()))
  }
  function conflict(s){
    stopReview(s)
    s.phase='conflict'
    s.edit=true
    show('conflict',status('已转成文字',icon('pen',17))+'<div class="vResult">'+esc(s.result)+'</div>'+
      copy('保留已写内容，插入后不发送。')+buttons('insert','插入文字','放弃'))
  }
  function place(s,manual=false){
    if(!active(s)||!s.result||read().composing)return
    if(!manual&&(s.changed||box.value))return conflict(s)
    if(box.value.length+s.result.length>box.maxLength){
      conflict(s)
      stage.querySelector('.vCopy').textContent='合并后超过 1500 字，请复制所需部分，原文字保留。'
      stage.querySelector('[data-v=insert]').disabled=true
      return
    }
    const at=!s.changed&&box.value===s.draft?s.at:box.selectionEnd
    const ticket=!s.changed&&!s.draft&&!manual?s.ticket:null
    if(ticket)s.ticket=null
    cancel()
    box.setRangeText(s.result,at,at,'end')
    box.dispatchEvent(new Event('input',{bubbles:true}))
    remember(ticket,s)
    box.focus({preventScroll:true})
    note('已填入，尚未发送')
  }
  function review(s){
    if(s.changed||box.value||s.draft||read().composing)return conflict(s)
    if(s.edit)return place(s)
    s.phase='review'
    show('waiting',status('已转成文字',icon('check',17))+'<div class="vResult" role="status">'+esc(s.result)+'</div>'+
      '<p class="vCopy">　</p>'+waitEdit())
    const result=stage.querySelector('.vResult')
    if(result.scrollHeight>result.clientHeight+1||stage.scrollHeight>stage.clientHeight+1)return place(s)
    const delay=dwell(s.result),deadline=Date.now()+delay
    // Only the existing send timer may submit. Derive each visible second
    // from its deadline so delayed painting cannot make the counter drift.
    const hint=stage.querySelector('.vCopy')
    const visible=document.createElement('span')
    visible.setAttribute('aria-hidden','true')
    const seconds=document.createElement('span')
    seconds.className='vSeconds'
    const message=' 秒后只发到自己的私聊。'
    const once=document.createElement('span')
    once.className='sr'
    once.setAttribute('role','status')
    once.textContent=Math.ceil(delay/1000)+message
    visible.append(seconds,message)
    hint.replaceChildren(once,visible)
    function tick(){
      if(current!==s||s.phase!=='review'||s.edit)return
      const remaining=deadline-Date.now()
      if(remaining<=0)return
      const n=Math.ceil(remaining/1000)
      seconds.textContent=String(n)
      if(n>1)s.countdown=setTimeout(tick,remaining-(n-1)*1000)
    }
    tick()
    s.sendAt=setTimeout(()=>{
      if(!active(s)||s.phase!=='review'||s.edit)return
      if(Date.now()-deadline>1200)return cancel('已中断，未发送')
      if(s.changed||box.value||read().composing)return conflict(s)
      const ticket=s.ticket
      s.ticket=null
      cancel()
      submit(s.result,ticket)
    },delay)
  }
  async function finish(){
    const s=current
    if(!active(s)||s.phase!=='live')return
    if(s.aim==='cancel'||s.aim==='uncertain')return cancel('已取消，未发送')
    if(performance.now()-s.start>=maxSeconds*1000)return error(s,'long')
    if(s.aim==='edit')s.edit=true
    clearInterval(s.clock)
    s.phase='wait'
    const samples=s.input.stop()
    if(samples.length<8000){samples.fill(0);return error(s,'short')}
    pending(s)
    s.watch=setTimeout(()=>error(s,'timeout'),16000)
    try{
      const {text,ticket}=await transcribe(s,samples,s.abort.signal)
      if(!active(s)||s.phase!=='wait'){discardVoice(s,ticket);return}
      clearTimeout(s.watch)
      s.ticket=ticket
      s.result=text
      review(s)
    }catch(err){
      if(current!==s||s.abort.signal.aborted)return
      error(s,err.status===422?'silent':err.status===429?'busy':'failed')
    }
  }
  // A pristine manual fill can use its ticket once. Any edit, even an undo
  // to the same string, or a context change permanently loses that link.
  let filled
  function forget(){
    if(filled)discardVoice(filled,filled.ticket)
    filled=null
  }
  function remember(ticket,s){
    forget()
    if(ticket)filled={ticket,room:s.room,token:s.token,text:s.result}
  }
  function take(text){
    const ctx=read()
    if(!filled||filled.text!==text||ctx.token!==filled.token||ctx.room!==filled.room){forget();return}
    const ticket=filled.ticket
    filled=null
    return ticket
  }
  function interrupt(){
    forget()
    cancel(current?.phase==='authorizing'?'已中断，请重新开始录音':'已中断，未发送')
  }
  function changed(){
    forget()
    if(box?.isConnected&&!notice.hidden)note('')
    if(press&&!current)release()
    if(current){
      current.changed=true
      if(current.phase==='review')conflict(current)
      if(current.phase==='starting')cancel()
    }
    update()
  }
  function command(op,keyboard){
    if(op==='mic'){forget();return begin(false,keyboard)}
    const s=current
    if(!s)return
    if(op==='cancel'||op==='dismiss')return cancel(op==='cancel'?'已取消，未发送':'')
    if(op==='grant')return permission(s)
    if(op==='type'){cancel();box.focus();return}
    if(op==='finish'&&!s.hold)return finish()
    if(op==='insert'&&s.phase==='conflict')return place(s,true)
    if(op==='edit'&&['wait','review'].includes(s.phase)){
      s.edit=true
      if(s.phase==='wait')pending(s)
      else place(s)
    }
  }
  document.addEventListener('click',e=>{
    if(!current&&e.target.closest('.dialogue:has(.vIntro)')&&!e.target.closest('button')&&window.getSelection()?.isCollapsed){
      box.focus({preventScroll:true})
    }
    const button=e.target.closest('[data-v]')
    if(button&&!button.disabled)command(button.dataset.v,e.detail===0)
  })
  document.addEventListener('pointerdown',e=>{
    const op=e.target.closest('[data-v]')?.dataset.v
    if(current&&['review','wait'].includes(current.phase)&&['cancel','edit'].includes(op)){
      current.edit=true
      stopReview(current)
      if(op==='cancel')cancel('已取消，未发送')
      else stage.querySelector('.vCopy').textContent='只回填，不发送。'
      return
    }
    if(press){interrupt();return}
    const hit=e.target.closest('.vHold')
    if(!hit||current||!e.isPrimary||e.button!==0||!box?.isConnected||!read().ready||
       read().composing||box.value.length||box.selectionStart!==box.selectionEnd||!window.getSelection()?.isCollapsed)return
    e.preventDefault()
    forget()
    const r=talk.getBoundingClientRect()
    const p=press={x:e.clientX,y:e.clientY,id:e.pointerId,hit,flip:e.clientX-r.left>r.width*.64}
    hit.classList.add('down')
    try{talk.setPointerCapture(p.id)}catch{release();return}
    p.timer=setTimeout(()=>{if(press===p)begin(true)},holdTime)
  },true)
  document.addEventListener('pointermove',e=>{
    if(press?.id!==e.pointerId)return
    if(!current||current.phase==='starting'){
      if(moved(press,e.clientX,e.clientY))cancel()
    }else aim(e.clientX,e.clientY)
  },true)
  document.addEventListener('pointerup',e=>{
    if(press?.id!==e.pointerId)return
    e.preventDefault()
    const tap=!current&&!moved(press,e.clientX,e.clientY)
    aim(e.clientX,e.clientY)
    release()
    if(tap)return box.focus({preventScroll:true})
    if(current?.phase==='starting')return cancel('请重新按住开始录音')
    if(current?.phase==='live')finish()
  },true)
  for(const name of ['pointercancel','lostpointercapture'])document.addEventListener(name,e=>{
    if(press?.id===e.pointerId)interrupt()
  },true)
  document.addEventListener('contextmenu',e=>{if(press||e.target.closest('.vHold'))e.preventDefault()})
  document.addEventListener('keydown',e=>{
    if(!press&&!current)return
    if(e.key==='Escape'){e.preventDefault();cancel('已取消，未发送');return}
    if(e.key==='Tab'){
      e.preventDefault()
      const buttons=[...stage.querySelectorAll('button:enabled')]
      const i=buttons.indexOf(document.activeElement)
      if(buttons.length)buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
    }
  })
  for(const name of ['blur','orientationchange','pagehide','popstate','offline'])window.addEventListener(name,interrupt)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
  document.addEventListener('freeze',interrupt)
  return {mount,update,changed,active:()=>!!(current||press),take,cancel,forget}
}
