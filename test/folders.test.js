import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Folders,documents,absolute} from '../lib/folders.js'
for(const [platform,home,result] of [
  ['darwin','/Users/a','/Users/a/Documents'],
  ['linux','/home/a','/media/data/Документы'],
  ['win32','C:\\Users\\a','D:\\OneDrive\\Documents']
])test(platform+' Documents',async()=>{
  assert.equal(await documents(platform,home,async()=>({stdout:result+'\r\n'})),result)
})
test('No relative paths or drive-relative Windows paths',()=>{
  for(const path of ['test','C:Files','\\temp','C:\\'])assert.throws(()=>absolute(path,'C:\\Users\\a','win32'))
})
test('New location persists, old chats stay in place, reset restores default',async t=>{
  const home=await mkdtemp(join(tmpdir(),'dsh-folder-'))
  t.after(()=>rm(home,{recursive:true,force:true}))
  const docs=join(home,'Documents')
  const fresh=()=>new Folders(home,join(home,'settings'),async()=>docs)
  const host={create:async path=>({created:true,workspace:{workspaceId:path}})}
  const run=(op,args={})=>fresh().run({op,...args},host)
  const {wid}=await run('create',{id:'a'.repeat(32)})
  assert(wid.includes('DeepSeek Chats'))
  await run('configure',{folder:'~/Other'})
  assert.equal((await run('settings')).folder,join(home,'Other'))
  const next=await run('create',{id:'b'.repeat(32)})
  assert(next.wid.includes('Other'))
  assert((await stat(wid)).isDirectory())
  await assert.rejects(run('configure',{folder:'relative'}))
  assert.equal((await run('settings')).folder,join(home,'Other'))
  assert.equal((await run('configure',{folder:''})).folder,join(docs,'DeepSeek Chats'))
})
