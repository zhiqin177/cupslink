import {DatabaseSync} from 'node:sqlite'
import {mkdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs'
import {randomBytes,createCipheriv,createDecipheriv,createHmac,createHash} from 'node:crypto'
import {join} from 'node:path'
import {settle} from './relay.mjs'

export const id=()=>randomBytes(16).toString('hex')
export const digest=t=>createHash('sha256').update(t).digest('hex')
export function openStore(path,invalidate=()=>{}) {
  mkdirSync(path,{recursive:true, mode:0o700})
  const keyFile=join(path,'local.key')
  const file=join(path,'cups.sqlite')
  if (!existsSync(file) && !existsSync(keyFile)) writeFileSync(keyFile,randomBytes(32),{flag:'wx',mode:0o600})
  const root=readFileSync(keyFile)
  if (root.length!==32) throw Error('本地密钥异常，已停止')
  const key=label=>createHmac('sha256',root).update(label).digest()
  const index=t=>key('index/'+t).toString('hex')
  function seal(label,serialized) {
    const iv=randomBytes(12)
    const cipher=createCipheriv('aes-256-gcm',key(label),iv)
    const text=Buffer.concat([cipher.update(serialized),cipher.final()])
    return Buffer.concat([iv,cipher.getAuthTag(),text])
  }
  function read(label,blob) {
    const cipher=createDecipheriv('aes-256-gcm',key(label),blob.slice(0,12))
    cipher.setAuthTag(blob.slice(12,28))
    return Buffer.concat([cipher.update(blob.slice(28)),cipher.final()]).toString('utf8')
  }
  const db=new DatabaseSync(file)
  db.exec(`PRAGMA secure_delete=ON; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS account(uid TEXT PRIMARY KEY, login TEXT UNIQUE, salt TEXT, hash BLOB, expires INTEGER, vault BLOB);
    CREATE TABLE IF NOT EXISTS session(token TEXT PRIMARY KEY, uid TEXT REFERENCES account ON DELETE CASCADE, expires INTEGER);
    CREATE TABLE IF NOT EXISTS invite(code TEXT PRIMARY KEY, uid TEXT UNIQUE REFERENCES account ON DELETE CASCADE, expires INTEGER);
    CREATE TABLE IF NOT EXISTS pair(bond TEXT PRIMARY KEY, wake INTEGER, expires INTEGER, envelope BLOB);
    CREATE INDEX IF NOT EXISTS scheduled ON pair(wake);`)
  const get=(sql,...params)=>db.prepare(sql).get(...params)
  const run=(sql,...params)=>db.prepare(sql).run(...params)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try { const out=fn(); db.exec('COMMIT'); return out }
    catch(err){ db.exec('ROLLBACK'); throw err }
  }
  const user=uid=>JSON.parse(read('private/'+uid,get('SELECT vault FROM account WHERE uid=?',uid).vault))
  const external=db.prepare('PRAGMA data_version')
  const dataVersion=()=>external.get().data_version
  const validSession=db.prepare('SELECT uid FROM session WHERE token=? AND expires>?')
  const session=(hash,now)=>validSession.get(hash,now)
  const save=u=>{
    invalidate(u.id)
    return run('UPDATE account SET vault=? WHERE uid=?',seal('private/'+u.id,JSON.stringify(u)),u.id)
  }
  const original=new WeakMap()
  function pair(bond){
    const {envelope,wake}=get('SELECT envelope,wake FROM pair WHERE bond=?',bond)
    const text=read('relay/'+bond,envelope)
    const p=JSON.parse(text)
    original.set(p,{text,wake})
    return p
  }
  function savePair(p,time) {
    const next=settle(p,p.time??time)
    const wake=p.time?null:next
    const prior=original.get(p),text=JSON.stringify(p)
    // An unchanged envelope can still need a new wake-up. Do not tell the
    // other account to reload just because this user edited a private note.
    if(prior?.text===text){
      if(prior.wake!==wake)run('UPDATE pair SET wake=? WHERE bond=?',wake,p.id)
    }else{
      p.people.forEach(uid=>invalidate(uid))
      run('INSERT OR REPLACE INTO pair VALUES (?,?,?,?)',p.id,wake,p.expires??null,seal('relay/'+p.id,text))
    }
    original.set(p,{text,wake})
  }
  function deliver(now) {
    const due=db.prepare('SELECT bond FROM pair WHERE wake<=?').all(now)
    for (const {bond} of due) transaction(()=>savePair(pair(bond),now))
  }
  function clean(now) {
    transaction(()=>{
      for(const table of ['session','invite','pair','account']) run('DELETE FROM '+table+' WHERE expires<=?',now)
    })
  }
  function check() {
    return get('PRAGMA quick_check(1)').quick_check==='ok'
  }
  return {transaction,get,run,index,user,save,pair,savePair,deliver,clean,check,dataVersion,session,close:()=>db.close()}
}
