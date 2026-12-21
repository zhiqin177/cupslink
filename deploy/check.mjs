// The acceptance run uses an ephemeral pair and isolated port. It cannot
// consume either real activation code or write to the production database.
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync,copyFileSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {runtime} from '../lib/http.mjs'
import {digest,id} from '../lib/storage.mjs'
import {service} from '../lib/service.mjs'

export async function check(){
  const path=mkdtempSync(join(tmpdir(),'cup-private-'))
  const codes=[id(),id()], slots=codes.map(digest)
  let now=Date.now()
  const app=runtime({path,port:0,site:{slots},now:()=>now})
  await new Promise(resolve=>app.start(resolve))
  const origin='http://127.0.0.1:'+app.server.address().port
  const headers=token=>({Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+token})
  const api=async(op,body={},token='',status=200)=>{
    const reply=await fetch(origin+'/api/'+op,{method:'POST',headers:headers(token),body:JSON.stringify(body)})
    assert.equal(reply.status,status,op+' HTTP '+reply.status)
    return reply.status===204?null:reply.json()
  }
  const creds=codes.map((activation,i)=>({activation,login:id(),name:'虚构'+i,password:id()}))
  try {
    assert.match(await (await fetch(origin)).text(),/data-private="true"/)
    for(const route of ['/trial','/monitor','/.local/local.key','/control'])assert.equal((await fetch(origin+route)).status,404)
    for(const op of ['demo','register'])await api(op,creds[0],'',404)
    await api('activate',{...creds[0],activation:id()},'',403)
    await api('activate',{...creds[0],password:id().slice(0,5)},'',400)
    const a=(await api('activate',creds[0])).tokens[0]
    await api('activate',{...creds[0],login:id()},'',403)
    const b=(await api('activate',creds[1])).tokens[0]
    const read=(t,cursor='')=>api('state',{cursor},t)
    const one=await read(a)
    await api('state',{cursor:one.cursor},'',401)
    await api('state',{cursor:one.cursor},a,204)
    assert.equal((await read(b,one.cursor)).state.name,creds[1].name)
    const code=(await api('invite',{},a)).state.invite.code
    const bond=(await api('join',{code},b)).state.pair.id
    for(const who of [a,b]){
      const {state}=await read(who)
      await api('agree',{bond,permissions:['日常','心情'],version:state.pair.version},who)
    }
    const room=(await read(a)).state.rooms[0].id
    const before=await read(b)
    const sample='本来以为今天能见面，结果他又改期了。我只想有人听我说。'
    await api('chat',{room,text:sample},a)
    await api('state',{cursor:before.cursor},b,204)
    const draft=(await api('draft',{room,bond,manual:true,topic:'日常'},a)).draft
    const lines=['周末一起去河边散步吧。']
    const rev=(await api('preview',{id:draft,bond,lines,delay:10},a)).state.drafts[0].revision
    await api('confirm',{id:draft,bond,revision:rev},a)
    const hold=await read(b,before.cursor)
    assert.deepEqual(hold.state.mail,[])
    now+=11*60000
    app.tick()
    const got=await read(b,hold.cursor)
    assert.deepEqual(got.state.mail[0].lines,lines)
    assert.ok(!JSON.stringify(got).includes(sample))
    const old=await read(a)
    await api('pause',{bond},b)
    assert.equal((await read(a,old.cursor)).state.pair.paused,true)
    const save=join(path,'snapshots'),dst=join(path,'restore'),key=join(path,'backup.key')
    mkdirSync(save);mkdirSync(dst);writeFileSync(key,randomBytes(32))
    const cmd=(...args)=>execFileSync(process.execPath,[join(import.meta.dirname,'backup.mjs'),...args,key],{stdio:'pipe'})
    cmd('save',join(path,'cups.sqlite'),save)
    const file=join(save,readdirSync(save)[0]),other=join(dst,'cups.sqlite')
    cmd('restore',file,other)
    assert.throws(()=>cmd('restore',file,other))
    const bytes=readFileSync(file)
    bytes[25]^=1;writeFileSync(file,bytes)
    assert.throws(()=>cmd('restore',file,join(dst,'damaged.sqlite')))
    copyFileSync(join(path,'local.key'),join(dst,'local.key'))
    const copy=service({path:dst,slots})
    try{
      assert.throws(()=>copy.request('state',{},a),{status:401})
      const token=copy.request('login',creds[1]).tokens[0]
      assert.deepEqual(copy.request('state',{},token).state.mail[0].lines,lines)
      assert.throws(()=>copy.request('activate',creds[0]),{status:403})
    } finally {copy.close()}
    await api('logout',{},a)
    await api('state',{cursor:old.cursor},a,401)
    console.log('OK: private seats, cursor, isolation, timed delivery, pause, encrypted recovery, tamper rejection and logout')
  } finally {
    await new Promise(resolve=>{app.server.close(resolve);app.server.closeAllConnections()})
    rmSync(path,{recursive:true,force:true})
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await check()
