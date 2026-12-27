import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {homedir} from 'node:os'
import {join,posix,win32,resolve,isAbsolute} from 'node:path'
import {readFile,mkdir,rename,writeFile,realpath,access,constants} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {directory,Store} from './storage.js'

const execute=promisify(execFile)
const cmds={
  darwin:['/usr/bin/osascript','-e','POSIX path of (path to documents folder from user domain without folder creation)'],
  win32:['powershell.exe','-NoProfile','-NonInteractive','-Command',
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Environment]::GetFolderPath("MyDocuments","DoNotVerify")'],
  linux:['xdg-user-dir','DOCUMENTS']
}
export function absolute(input,home,platform){
  const paths=platform==='win32'?win32:posix
  if(input.startsWith('~/')||(platform==='win32'&&input.startsWith('~\\')))input=paths.join(home,input.slice(2))
  if(!paths.isAbsolute(input)||input.includes('\0')||paths.parse(input).root.length===1&&platform==='win32')throw Error('Use an absolute host directory')
  const result=paths.resolve(input)
  if(result===paths.parse(result).root||result===paths.resolve(home))throw Error('Choose a dedicated subfolder')
  return result
}
export async function documents(platform=process.platform,home=homedir(),run=execute){
  const paths=platform==='win32'?win32:posix
  try{
    const [cmd,...args]=cmds[platform]
    const {stdout}=await run(cmd,args,{timeout:5000,windowsHide:true})
    return absolute(stdout.replace(/[\r\n]+$/,''),home,platform)
  }catch{
    if(platform==='linux'){
      try{
        const config=await readFile(join(process.env.XDG_CONFIG_HOME||join(home,'.config'),'user-dirs.dirs'),'utf8')
        const found=/^XDG_DOCUMENTS_DIR="([^"]+)"$/m.exec(config)
        if(found)return absolute(found[1].replace(/^\$HOME\//,home+'/'),home,platform)
      }catch{}
    }
    return paths.join(home,'Documents')
  }
}

export class Folders {
  constructor(home=homedir(),configRoot=process.env.DSH_HOME||join(home,'.dsh'),lookup=documents){
    this.home=home
    this.configRoot=resolve(configRoot)
    this.file=join(this.configRoot,'auto-workspace.json')
    this.lookup=lookup
  }
  async settings(){
    const fallback=join(await (this.docs??=this.lookup(process.platform,this.home)),'DeepSeek Chats')
    let custom=''
    try{custom=JSON.parse(await readFile(this.file,'utf8')).folder}
    catch(e){if(e.code!=='ENOENT')throw e}
    return {folder:custom?absolute(custom,this.home,process.platform):fallback,fallback,custom:!!custom}
  }
  async run(req,host){
    const current=await this.settings()
    if(req.op==='settings')return current
    if(req.op==='configure'){
      if(typeof req.folder!=='string')throw Error('Invalid folder')
      const folder=req.folder.trim()?absolute(req.folder.trim(),this.home,process.platform):''
      const root=folder||current.fallback
      await mkdir(root,{mode:0o700,recursive:true})
      const physical=await realpath(root)
      await directory(physical)
      await access(physical,constants.W_OK)
      await directory(join(physical,'.records'))
      await mkdir(this.configRoot,{mode:0o700,recursive:true})
      const tmp=this.file+'.'+randomUUID()
      await writeFile(tmp,JSON.stringify({folder}),{mode:0o600,flag:'wx'})
      await rename(tmp,this.file)
      return this.settings()
    }
    if(req.op==='create')await mkdir(current.folder,{mode:0o700,recursive:true})
    const root=await realpath(current.folder)
    return new Store(this.home,root).run(req,host)
  }
}
