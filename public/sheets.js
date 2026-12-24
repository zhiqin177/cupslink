import {candidates,runs,refOf} from './segments.js'
import {icon,strip,stationery,thread} from './art.js'
import {privateSite,alerts,unanswered,showText,brief,btn,tool,esc,parts,date,hours,live,letter,linked,listValue,history,attachments,names} from './view.js'
const field=(label,name,value='',max=180,props='')=>`<label>${label}<input name="${name}" value="${esc(value)}" maxlength="${max}" ${props}></label>`
const pass=(next=false)=>field('密码','password','',128,'type="password" required minlength="8" autocomplete="'+(next?'new':'current')+'-password" title="至少 8 位，请使用独立的密码"')
const check=(name,value,label,on=false)=>`<label class="check"><input type="checkbox" name="${name}" value="${esc(value)}" ${on?'checked':''}>${icon('check',18)}<span>${label}</span></label>`
const options=(arr,val)=>arr.map(v=>`<option value="${esc(v)}" ${String(val)===String(v)?'selected':''}>${esc(v)}</option>`).join('')
const select=(name,values,on=0)=>`<select name="${name}">${values.map(([v,l])=>`<option value="${v}" ${String(on)===String(v)?'selected':''}>${l}</option>`).join('')}</select>`
export const steps=[[0,'按对方时间尽快送达'],[10,'至少等 10 分钟'],[60,'至少等 1 小时'],[180,'至少等 3 小时']]
const stack=(...items)=>`<div class="stack">${items.join('')}</div>`
const row=(...items)=>`<div class="row">${items.join('')}</div>`
const note=t=>`<p class="muted">${t}</p>`
const form=(action,body,label,cancel='',danger=false)=>`<form data-submit="${action}">${body}<div class="submitRow">${cancel}<button class="${danger?'danger':'primary'}">${label}</button></div></form>`
const menu=(go,name,ico,val='')=>btn(go,`${name}<small>${esc(val)}</small>${icon('next',16)}`,'menu',ico)
const only=brief('仅自己可见')
const cloudSetting=s=>s?.cloudAssist===undefined?'':`<button type="button" role="switch" class="toneRow" aria-checked="${s.cloudAssist}" aria-labelledby="cloudName" aria-describedby="cloudDetail" data-go="cloudAssist">
    <span class="toneHead"><b id="cloudName">文字助手</b><span class="toneToggle" aria-hidden="true"><span class="toneKnob"></span></span></span>
    <span id="cloudDetail" class="toneTip">允许云端处理近期私聊文字、所选片段和双方允许的来信正文。关闭后不再调用文字助手。</span>
  </button>`
const voiceSetting=s=>s.voiceAssist===undefined?'':`<h3 class="toneGroup">个人设置</h3>
  <button type="button" role="switch" class="toneRow" aria-checked="${s.voiceAssist}" aria-labelledby="toneName" aria-describedby="toneDetail" data-go="voiceAssist">
    <span class="toneHead"><b id="toneName">语气辅助（试用）</b><span class="toneToggle" aria-hidden="true"><span class="toneKnob"></span></span></span>
    <span id="toneDetail" class="toneTip"><span>只调整本次文字回应，</span><span>不会告诉对方</span></span>
  </button>`
const scopes=['日常','工作','想念','心情','计划','原文']
const by=(arr,id)=>arr?.find(x=>x.id===id)
const riskLink=`<div class="support"><h3>先让自己待在安全的地方。</h3><p>如果眼前有危险，请立即联系当地紧急服务，或请身边可信任的人陪你。</p><p>中国大陆心理援助热线</p><a href="tel:12356">12356</a>
<p>如在其他地区，请联系所在地的危机援助服务。</p></div>`
const font=()=>`<label class="inlineField setting">${icon('book')}正文字号<select name="fontSize" aria-label="正文字号">${[16,17,20].map(n=>`<option value="${n}">${n} px</option>`).join('')}</select>${icon('down',16)}</label>`
const err='<div class="error" role="alert"></div>'
const person=(tag,name)=>`<div class="person"><span>${tag}</span><b>${esc(name)}</b></div>`
const title=(name,back='close',side='')=>`<header class="bar">${tool(back,'返回','back')}<h2 tabindex="-1" id="sheetTitle">${name}</h2>${side||'<i></i>'}</header>`
const foot=(right,left='',cls='')=>`<footer class="submitRow ${cls}">${left}${right}</footer>`
const page=(content,action='')=>action?`<form class="scene" data-submit="${action}">${content}</form>`:`<div class="scene">${content}</div>`
const quoteMenu=(s,n=0)=>s.pair.allowed.includes('原文')&&candidates(s.rooms.at(-1),true).length?
  menu('attach','另附原文','clip',n?'已附 '+n+' 条':'未附'):''
