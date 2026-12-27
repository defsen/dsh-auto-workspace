import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
const script=await readFile(new URL('../lib/client.js',import.meta.url),'utf8')
function storage(){
  const data=Object.create({
    getItem(k){return this[k]??null},
    setItem(k,v){this[k]=v},removeItem(k){delete this[k]}
  })
  return data
}
function setup(){
  let plugin,button,tick,online
  const localStorage=storage(),calls=[]
  const ui={active:true,online:true,blank:true}
  const React={createElement:(tag,props,...children)=>({tag,...props,children}),useState:x=>[x,()=>{}]}
  const window={__ModuleLoader__:{load:m=>{plugin=m.factory(()=>React)}},addEventListener:(name,fn)=>{online=fn}}
  runInNewContext(script,{crypto,window,AbortSignal,localStorage,sessionStorage:storage(),
    setInterval:f=>{tick=f},setTimeout,console:{warn(){}}})
  plugin.apply({
    locale:{register:(ns,d)=>{if(ns==="autoWorkspace")ui.dict=d;return ()=>{}}},
    slots:{inject:(slot,cb)=>{if(slot==='sidebar.session.action')cb()},register:(meta,fn)=>{
      ui.render=lang=>fn({wide:true,children:'native',t:k=>ui.dict[lang][k]})
      button=ui.render('en').children[1]
    }},
    connection:{rpc:{async call(channel,method,{args}){
      assert.equal(channel,'/api');assert.equal(method,'autoWorkspace/run')
      const data=JSON.parse(args.request)
      calls.push(data)
      if(!ui.online)throw Error('offline')
      return {ok:true,value:JSON.stringify({wid:'folder',bound:true,done:data.op==='release'})}
    }}},
    uiWorkspace:{async openWorkspace(id,cb){ui.opened=id;cb('chat')}},
    workspaces:{list:{getSnapshot:()=>({phase:'ready',items:[{workspaceId:'folder'}]})}},
    sessions:{list:{getSnapshot:()=>({phase:'ready',byId:{chat:{blank:ui.blank}}})},
      retainInfo:()=>({getSnapshot:()=>({retainedBy:{mainView:Number(ui.active),draft:Number(!!ui.draft)}})})},
    effect:f=>f()
  })
  return {calls,ui,button,tick,online,localStorage}
}
test('Preserve drafts and retry cleanup after reconnecting',async()=>{
  const {calls,ui,button,tick,online,localStorage}=setup()
  await button.onClick()
  assert.equal(ui.opened,'folder')
  await tick();await tick()
  ui.active=false
  ui.draft=true
  await tick();await tick()
  ui.draft=false
  localStorage.setItem('dsh.conversation.chat',JSON.stringify({draft:'unsent draft'}))
  await tick();await tick()
  assert.deepEqual(calls.map(x=>x.op),['create','bind'])
  localStorage.removeItem('dsh.conversation.chat')
  await tick()
  ui.online=false
  await tick()
  assert.equal(Object.keys(localStorage).length,1)
  ui.online=true
  await online()
  assert.equal(Object.keys(localStorage).length,0)
  assert.deepEqual(calls.slice(-2).map(x=>x.op),['release','release'])
})
test('Reuse the request ID after a failed attempt',async()=>{
  const {calls,ui,button}=setup()
  ui.online=false;await button.onClick()
  ui.online=true;await button.onClick()
  assert.equal(calls[0].id,calls[1].id)
})
test('Never request cleanup after the first message',async()=>{
  const {calls,ui,button,tick}=setup()
  await button.onClick()
  ui.active=false;ui.blank=false
  await tick();await tick()
  assert.deepEqual(calls.map(c=>c.op),['create','bind'])
})
test('Native action precedes translated button',()=>{
  const {ui}=setup()
  for(const lang of Object.keys(ui.dict)){
    const row=ui.render(lang)
    assert.equal(row.children[0].children[0],'native')
    assert.equal(row.children[1]['aria-label'],ui.dict[lang].label)
  }
  assert.equal(ui.dict.en.label,'New Session in New Folder')
  assert.equal(ui.dict.ru.label,'Новая сессия в новой папке')
})
