import {mkdir,lstat,realpath,readdir,rmdir,readFile,writeFile,rename} from 'node:fs/promises'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

export async function directory(path) {
  await mkdir(path,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST') throw e})
  const s=await lstat(path,{bigint:true})
  if(!s.isDirectory() || (process.getuid && (s.uid!==BigInt(process.getuid()) || (s.mode & 0o022n)!==0n)) || await realpath(path)!==path) throw Error('Unsafe directory')
  return [s.dev,s.ino,s.birthtimeNs].join('-')
}

export class Store {
  constructor(home,root){this.home=home;this.root=root}
  async run(req,host) {
    const {id,op,sid}=req
    if(typeof id!=='string'|| !/^[a-f0-9]{32}$/.test(id)) throw Error('Invalid request id')
    const root=this.root??join(await realpath(this.home),'DeepSeek Chats')
    await directory(root)
    const meta=join(root,'.records')
    await directory(meta)
    const file=join(meta,id+'.json')
    const save=async data=>{
      const tmp=file+'.'+randomUUID()
      await writeFile(tmp,JSON.stringify(data),{flag:'wx',mode:0o600})
      await rename(tmp,file)
    }
    let record
    try {record=JSON.parse(await readFile(file,'utf8'))}
    catch(e){if(e.code!=='ENOENT')throw e}
    if(!record && op==='create'){
      const stamp=new Date().toISOString().slice(0,19).replace('T','_').replaceAll(':','-')
      const name=stamp+'-'+id.slice(0,8)
      const path=join(root,name)
      await mkdir(path,{mode:0o700})
      record={name,identity:await directory(path)}
      await save(record)
    }
    if(!record || record.done) return {done:true}
    if(!/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/.test(record.name.slice(0,19)) || record.name.slice(19)!=='-'+id.slice(0,8)) throw Error('Invalid record')
    const path=join(root,record.name)
    const same=async()=>{
      const s=await lstat(path,{bigint:true})
      return s.isDirectory() && record.identity===[s.dev,s.ino,s.birthtimeNs].join('-') && await realpath(path)===path
    }
    if(!await same()) throw Error('Directory changed')
    if(op==='create'){
      if(!record.wid) {
        const created=await host.create(path)
        if(!created.created) throw Error('Already registered')
        record.wid=created.workspace.workspaceId
        await save(record)
      }
      return {wid:record.wid,sid:record.sid}
    }
    if(!record.wid || typeof sid!=='string'||!sid || (record.sid && record.sid!==sid)) throw Error('Invalid binding')
    const bound=()=>host.bound(record.wid,path,sid)
    if(!bound()) return {pending:true}
    if(op==='bind'){
      if(!record.sid) await save({...record,sid})
      return {bound:true}
    }
    if(op!=='release'||record.sid!==sid||req.empty!==true) throw Error('Missing clearance')
    if((await readdir(path)).length || !await same() || !bound() || !host.idle(sid)) return {pending:true}
    // No recursive removal. A concurrent file creation makes rmdir fail.
    await rmdir(path)
    try {await host.remove(record.wid)}
    catch(e){await mkdir(path,{mode:0o700}); throw e}
    await save({done:true})
    return {done:true}
  }
}
