import { z } from 'zod'
import { createTypertRemoteInfo } from '@deepseek-ai/dsh-typert-protocol/remote-info'
const pkg = 'dsh-auto-workspace'
const codec = name => ({
  mode:'strict', typeSymbol:pkg+'#autoWorkspace/run:'+name,
  create:()=>z.string().max(4096), jsonSchema:{type:'string',maxLength:4096}
})
const info = createTypertRemoteInfo({package:pkg,methods:{
  'autoWorkspace/run': {
    service:'autoWorkspace', description:'Manage a private chat directory',
    invocation:{kind:'direct'},
    parameters:[{name:'request',description:'Command',source:'json',codec:codec('request'),strictCodec:codec('request')}],
    result:codec('result'),sourceLocation:{file:'lib/index.js',line:1,column:1}
  }
}}, z)
export const TYPERT = {package:pkg,face:'host',schemas:[],model:{services:[],events:[],objects:[]},
  get invocations(){return info.descriptors}}