const choice=(row,name)=>`<div class="option">
  <label class="choice"><input type="checkbox" name="${name}" value="${esc(JSON.stringify(refOf(row)))}">
    <i class="box">${icon('check',16)}</i>${showText(row.text)}</label>
  ${row.text.length>1?btn('excerpt','截取片段','cut','', 'hidden'):''}</div>`
function choices(s,quote=false) {
  const room=s.rooms.at(-1),all=candidates(room,quote).reverse()
  const hidden=room.turns.reduce((n,t)=>n+runs(t).filter(p=>p.lock).length,0)
  const list=role=>all.filter(x=>x.role===role).map(x=>choice(x,quote?'quotes':'parts')).join('')
  const ai=quote&&list('assistant')
  const tools=quote?'':`<div id="approvedQuotes"></div><div class="selectTools">${quoteMenu(s)}</div>`
  const empty='<p class="intro">这次没有可选的句子。可以直接手写。</p>'
  return page(`<header class="mini">${btn('close','取消','cancel')}<h2 tabindex="-1" id="sheetTitle">${quote?'另附原文':'选句写信'}</h2><span class="amount" id="count" aria-live="polite">已选 0 条</span></header>
   <div class="sc pad select">
    <div class="statusRow">${person(quote?'原作者':'给',quote?s.name:s.pair.peer)}${hidden?`<span class="hidden">${icon('lock',15)}已排除 ${hidden} 段</span>`:''}</div>
    <p class="note">${quote?'最近的在前。原话会连同署名一起发出。':s.cloudAssist?'最近的在前。文字助手只整理勾选的片段，可截取后再生成。':'最近的在前，写信时按说话顺序排列。'}</p>
    ${all.length?list('me'):empty}
    ${ai?'<h3 class="listenTop">'+icon('listen',17)+'倾听助手的话</h3>'+ai:''}
    ${!quote&&!s.pair.allowed.includes('原文')?note('双方尚未共同允许附原文。'):''}${err}
   </div>${tools}
   ${quote?foot('<button class="primary" disabled>附上 0 条原文</button>',btn('detach','不附原文')):foot('<button disabled class="primary">生成草稿</button>',btn('manual','直接手写'))}`,quote?'attach':'draft')
}
export function rangeSheet(row,{excerpt=false,fromChat=false,locked=false,canWrite=false}={}) {
  const blocked=!!row.lock,canUse=fromChat&&canWrite&&!blocked
  const label=excerpt?'只选一段':blocked?'不用于写信':'这条私聊'
  const explain=blocked?row.lock==='rule'||locked?'已受规则保护，不能用于写信或附原文。':'这段话已排除。解除后仍需主动选择，才会用于写信。':
    excerpt?'选中想写进信里的部分。原消息会保留。':canUse?'可以用整条，也可以拖动选字。草稿还能改。':'可以排除整条，或先在原话中选中一部分。排除后只留在私聊。'
  const actions=blocked?foot(row.lock==='rule'||locked?btn('close','知道了','primary'):btn('restore','解除排除','primary')):
    excerpt?foot(btn('useClip','选用这段','primary','', 'disabled'),btn('useWhole','选用整条')):
    canUse?foot(btn('quick','用这条写信','primary'),btn('omit','排除整条')):
    foot(btn('omitClip','排除选中部分','primary','','disabled'),btn('omitAll','排除整条'))
  return page(title(label)+`<div class="sc pad"><p class="intro">${explain}</p>
    <textarea class="sample" rows="7" aria-label="在原话中选取内容" readonly></textarea>
    <div class="note" id="partnote"></div><div id="portion"></div>
    ${excerpt?'':btn('turn:'+row.id,'记忆与分享范围','plain','book')}${err}</div>${actions}`)
}
function editPage(s,d,original) {
  const peer=esc(s.pair.peer)
  const help=original&&/不用|不想听建议/.test(original.lines.join(''))?'对方提到不需要建议。可以先听听，再问什么时候方便。':'可以回应最打动你的那句话，也可以约个方便的时间。'
  const context=original?`<details class="refArea original" open><summary class="refHead">${icon('mail',17)}<b>来信</b><em>仅供对照</em><span>${icon('down',16)}</span></summary><div class="incoming">${showText(original.lines.join('\n'))}${attachments(original,s,false)}</div></details>`:''
  const extras=original?`<div class="suggestions"><div class="line">${btn('suggest:'+d.id,'帮我拟一句','plain','pen')}
    ${btn('explain','私下的阅读提示'+icon('chev',17),'plain')}</div><p class="muted" hidden>${help}</p>
    <div class="tip" hidden><small></small><p></p>${btn('insert','加到回信里','plain','plus')}</div></div>`:
    `${quoteMenu(s,d.quotes?.length)}<div id="quoted">${attachments(d,s,true)}</div>`
  const topic=original?'':`<label class="setting inlineField">话题<select name="topic">${options(s.pair.allowed.filter(k=>k!=='原文'),d.topic)}</select>${icon('chev',16)}</label>
    <label class="setting inlineField tone">基调<input aria-label="基调，可删除" name="tone" maxlength="15" value="${esc(d.tone)}" placeholder="可选">${icon('pen',17)}</label>`
  const top=original?'<div class="recip">回给'+peer+'</div>':stationery+person('给',s.pair.peer)+'<div class="meta">'+icon('lock',15)+(d.ai?(d.cloud?'文字助手整理 · 请核对原意':'按规则整理 · 请核对原意'):'只有你能看到这份草稿')+'</div>'
  const back=original?'close':'redo:'+d.id
  return page(title(original?'亲笔回信':'编辑草稿',back,btn('close',original?'稍后写':'收起','bare'))+context+
    `<div class="sc pad ${original?'responses':'edit'}">
      ${top}<div class="letterEdit"><textarea id="${original?'replyText':'body'}" rows="4" name="lines" aria-label="${original?'回信正文':'信件正文'}" placeholder="${original?'写下你的回复…':'写下想说的话…'}" required></textarea></div>
      <div id="limitIssue" class="checkline" role="status"></div>
      <div id="joinSlot">${btn('merge','把换行换成空格','join','','hidden')}</div>
      <div id="saveIssue" hidden>${brief('没有保存成功，请先别离开此页。','alert')}<p role="alert"></p>
       ${note('文字仍在这里。可以先复制，再重试保存。')}${btn('dropLocal','放弃本页未保存的修改并关闭','plain alert')}</div>
      <div class="extras">${extras}<input type="hidden" name="delay" value="${d.delay||0}">
        ${menu('schedule','投递时间','clock',steps.find(([n])=>n===(d.delay||0))?.[1])}${topic}</div>
      <div class="line saving">${btn('abandon:'+d.id,'放弃草稿','drop')}<small id="saveStatus" role="status">草稿已保存</small></div>${err}
    </div>
    ${foot('<button class="primary">'+(original?'核对回信':'核对预览 '+icon('arrow',17))+'</button>',original?'<p>不会附上来信。</p>':btn('close','回到私聊'),original?'usual rfoot':'usual')}
    ${foot(btn('finishTyping','完成输入','primary'),'<span>仅自己可见</span>','finish')}
    ${foot(btn('retry','重试保存','primary'),btn('focusEditor','继续编辑'),'recovery')}`,'edit')
}
function proofPage(s,d) {
  const delivery=steps.find(([n])=>n===(d.delay||0))
  const when=d.delay?delivery[1]+'，再按对方收件时间送达':'按对方的收件时间尽快送达'
  const peer=esc(s.pair.peer)
  const confirm=d.parent?'确认回给':'确认发给'
  const label=s.pair.peer.length>5?(d.parent?'确认回信':'确认发送'):confirm+peer
  const why=d.parent?'只发送这封回信，不附来信。':'对方会看到正文和<span class="unit">送达时间。</span><span class="unit">'+(d.quotes.length?'另附 '+d.quotes.length+' 条原文。':'没有附上原文。')+'</span>'
  return `<form data-submit="confirm" class="proof scene review">
    ${title(d.parent?'核对回信':'最后核对','edit:'+d.id,tool('close','保存草稿并退出','close'))}
    <div class="sc pad proofBody" tabindex="0">
      <p class="intro proofNotice" role="status">${icon("mail",20)}<span>${why}</span></p>
      ${letter(d,s,true)}
      <div class="when">${icon('clock',18)}<div><b>${when}</b><p class="note">送达前可取消。<span class="unit">确认满 48 小时</span><span class="unit">仍未送达，</span><span class="unit">信件才失效。</span></p></div></div>
      <div class="endNames route">${names(s)}</div>${err}
    </div>
    <footer><div class="submitRow footerline">
      ${btn('moreProof','继续核对 '+icon('down',18),'primary muted')}
      ${btn('edit:'+d.id,'返回修改','soft confirm')}
      <button class="primary confirm">${label}</button></div>
      <span class="simulation">${s.demo?'双人试玩 · ':''}身份已锁定 · ${esc(s.name)}</span></footer>
  </form>`
}

