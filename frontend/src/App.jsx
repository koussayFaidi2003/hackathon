import {useEffect,useRef,useState} from 'react'
import Dashboard from './Dashboard.jsx'
import Viz from './Viz.jsx'

function Upload({onDone}){
  const [kind,setKind]=useState('suivi'),[msg,setMsg]=useState('')
  const send=async e=>{const f=e.target.files[0];if(!f)return;setMsg('Import en cours…')
    try{const r=await (await fetch('/api/upload?kind='+kind,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f})).json()
      setMsg(r.erreur?'⚠️ '+r.erreur:`✅ ${r.marches} marchés · ${r.plan} lignes de plan`);onDone()}catch{setMsg('⚠️ Erreur réseau')}
    e.target.value='';setTimeout(()=>setMsg(''),6000)}
  return <span className="up"><select value={kind} onChange={e=>setKind(e.target.value)}><option value="suivi">Tableau de suivi</option><option value="plan">Plan prévisionnel</option></select>
    <label className="upbtn">📥 Importer un Excel<input type="file" accept=".xlsx" hidden onChange={send}/></label>{msg&&<small>{msg}</small>}</span>
}

export default function App(){
  const [d,setD]=useState(null),[err,setErr]=useState(''),[dark,setDark]=useState(false),[toast,setToast]=useState(''),v=useRef(null)
  const load=async()=>{try{const j=await (await fetch('/api/dashboard')).json()
    if(v.current!==null&&j.live.v!==v.current){setToast(`Données mises à jour (${j.kpis.marches} marchés)`);setTimeout(()=>setToast(''),4000)}
    v.current=j.live.v;setD(j);setErr('')}catch{setErr('Backend injoignable : lance uvicorn (port 8000).')}}
  useEffect(()=>{load();const i=setInterval(load,5000);return()=>clearInterval(i)},[])
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':''},[dark])
  return <>
    <header className="top"><div><h1>Dalila Marchés</h1><small><span className={'dot '+(err?'off':'')}/>{err?'hors ligne':'en direct'}{d?.live?.at&&` · import ${d.live.at}`}</small></div>
      <nav><Upload onDone={load}/><a href="/chat">💬 Chat</a><button onClick={()=>setDark(!dark)} aria-label="Thème">🌓</button></nav></header>
    <main>
      <Viz/>
      {err&&<p className="err">{err}</p>}
      {d?.live?.msg&&<p className="err">{d.live.msg}</p>}
      {d?<Dashboard d={d}/>:!err&&<p>Chargement…</p>}
    </main>
    {toast&&<div className="toast">🔄 {toast}</div>}</>
}
