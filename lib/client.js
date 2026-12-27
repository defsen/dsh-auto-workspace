window.__ModuleLoader__.load({id:'dsh-auto-workspace',factory:require=>{
  const React=require('react')
  const prefix='auto-workspace.v1.'
  const pending=prefix+'request'
  const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  function emptyDraft(sid){
    if(localStorage.getItem('dsh.composer-draft-attachments-unloaded.'+sid))return false
    const raw=localStorage.getItem('dsh.conversation.'+sid)
    if(raw===null)return true
    const draft=JSON.parse(raw)?.draft
    return draft==='' || (draft?.text==='' && Object.keys(draft).every(k=>
      k==='text'||(['quotes','references','attachments'].includes(k)&&Array.isArray(draft[k])&&!draft[k].length)))
  }

  function apply(ctx){
    let stopped=false, busy=false, checking=false
    const sessions=ctx.sessions, workspaces=ctx.workspaces
    async function rpc(command){
      const res=await ctx.connection.rpc.call('/api','autoWorkspace/run',
        {args:{request:JSON.stringify(command)}},AbortSignal.timeout(15000))
      if(!res.ok) throw Error(res.error?.message||'Connection error')
      return JSON.parse(res.value)
    }
    const remember=(id,sid)=>localStorage.setItem(prefix+id,sid)
    async function open(){
      if(busy)return
      busy=true
      try{
        const id=sessionStorage.getItem(pending)||token()
        sessionStorage.setItem(pending,id)
        const {wid,sid}=await rpc({op:'create',id})
        if(!wid){sessionStorage.removeItem(pending);throw Error('Retry session creation')}
        let w
        for(let i=0;i<100&&!stopped;i++){
          w=workspaces.list.getSnapshot().items.find(item=>item.workspaceId===wid)
          if(w)break
          await wait(100)
        }
        if(!w||stopped)throw Error('Workspace unavailable')
        let selected=sid
        if(sid)ctx.uiWorkspace.openSession(sid)
        else await ctx.uiWorkspace.openWorkspace(wid,s=>{selected=s})
        if(!selected)throw Error('Navigation cancelled')
        remember(id,selected)
        sessionStorage.removeItem(pending)
        await rpc({op:'bind',id,sid:selected})
      }finally{busy=false}
    }
    // Require two inactive observations. Never treat a lost transport as a close.
    const inactive=new Set()
    async function sweep(){
      if(stopped||busy||checking)return
      checking=true
      try{
        for(const key of Object.keys(localStorage)){
          if(!key.startsWith(prefix))continue
          const id=key.slice(prefix.length),sid=localStorage.getItem(key)
          if(!sid||!/^[a-f0-9]{32}$/.test(id))continue
          const list=sessions.list.getSnapshot()
          const item=list.byId[sid]
          if(list.phase!=='ready'||workspaces.list.getSnapshot().phase!=='ready'||!item)continue
          if(item.blank===false){localStorage.removeItem(key);inactive.delete(id);continue}
          const retained=sessions.retainInfo(sid).getSnapshot().retainedBy
          const occupied=Object.values(retained).some(n=>n>0) || !!item.running
          if(item.blank!==true||occupied||!emptyDraft(sid)){
            inactive.delete(id);continue
          }
          if(!inactive.has(id)){
            const bound=await rpc({op:'bind',id,sid})
            if(bound.done)localStorage.removeItem(key)
            if(bound.bound)inactive.add(id)
            continue
          }
          if(stopped||busy)return
          const result=await rpc({op:'release',id,sid,empty:true})
          if(result.done){localStorage.removeItem(key);inactive.delete(id)}
        }
      }catch(error){console.warn('Auto Workspace: cleanup deferred',error)}
      finally{checking=false}
    }
    ctx.effect(()=>{
      const timer=setInterval(sweep,5000)
      window.addEventListener('online',sweep)
      return ()=>{stopped=true;clearInterval(timer);window.removeEventListener('online',sweep)}
    },'Auto Workspace: cleanup')
    const locale='autoWorkspace'
    const dict=(label,busy,error)=>({label,busy,error})
    ctx.effect(()=>ctx.locale.register(locale,{
      en:dict('New Session in New Folder','Creating…','Could not open session. Retry or select a folder.'),
      ru:dict('Новая сессия в новой папке','Создание…','Не удалось открыть сессию. Повторите попытку или выберите папку.'),
      zh:dict('在新文件夹中新建会话','正在创建…','无法打开会话。请重试或选择文件夹。'),
      ja:dict('新規フォルダーで新規セッション','作成中…','セッションを開けません。再試行するか、フォルダーを選択してください。'),
      es:dict('Nueva sesión en carpeta nueva','Creando…','No se pudo abrir la sesión. Vuelve a intentarlo o elige una carpeta.'),
      fr:dict('Nouvelle session dans un nouveau dossier','Création…','Impossible d’ouvrir la session. Réessayez ou choisissez un dossier.'),
      de:dict('Neue Sitzung in neuem Ordner','Erstellen…','Sitzung konnte nicht geöffnet werden. Erneut versuchen oder Ordner auswählen.'),
      pt:dict('Nova sessão em nova pasta','Criando…','Não foi possível abrir a sessão. Tente novamente ou escolha uma pasta.')
    }),'Auto Workspace: locale')
    const h=React.createElement
    const text=(folderTitle,help,browse,reset,save,saved,failed)=>({folderTitle,help,browse,reset,save,saved,failed})
    ctx.effect(()=>ctx.locale.register('autoWorkspaceSettings',{
      en:text('New session folder','Each new session gets a subfolder here on the host. Existing sessions stay where they are.','Browse…','Use default','Save','Saved','Check the absolute path and write permissions.'),
      ru:text('Папка для новых сессий','На компьютере с Harness здесь создаётся отдельная папка для каждой новой сессии. Старые папки остаются на месте.','Выбрать…','По умолчанию','Сохранить','Сохранено','Проверьте полный путь и права на запись.'),
      zh:text('新会话文件夹','在主机上为每个新会话创建子文件夹。现有会话不移动。','浏览…','恢复默认','保存','已保存','请检查绝对路径和写入权限。'),
      ja:text('新規セッションのフォルダー','ホスト上でセッションごとにサブフォルダーを作成します。既存のフォルダーは移動しません。','参照…','既定値','保存','保存済み','絶対パスと書き込み権限を確認してください。'),
      de:text('Ordner für neue Sitzungen','Für jede neue Sitzung wird hier auf dem Host ein Unterordner erstellt. Bisherige Ordner bleiben erhalten.','Auswählen…','Standard','Speichern','Gespeichert','Absoluten Pfad und Schreibrechte prüfen.'),
      es:text('Carpeta de sesiones nuevas','Cada sesión nueva tendrá una subcarpeta en el servidor. Las anteriores no se moverán.','Examinar…','Predeterminada','Guardar','Guardado','Comprueba la ruta absoluta y los permisos de escritura.'),
      fr:text('Dossier des nouvelles sessions','Chaque nouvelle session crée un sous-dossier sur l’hôte. Les dossiers existants restent en place.','Parcourir…','Par défaut','Enregistrer','Enregistré','Vérifiez le chemin absolu et les droits en écriture.'),
      pt:text('Pasta de novas sessões','Cada nova sessão terá uma subpasta no servidor. As anteriores não serão movidas.','Escolher…','Padrão','Salvar','Salvo','Verifique o caminho absoluto e a permissão de escrita.')
    }),'Auto Workspace: settings translations')
    function Settings({t}){
      const [data,setData]=React.useState(null)
      const [value,setValue]=React.useState('')
      const [status,setStatus]=React.useState('')
      const [listing,show]=React.useState(null)
      React.useEffect(()=>{
        let live=true
        rpc({op:'settings'}).then(d=>{if(live){setData(d);setValue(d.folder)}},()=>{if(live)setStatus('failed')})
        return ()=>{live=false}
      },[])
      const edit=path=>{setValue(path);setStatus('')}
      const save=async()=>{
        setStatus('busy')
        try{
          const d=await rpc({op:'configure',folder:value.trim()===data.fallback?'':value})
          setData(d);setValue(d.folder);setStatus('saved')
        }catch{setStatus('failed')}
      }
      const list=async path=>{
        try{show(await ctx.uiWorkspace.listDirectory(path));setStatus('')}
        catch{setStatus('failed')}
      }
      const browse=async()=>{
        try{const dir=await ctx.uiWorkspace.pickDirectory();if(dir)edit(dir)}
        catch{await list(undefined)}
      }
      const disabled=!data||status==='busy'
      const border='1px solid var(--dsw-alias-border-l3)'
      const action=(key,fn,primary=false)=>h('button',{type:'button',onClick:fn,disabled,
        style:{padding:'7px 14px',border,borderRadius:9,fontSize:13,cursor:'pointer',
          background:primary?'var(--dsw-alias-label-primary)':'var(--dsw-alias-button-elevated-fill)',
          color:primary?'var(--dsw-alias-button-elevated-fill)':'inherit'}},t(key))
      return h('section',{style:{display:'grid',gap:10,padding:'16px 0',minWidth:0}},
        h('strong',null,t('folderTitle')),
        h('span',{style:{fontSize:13,opacity:0.76}},t('help')),
        h('input',{'aria-label':t('folderTitle'),value,disabled,placeholder:data?.fallback,
          spellCheck:false,onChange:e=>edit(e.target.value),
          style:{width:'100%',boxSizing:'border-box',background:'transparent',color:'inherit',border,borderRadius:9,padding:'10px 12px',fontSize:14}}),
        h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}},
          action('browse',browse),action('reset',()=>edit(data.fallback)),
          h('span',{role:'status',style:{flex:1,fontSize:13}},status==='busy'?'…':status?t(status):''),
          action('save',save,true)),
        listing&&h('div',{style:{maxHeight:220,overflow:'auto',display:'grid',gap:4}},
          h('strong',null,listing.path),
          action('folderTitle',()=>{edit(listing.path);show(null)},true),
          ...[...listing.crumbs.slice(0,-1),...listing.entries.filter(e=>!e.hidden)].map(e=>
            h('button',{key:e.path,type:'button',style:{color:'inherit',cursor:'pointer',textAlign:'left',padding:6},onClick:()=>list(e.path)},e.name))))
    }
    ctx.slots.inject('plugins.bundle.config',()=>ctx.slots.register({
      name:'plugins.bundle.config',key:'dsh-auto-workspace',locale:'autoWorkspaceSettings'
    },Settings))
    function Button({wide,children,t}){
      const [loading,set]=React.useState(false)
      const [error,warn]=React.useState(false)
      const label=t(loading?'busy':'label')
      const icon=h('svg',{width:wide?15:18,height:wide?15:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,style:{flex:'none'}},
        h('path',{d:'M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7ZM12 10v6m-3-3h6'}))
      return h('div',{style:{display:'flex',flexDirection:'column',alignItems:'stretch',width:'100%',minWidth:0,gap:6}},
        h('div',{style:{display:'flex',minWidth:0}},children),
        h('button',{
          type:'button',disabled:loading,title:error?t('error'):label,'aria-label':label,
          style:{display:'flex',alignItems:'center',justifyContent:'center',gap:6,minHeight:38,
            padding:wide?'7px 10px':'7px 0',border:'0.5px solid var(--dsw-alias-border-l3)',
            background:'var(--dsw-alias-button-elevated-fill)',color:'var(--dsw-alias-label-primary)',
            borderRadius:'var(--dsw-radius-md)',fontSize:14,fontWeight:500,lineHeight:'20px',
            fontFamily:'inherit',cursor:loading?'wait':'pointer'},
          onMouseEnter:e=>{e.currentTarget.style.background='var(--dsw-alias-button-floating-hover)'},
          onMouseLeave:e=>{e.currentTarget.style.background='var(--dsw-alias-button-elevated-fill)'},
          onClick:async()=>{
            set(true);warn(false)
            try{await open()}catch(e){warn(true);console.warn('Auto Workspace',e)}
            finally{set(false)}
          }
        },icon,wide?label:null),
        error&&wide?h('small',{role:'alert'},t('error')):null)
    }
    ctx.slots.inject('sidebar.session.action',()=>ctx.slots.register({
      name:'sidebar.session.action',id:'auto-workspace',order:10,locale
    },Button))
  }
  return {inject:['connection','sessions','workspaces','uiWorkspace','slots','locale'],apply}
}})