export function sheetContent(mode,id,s){
  const p=s?.pair,r=s?.rooms?.at(-1)
  const m=s&&by(s.mail,id),d=s&&by(s.drafts,id),mem=s&&by(s.memories,id),item=s&&by(s.list,id)
  const t=r&&by(r.turns,id)
  const peer=esc(p?.peer)
  const stale=['edit','preview'].includes(mode)&&(!d||!p||d.version!==p.version||!p.active||d.locked||r.blocked)
  if(stale||mode==='stale')return ['重新核对',stack(brief('草稿仅自己可见'),'<h3>这次没有发出</h3>',
    note('可以分享的范围或草稿版本有变化。请重新选择话题和内容，再核对一次。'),
    d?btn('abandon:'+id,'删除旧草稿','plain alert'):'',
    linked(s)?btn('choose','重新选句','primary'):'',btn('backChat','回到私聊','plain'))]
  switch(mode) {
    case 'login':
    case 'register':{
      const fresh=mode==='register'
      if(privateSite&&fresh)return ['激活专属账号',form(mode,strip+
        note('一人一码，仅首次使用。')+
        stack(field('专属激活码','activation','',40,'type="password" required minlength="32" autocomplete="off"'),
          field('昵称<small>配对后对方可见</small>','name','',12,'required autocomplete="nickname"'),
          field('登录账号','login','',32,'required autocomplete="username"'),
          field('密码<small>至少 12 位</small>','password','',128,'type="password" required minlength="12" autocomplete="new-password"')),
        '激活并进入',btn('login','已有账号','outline'))]
      return [fresh?'创建本机账号':'欢迎回来',form(mode,strip+(fresh?note('账号只在这台设备的本地服务中有效，暂不支持找回密码。请用虚构信息。'):'')+
        stack(fresh?field('昵称<small>配对时对方可见</small>','name','',12,'required autocomplete="nickname"'):'',
          field('登录账号<small>仅自己可见</small>','login','',32,'required autocomplete="username"'),pass(fresh).replace('密码<input','密码<small>至少 8 位</small><input')),
          fresh?'创建并进入':'登录',btn(fresh?'login':'register',fresh?'已有账号':privateSite?'激活账号':'创建账号','outline'))]
    }
    case 'guide':return ['双人试玩',strip+`<h3>一个人，体验两端</h3>
      <ol><li><b>用小满的身份私聊</b>${note('点「选句写信」，<span class="phrase">私聊不会自动发出。</span>')}</li>
      <li><b>选几句，或者直接手写</b>${note('核对收件人和信件，<span class="phrase">确认后再寄出。</span>')}</li>
      <li><b>切换到阿川，亲笔回信</b>${note('点快进调时间，<span class="phrase">点昵称换身份。</span>')}</li></ol>
      <p class="tip">每次试玩新建一对虚构账号。<span class="phrase">数据与普通账号隔离，</span><span class="phrase">最多保留 <span class="duration">24 小时。</span></span></p>
      <div class="submitRow">${s?btn('close','继续试玩','primary'):btn('demo','双人试玩'+icon('arrow'),'primary')}</div>`]
    case 'privacy':return ['你的话，由你决定',stack(
      cloudSetting(s),
      s?.cloudAssist===undefined?'<section><h3>本机规则</h3><p>默认使用本机规则整理文字，不接入外部模型。选句写信只用你勾选的片段，预览并确认后才会投递。</p></section>':
      '<section><h3>文字助手</h3><p>开启后，助手会处理你这次输入的文字及最近最多三条你的发言。选句只用勾选的片段。双方开启时，点「帮我拟一句」才会使用来信正文。</p></section>',
      privateSite?'<section><h3>按住说话</h3><p>录音会传到这台专用服务器转成文字，处理后丢弃。转写结果按私聊设置处理。语气辅助只影响本次显示，可单独关闭。</p></section>':
      '<section><h3>按住说话</h3><p>松开会转成文字，稍后只发到自己的私聊。点麦克风再点完成，只填入输入框。录音在本机临时处理，不保存。语音需要另行安装本机转写模型。语气辅助可能听错，只调整眼前这次回应，对话记录和写信仍用原文字回应。可在「更多」关闭。</p></section>',
      '<section><h3>倾诉和记忆</h3><p>“别记”会阻止加入记忆，私聊记录仍会保留。要删除原话，请到「对话记录」删除对应对话。请在投递前检查每句话和附件。</p></section>',
      '<section><h3>两人之间</h3><p>对方只收到你确认的信件、所附原文和回信。已读、静音和免打扰设置都不会告诉对方。</p></section>',
      privateSite?'<section><h3>保存和删除</h3><p>私聊、信件和记忆由专用服务器加密保存。尚未实现端到端加密，服务器管理员有能力解密。备份留存时间由部署者配置。</p></section>':
      '<section><h3>本地保存</h3><p>对话记录和密钥保存在运行服务的设备上。应用未启用端到端加密，能访问系统文件的人仍可能读取。请只用虚构数据。普通账号数据保留至主动删除，试玩数据最多保留 24 小时。</p></section>')+
      '<div class="submitRow">'+btn('close','知道了','primary')+'</div>']
    case 'more':return ['更多',`<div class="line account"><h3>${esc(s.name)}</h3><small>${p?p.paused?'已暂停投递':p.active?'已与'+peer+'配对':'待确认约定':'尚未配对'}</small></div><div class="settingsMenu">
      ${menu('nav:chat','返回私聊','chat')}${menu('nav:inbox','我的信箱','mail',unanswered(s).length||'')}
      ${linked(s)&&!r.blocked?menu('direct','直接写信','pen'):''}
      ${r.turns.length?menu('manage','排除部分内容','lock'):''}
      ${menu('nav:list','共同清单','list',alerts(s).length+s.list.filter(x=>x.proposal&&!x.proposal.mine).length||'')}
      ${voiceSetting(s)}${cloudSetting(s)}${font()}
      ${menu('archive','对话记录','history')}${menu('fresh','新对话','plus')}${menu('memory','我的记忆','book')}
      ${menu('settings','个人设置','tune')}${menu('privacy','隐私说明','lock')}</div>`]
    case 'fresh':return ['开启新对话',stack(note('新对话不会带入旧句子。未发送的近况草稿和未提交的私聊输入会被清除，回信草稿与已确认的投递仍保留。'),btn('new','确认开启','primary'),btn('close','返回','outline'))]
    case 'manage':return ['不用于写信的内容',note('点一条消息，可排除整条或其中一段。标记后，这些内容不会出现在选句或另附原文中。')+
      r.turns.flatMap(t=>runs(t)).filter(x=>x.text.trim()).map(x=>btn('block:'+x.id+'.'+x.start,showText(x.text)+'<em>'+(x.lock?'已排除':'可选')+'</em>'+icon('chev',16),'link manageRow')).join('')+btn('close','回到私聊','plain')]
    case 'settings':return ['个人设置',`<h3>${esc(s.name)}</h3><p class="muted">${s.demo?'虚构试玩账号':privateSite?'专属账号':'本机账号'}</p>
      <div class="settingsMenu">${menu('pair',p?'配对与共享约定':'邀请另一半','',p?.peer)}${menu('hours','收件与免打扰','',hours(s))}
      ${voiceSetting(s)}${cloudSetting(s)}${font()}${menu('memory','我的记忆','',s.memories.length)}${menu('archive','对话记录','')}${menu('privacy','隐私说明','')}
      ${menu('helpInfo','求助方式','')}</div>
      <div class="submitRow vertical">${btn('leave',s.demo?'退出双人试玩':'退出登录','danger')}
      ${s.demo?'':btn('erase','删除我的账号与数据','plain alert')}</div>`]
    case 'pair':
      if(!p)return s.demo?['两端已解绑',stack(note('旧内容已清理。可以重新开始一轮独立的试玩。'),btn('demo','重新试玩','primary'))]:
      ['和另一半配对',stack(note('两人分别登录后，一人生成邀请码，另一人输入。每个账号同时只能有一位伴侣。'),
        s.invite?`<div class="tip"><span>一次性邀请码</span><strong class="code">${esc(s.invite.code)}</strong>${brief(date(s.invite.expires,s,true)+' 失效','clock')}${row(btn('copy','复制','soft'),btn('revoke','作废','plain'))}</div>`:btn('invite','生成邀请码','primary','mail'),
        form('join',field('我收到的邀请码','code','',10,'required placeholder="输入 10 位邀请码" autocomplete="off"'),'接受邀请'),
        '<a href="/" target="_blank" rel="noopener">在新标签页打开另一个账号 ↗</a>')]
      return ['配对与共享约定',stack(
        `<h3>${esc(s.name)}　与　${peer}</h3>`,
        p.paused?`<div class="tip">投递已暂停，之前排队的内容均已失效。${p.resumed?'已申请，等待另一方同意。':btn('resume','同意恢复投递','primary')}</div>`:'',
        note(p.active?'共同允许　'+(p.allowed.join('、')||'尚无话题'):'双方核对昵称并确认前，不会互相投递。'),
        note(p.theirs?'对方允许　'+(p.theirs.join('、')||'全部关闭'):'等待对方确认'),
        form('agree',`<h4>我允许分享</h4><div class="pills">${scopes.map(k=>check('permissions',k,k==='原文'?'附文字原文':k,(p.mine??['日常','心情','想念']).includes(k))).join('')}</div>${note('只能选双方都允许的话题。取消勾选并保存会立即收紧，重新开启需双方同意。') }`,p.mine?'保存我的约定':'核对无误，确认约定'),
        menu('hours','我的收件时间','',hours(s)),
        row(p.paused?'':btn('pause','暂停投递','plain alert'),btn('unlink','解除配对','plain alert')))]
    case 'hours':{
      const w=s.window
      const zones=[...new Set([w.zone,'Asia/Shanghai','Asia/Tokyo','Asia/Hong_Kong','Asia/Singapore','Asia/Taipei','Europe/London','America/New_York','America/Los_Angeles','UTC',...Intl.supportedValuesOf('timeZone')])]
      const when=(k,label)=>field(label,k,w[k],5,'type="time" required')
      const range=(a,b,what)=>`<div class="range">${when(a,'<span class="sr">'+what+'起始</span>')}至${when(b,'<span class="sr">'+what+'结束</span>')}</div>`
      return ['我的收件时间',form('hours',brief('按我的当地时间收信，设置仅自己可见。')+
        `<label class="inlineField">收件时区<select name="zone">${options(zones,w.zone)}</select>${icon('chev',18)}</label>
        <section><h4>可收件时段</h4>${range('start','end','收件')}</section>
        <section><label class="toggle">免打扰<input type="checkbox" role="switch" name="quiet" ${w.quiet?'checked':''}></label>${range('from','to','免打扰')}</section>`+
        note('支持跨午夜。起止相同代表全天。全天免打扰时暂停收件。未送达的信排队满 48 小时会失效。'),'保存时间')]}
    case 'clock':{
      if(!s.demo||!p)return ['无法快进',note('仅限已配对的试玩账号')]
      const now=live(s),later=now+35*60000
      const moment=(label,t)=>`<div><small>${label}</small><strong>${date(t,s)}</strong><small>${date(t,s,'day')}</small></div>`
      return ['推进试玩时间',`<div class="clockSpan">
        ${moment('当前',now)}${thread}${moment('快进后',later)}
      </div>
      ${note('只改变这对虚构账号的时钟。')}
      ${btn('advance:35','快进 <span class="duration">35 分钟</span>','primary','fast','aria-label="快进 35 分钟，到 '+date(later,s,true)+'"')}
      ${[[10,'10 分钟'],[60,'1 小时'],[1440,'24 小时'],[2880,'48 小时']].map(([n,t])=>menu('advance:'+n,'<span class="duration">＋ '+t+'</span>','',date(now+n*60000,s,true))).join('')}`]
    }
    case 'choose':
    case 'attach':
      if(!linked(s))return sheetContent('pair','',s)
      if(r.blocked)return sheetContent(r.blocked,'',s)
      if(mode==='attach'&&!p.allowed.includes('原文'))return ['未允许附原文',only]
      return ['',choices(s,mode==='attach')]
    case 'delay':return ['投递时间',form('delay',`<h3>最早什么时候送出？</h3>${note('还会遵守对方的收件设置，可能更晚送达。')}
      <div class="choices">${steps.map(([n,label])=>`<label class="check">${label}<input type="radio" name="minutes" value="${n}"></label>`).join('')}</div>
      ${brief('确认满 48 小时仍未送达，信件会失效。','clock')}`,'使用这个时间')]
    case 'edit':{
      const original=d.parent&&by(s.mail,d.parent)
      if(d.parent&&!original)return ['来信不可用',note('请返回收件箱重新打开。')]
      return ['',editPage(s,d,original)]
    }
    case 'preview':
      if(!d.revision||!steps.some(([n])=>n===(d.delay||0)))return sheetContent('stale',id,s)
      return ['',proofPage(s,d)]
    case 'cancel':return ['取消发送',`<h3>要取消发给${peer}的信吗？</h3>${note('只能在送达前取消。')}${letter(m,s)}
      <div class="submitRow vertical">${btn('close','保留投递','primary')}${btn('stopSend:'+id,'确认取消发送','danger')}</div>`]
    case 'drafts':
      return ['未发送的草稿',stack(only,...(s.drafts.length?s.drafts.map(x=>menu('edit:'+x.id,x.parent?'回信':'近况卡','edit',x.lines[0]?.slice(0,13)||'未填写')):[note('还没有草稿。')]))]
    case 'feedback':
      return ['那次，后来聊过吗？',form('feedback',stack(only,note('收到卡片后的 48 小时内，你们是否在其他地方直接聊过这件事？在卡下回复不算。'),
        `<label>实际沟通${select('direct',[['skip','暂不回答'],['yes','聊过'],['no','没有']])}</label>`,
        `<label>我觉得自己被理解了（可选）${select('score',[[0,'暂不评分'],[1,'1 · 完全没有'],[2,'2'],[3,'3'],[4,'4'],[5,'5 · 非常认同']])}</label>`),'记录反馈')]
    case 'archive':return ['对话记录',stack(only,btn('fresh','开启新对话','primary','plus'),note('新对话不会带入旧句子。当前近况草稿将清除，已确认的投递仍有效。'),
      ...s.rooms.slice().reverse().map(room=>menu('room:'+room.id,esc(room.turns[0]?.parts[0]?.text.slice(0,15)||'空白对话'),'chat',room===r?'当前':room.turns.length+' 轮')))]
    case 'room':{
      const old=by(s.rooms,id)
      return ['对话详情',stack(only,history(old,s,old!==r),btn('deleteRoom:'+id,'删除这段对话','plain alert'))]}
    case 'turn':return ['记忆与分享范围',stack(note('「别记」会禁止保存为记忆。「不分享」会取消关联待发内容。两者互不影响。'),
      ...t.parts.map(x=>{
        const remembered=s.memories.find(a=>a.part===x.id)
        return `<div class="item"><p>${x.role==='assistant'?'助手 · ':''}${esc(x.text)}</p>
        ${row(x.role==='assistant'?'':x.forget?'<small>已排除记忆</small>':remembered?btn('mem:'+remembered.id,'查看记忆'):btn('remember:'+x.id,'记住这句','soft','book')+btn('forgetPart:'+x.id,'别记','plain'),
        x.hide?'<small>仅限私聊</small>':x.role==='assistant'?btn('hide:'+x.id,'不分享','plain','lock'):btn('manage','排除部分内容','plain','lock'))}</div>`
      }))]
    case 'memory':return ['我的记忆',stack(brief('只有你可以看、改或删除。不会用于整理近况。'),
      btn('preference','告诉我怎样安慰你','soft','help'),
      ...s.memories.map(x=>menu('mem:'+x.id,esc(x.text.slice(0,20)),'book',x.kind)),
      `<h4>本次对话 · 待你确认</h4>${note('仅列出候选，未经确认不会记住。敏感内容默认不列出。')}`,
      ...parts(s).filter(x=>x.role==='me'&&!x.forget&&!x.secret&&!s.memories.some(m=>m.part===x.id)).map(x=>menu('remember:'+x.id,esc(x.text.slice(0,23)),'plus',x.kind)))]
    case 'mem':return ['查看记忆',stack(`<small>${mem.kind}　·　${mem.confidence} ${mem.sensitive?'　·　敏感，不引用':''}</small>`,form('editMemory',field('记忆内容','text',mem.text),'保存修改'),
      `<details open><summary>来源 · ${mem.manual?'自己填写':mem.fromMail?'我保存的来信':'我的私聊'}</summary><blockquote>${esc(mem.quote)}</blockquote>${mem.room?btn('room:'+mem.room,'查看来源对话','plain'):''}</details>`,
      mem.accurate===undefined?row('引用准确吗？',btn('correct:'+id,'准确'),btn('incorrect:'+id,'不准确')):note('已评价 · '+(mem.accurate?'准确':'不准确')),
      btn('forget:'+id,'忘了这个','plain alert'))]
    case 'remember':
    case 'saveMail':{
      const part=by(parts(s),id)
      const text=part?.text??m.lines.join(' ')
      return ['确认存入记忆',form(mode,stack(only,`<blockquote>${esc(text)}</blockquote>`,field('希望记住的内容','text',text.slice(0,180)),
        note('确认后保留这段来源。敏感记忆不会主动引用，解绑后仍保留你主动存的记忆。')),'确认记住')]}
    case 'preference':return ['你喜欢怎样被安慰？',form('preference',stack(only,note('难过时，你想先被倾听，还是一起想办法？也可以告诉我哪些话你不喜欢。'),
      field('安慰偏好','text','',180,'placeholder="比如，先听我说完，再问我要不要建议" required')),'记住我的偏好')]
    case 'propose':return [item?'提议修改':'提出新约定',form('propose',stack(brief('提交后对方可见，双方确认才生效。','list'),
      item?note('确认前保留原约定')+listValue(item.value):'',
      field('我们约好','value',item?.value?.text,120,'required'),
      field('日期<small>选填</small>','date',item?.value?.date,10,'type="date"')),'提交提议',btn('close','返回','outline'))]
    case 'alarm':return ['只提醒我',stack(listValue(item.value),note('到时间后在共同清单显示，离线时下次打开可见。'),
      btn('remind:10','10 分钟后'),btn('remind:60','1 小时后'),btn('remind:1440','明天此时'),btn('remind:0','清除提醒','plain'))]
    case 'help':
    case 'helpInfo':return ['需要帮助时',stack(mode==='help'?brief('这次分享和代拟已停止，未通知伴侣。'):'',riskLink,note('本机规则可能误判。可以关闭提示继续私聊，或另开新对话，当前内容不会被转发。'),btn('close','回到应用','outline'))]
    case 'calm':return ['给自己留一段话',form('privateNote',stack(brief('这里只保存私稿，没有分享入口。'),
      `<textarea name="text" rows="5" maxlength="800" aria-label="私稿">${esc(r.note??'我想先停一停，等心情平复了再好好说。')}</textarea>`),'保存在私聊里')]
    case 'erase':return ['删除我的全部数据',form('erase',stack(privateSite?note('删除后激活码不能复用。'):'',note('账号、私聊、记忆、共享卡片和清单会被清除。所有登录会话失效，无法恢复。对方主动保存的个人记忆不受影响。'),pass()),'永久删除',btn('close','返回','outline'),true)]
    case 'leave':return ['退出'+(s.demo?'双人试玩':'登录'),
      `<h3>${s.demo?'要离开小满和阿川吗？':'要退出当前账号吗？'}</h3>${note(s.demo?'下次试玩会创建一对新的虚构账号。<br>请不要在试玩中填写真实信息。':'本标签页的登录将结束。')}
      <div class="submitRow vertical">${btn('close',s.demo?'继续试玩':'继续使用','primary')}${btn('logout','确认退出','danger')}</div>`]
    default:{
      const a={
        pause:['暂停投递','双方待发内容立即失效。已送达内容保留，恢复需要双方同意。'],
        unlink:['解除配对','共享卡片、草稿、提议和提醒将被清除，旧邀请码作废。各自的私聊和主动保存的记忆保留。此操作无法恢复。'],
        deleteRoom:['删除对话','同时删除相关记忆、草稿和待发副本。已送达的信件仍会保留。'],
        forget:['忘掉记忆','删除后不再引用，原私聊仍保留。'],
        abandon:['放弃草稿','这封草稿会删除，对方不会收到任何内容。']
      }[mode]
      if(!a)throw Error('内容已变更，请重新打开')
      return [a[0],stack(note(a[1]),row(btn('close','返回','outline'),btn('sure:'+mode,'确认'+a[0],'danger')))]
    }
  }
}
export function sheetHtml(mode,id,s) {
  const [title,content]=sheetContent(mode,id,s)
  if(!title)return content
  const back=mode==='edit'&&by(s.drafts,id)?.parent?'close':mode==='edit'?'redo:'+id:'close'
  return `<header class="sheetHead">${tool(back,'返回','back')}<h2 id="sheetTitle" tabindex="-1">${title}</h2>${tool('close','关闭','close')}</header>
    <div class="sheetBody">${content}<div class="error" role="alert"></div></div>`
}
