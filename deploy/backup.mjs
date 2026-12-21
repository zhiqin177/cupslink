import {DatabaseSync,backup} from 'node:sqlite'
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {createReadStream,createWriteStream,mkdtempSync,readFileSync,openSync,readSync,closeSync,
  writeFileSync,appendFileSync,statSync,readdirSync,renameSync,rmSync,linkSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {pipeline} from 'node:stream/promises'
import assert from 'node:assert/strict'

// restore always creates a new file. It cannot replace a live database.
process.umask(0o077)
const [op,source,dest,keyPath]=process.argv.slice(2)
assert.ok(['save','restore'].includes(op))
const key=readFileSync(keyPath)
assert.equal(key.length,32)
const work=mkdtempSync(join(op==='save'?dest:dirname(dest),'.cups-copy-'))
const dbfile=join(work,'check.sqlite'),bundle=join(work,'new.bin')
const magic=Buffer.from('CUPS01')
function verify(file) {
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.equal(db.prepare('SELECT count(*) AS n FROM session').get().n,0)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  } finally{db.close()}
}
try {
  if(op==='save'){
    const db=new DatabaseSync(source,{readOnly:true})
    try{await backup(db,dbfile)}finally{db.close()}
    const copy=new DatabaseSync(dbfile)
    try{copy.exec('PRAGMA secure_delete=ON;DELETE FROM session;DELETE FROM invite;VACUUM')}finally{copy.close()}
    verify(dbfile)
    const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
    cipher.setAAD(magic)
    writeFileSync(bundle,Buffer.concat([magic,iv]),{flag:'wx'})
    await pipeline(createReadStream(dbfile),cipher,createWriteStream(bundle,{flags:'a'}))
    appendFileSync(bundle,cipher.getAuthTag())
    const name='cups-'+new Date().toISOString().replace(/\D/g,'')+'.enc'
    renameSync(bundle,join(dest,name))
    for(const item of readdirSync(dest))if(/^cups-\d{17}\.enc$/.test(item)){
      const file=join(dest,item)
      if(statSync(file).mtimeMs<Date.now()-7*86400000)rmSync(file)
    }
    console.log('Saved',name)
  } else {
    const size=statSync(source).size
    const fd=openSync(source,'r'),head=Buffer.alloc(18),tag=Buffer.alloc(16)
    try{
      assert.equal(readSync(fd,head,0,18,0),18)
      assert.equal(readSync(fd,tag,0,16,size-16),16)
    }finally{closeSync(fd)}
    assert.ok(head.subarray(0,6).equals(magic))
    const cipher=createDecipheriv('aes-256-gcm',key,head.subarray(6))
    cipher.setAAD(magic);cipher.setAuthTag(tag)
    await pipeline(createReadStream(source,{start:18,end:size-17}),cipher,createWriteStream(dbfile,{flags:'wx'}))
    verify(dbfile)
    linkSync(dbfile,dest)
    console.log('Restore passed authentication and integrity checks')
  }
} finally {key.fill(0);rmSync(work,{recursive:true,force:true})}
