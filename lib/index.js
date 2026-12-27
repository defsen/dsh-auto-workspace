import {Remote,TypertRemoteService} from '@deepseek-ai/dsh-typert-protocol'
import {Folders} from './folders.js'

const store=new Folders()
let queue=Promise.resolve()
export function adapter(ctx){
  const registry=ctx.workspaceRegistry
  return {
    create:path=>ctx.workspaceController.create({path}),
    remove:workspaceId=>ctx.workspaceController.delete({workspaceId}),
    bound(wid,path,sid){
      const w=registry.get(wid)
      return w?.sessionIds.length===1 && w.sessionIds[0]===sid &&
        registry.environments.mainDirectory(w.defaultEnvironmentId)===path
    },
    idle(sid){
      // Conservative version-specific check. Never guess when the gateway changes.
      const clients=ctx.typertGateway.remoteEventClients
      if(clients?.size!==1 || clients.values().next().value?.principal?.kind!=='owner') return false
      const agent=ctx.agents.get(sid)
      if(!agent) return false
      const state=ctx.agents.turnBoundaryOf(agent.session)
      return state.openTurnStartSeq===null && state.lastTurn===0
    }
  }
}

export default class AutoWorkspace extends TypertRemoteService {
  static inject=['typert','typertGateway','workspaceController','workspaceRegistry','agents']
  constructor(ctx){super(ctx,'autoWorkspace')}
  async run(request){
    if(this.ctx.invocation?.peer?.principal?.kind!=='owner') throw Error('Owner only')
    const req=JSON.parse(request)
    const host=adapter(this.ctx)
    const result=queue.then(()=>store.run(req,host))
    queue=result.catch(()=>{})
    return JSON.stringify(await result)
  }
}
// Attach the standard Remote method marker without a TypeScript build step.
Remote('run')(AutoWorkspace.prototype.run,{
  name:'run',kind:'method',addInitializer(fn){fn.call(Object.create(AutoWorkspace.prototype))}
})
