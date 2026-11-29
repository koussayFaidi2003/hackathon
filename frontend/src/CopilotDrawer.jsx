import {useEffect,useRef,useState} from 'react'

export default function CopilotDrawer({open,onClose,initialPrompt,onClearPrompt}){
  const [msgs,setMsgs]=useState([
    {role:'assistant',text:"Bonjour, je suis Dalila Copilote. Posez-moi une question sur un marché, un délai (J120, art. 50/58) ou demandez-moi un projet de courrier."}
  ])
  const [q,setQ]=useState('')
  const [busy,setBusy]=useState(false)
  const endRef=useRef(null)

  const send=async text=>{
    const msg=(text??q).trim()
    if(!msg||busy)return
    setQ('')
    setMsgs(p=>[...p,{role:'user',text:msg}])
    setBusy(true)
    try{
      const res=await (await fetch('/api/chat',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({session_id:'dashboard-copilot',message:msg})
      })).json()
      setMsgs(p=>[...p,{role:'assistant',text:res.answer||'…',sources:res.sources||[]}])
    }catch{
      setMsgs(p=>[...p,{role:'assistant',text:'⚠️ Impossible de joindre /api/chat.'}])
    }
    setBusy(false)
  }

  useEffect(()=>{
    if(open&&initialPrompt){
      send(initialPrompt)
      onClearPrompt?.()
    }
  },[open,initialPrompt])

  useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'})},[msgs,busy])

  if(!open)return null

  return <div className="drawer-backdrop no-print" onClick={onClose}>
    <aside className="copilot-drawer" onClick={e=>e.stopPropagation()}>
      <div className="copilot-head">
        <div>
          <h3>🤖 Dalila Copilote IA</h3>
          <small className="mut">Assistant contextuel · Projets à valider</small>
        </div>
        <button type="button" className="x-btn" onClick={onClose}>✕</button>
      </div>

      <div className="copilot-msgs">
        {msgs.map((m,i)=><div key={i} className={'cmsg '+m.role}>
          <div className="cmsg-bubble" dir="auto">{m.text}</div>
          {m.sources?.length>0&&<small className="cmsg-src">Sources : {m.sources.join(' · ')}</small>}
        </div>)}
        {busy&&<div className="cmsg assistant"><div className="cmsg-bubble mut">Analyse en cours…</div></div>}
        <div ref={endRef}/>
      </div>

      <form className="copilot-form" onSubmit={e=>{e.preventDefault();send()}}>
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Demander à Dalila (FR / AR / EN)…"/>
        <button type="submit" className="btn" disabled={busy}>Envoyer</button>
      </form>
    </aside>
  </div>
}
