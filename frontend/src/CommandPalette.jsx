import {useEffect,useMemo,useRef,useState} from 'react'

export default function CommandPalette({open,onClose,marches,actions}){
  const [q,setQ]=useState('')
  const inputRef=useRef(null)

  useEffect(()=>{
    if(open){setQ('');setTimeout(()=>inputRef.current?.focus(),20)}
  },[open])

  const filteredActions=useMemo(()=>{
    const s=q.trim().toLowerCase()
    if(!s)return actions
    return actions.filter(a=>(a.label+' '+(a.sub||'')).toLowerCase().includes(s))
  },[q,actions])

  const filteredMarches=useMemo(()=>{
    const s=q.trim().toLowerCase()
    if(!s)return marches.slice(0,5)
    return marches.filter(m=>(m.reference+' '+m.objet+' '+(m.societe||'')+' '+m.statut).toLowerCase().includes(s)).slice(0,8)
  },[q,marches])

  if(!open)return null

  return <div className="cmd-backdrop no-print" onClick={onClose}>
    <div className="cmd-box" onClick={e=>e.stopPropagation()}>
      <div className="cmd-input-wrap">
        <span>🔍</span>
        <input ref={inputRef} value={q} onChange={e=>setQ(e.target.value)}
          placeholder="Rechercher un marché, un gouvernorat, ou lancer une action…"
          onKeyDown={e=>{if(e.key==='Escape')onClose()}}/>
        <kbd>ESC</kbd>
      </div>

      <div className="cmd-results">
        {filteredActions.length>0&&<div className="cmd-sec">
          <span className="side-title">Actions rapides</span>
          {filteredActions.map(a=><button key={a.id} type="button" className="cmd-row"
            onClick={()=>{a.run();onClose()}}>
            <span>{a.icon}</span>
            <div><b>{a.label}</b>{a.sub&&<small>{a.sub}</small>}</div>
          </button>)}
        </div>}

        {filteredMarches.length>0&&<div className="cmd-sec">
          <span className="side-title">Marchés ({filteredMarches.length})</span>
          {filteredMarches.map(m=><div key={m.reference+m.date_ouverture} className="cmd-row market">
            <div className="cmd-m-info" onClick={()=>{actions.find(a=>a.id==='pick-market')?.run(m);onClose()}}>
              <b>{m.reference}</b>
              <small dir="auto">{m.objet}</small>
            </div>
            <button type="button" className="chip" onClick={()=>{actions.find(a=>a.id==='ask-market')?.run(m);onClose()}}>
              ✨ Dalila
            </button>
          </div>)}
        </div>}

        {!filteredActions.length&&!filteredMarches.length&&<p className="mut" style={{padding:14,margin:0}}>Aucun résultat.</p>}
      </div>
    </div>
  </div>
}
