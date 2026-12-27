import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile,rename,symlink,stat,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Store} from '../lib/storage.js'

async function setup(t){
  const home=await mkdtemp(join(tmpdir(),'auto-test-'))
  t.after(()=>rm(home,{recursive:true,force:true}))
  const store=new Store(home), paths=[]
  const host={
    async create(path){paths.push(path);return {created:true,workspace:{workspaceId:String(paths.length)}}},
    async remove(){host.removed=true},
    bound:(w,p,s)=>paths[w-1]===p&&s==='chat',
    idle:()=>true
  }
  const run=(op,args={})=>store.run({op,id:'a'.repeat(32),sid:'chat',empty:true,...args},host)
  await run('create')
  await run('bind')
  return {run,host,paths,path:paths[0],home}
}
test('Retrying a request keeps its folder and independent sessions stay separate',async t=>{
  const {run,paths}=await setup(t)
  assert.equal((await run('create')).sid,'chat')
  await run('create',{id:'b'.repeat(32)})
  assert.equal(paths.length,2)
  assert.notEqual(paths[0],paths[1])
})
test('Removing an empty folder is idempotent',async t=>{
  const {run,host,path}=await setup(t)
  assert.deepEqual(await run('release'),{done:true})
  await assert.rejects(stat(path),{code:'ENOENT'})
  assert(host.removed)
  assert.deepEqual(await run('create'),{done:true})
})
test('Hidden files prevent cleanup',async t=>{
  const {run,path,host}=await setup(t)
  await writeFile(join(path,'.keep'),'ok')
  assert((await run('release')).pending)
  assert.equal(await readFile(join(path,'.keep'),'utf8'),'ok')
  assert(!host.removed)
})
test('Changed bindings and busy sessions prevent cleanup',async t=>{
  const {run,host,path}=await setup(t)
  host.idle=()=>false
  assert((await run('release')).pending)
  host.idle=()=>true
  host.bound=()=>false
  assert((await run('release')).pending)
  assert((await stat(path)).isDirectory())
})
test('Reject invalid requests and mismatched sessions',async t=>{
  const {run,path}=await setup(t)
  await assert.rejects(run('release',{id:'../bad'}))
  await assert.rejects(run('release',{sid:'other'}))
  await assert.rejects(run('release',{empty:false}))
  assert((await stat(path)).isDirectory())
})
test('Reject a directory replaced with a symlink',async t=>{
  const {run,path,home}=await setup(t)
  const other=join(home,'other')
  await rename(path,other)
  await symlink(other,path,'dir')
  await assert.rejects(run('release'))
  assert((await stat(other)).isDirectory())
})
