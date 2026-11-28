import {useState} from 'react'
import {Bar,BarChart,Cell,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
const COL=['#2f5bea','#7c4dff','#12a150','#d98a00','#e5383b','#00a3bf','#c2418f','#5c6b7a']
const EX=["Top 5 des marchés par pénalité","Répartition des marchés par statut","Coût du plan par mois d'ouverture","Marchés dont la validité expire dans moins de 30 jours","Avancement physique par marché en exécution"]
const nf=n=>Math.round(n).toLocaleString('fr-FR')

export default function Viz(){
  const [q,setQ]=useState(''),[r,setR]=useState(null),[busy,setBusy]=useState(false)
  const ask=async p=>{p=(p??q).trim();if(!p)return;setQ(p);setBusy(true);setR(null)
    try{setR(await (await fetch('/api/viz',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p})})).json())}
    catch{setR({erreur:'Erreur réseau.'})}setBusy(false)}
  const data=r?.labels?.map((l,i)=>({name:l,value:r.values[i]}))||[]
  return <section className="card">
    <h2>✨ Demandez un visuel</h2>
    <form className="ask" onSubmit={e=>{e.preventDefault();ask()}}>
      <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Ex : top 5 des marchés par pénalité · توزيع الصفقات حسب الحالة · cost per month"/>
      <button className="btn" disabled={busy}>{busy?'…':'Générer'}</button></form>
    <div className="chips">{EX.map(e=><button key={e} className="chip" onClick={()=>ask(e)}>{e}</button>)}</div>
    {busy&&<p>Génération du visuel…</p>}
    {r?.erreur&&<p className="err">{r.erreur}</p>}
    {r&&!r.erreur&&<div className="viz"><h3>{r.titre}</h3>
      {!data.length?<p>Aucune donnée pour cette demande.</p>:
       r.chart==='donut'?<ResponsiveContainer height={260}><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={60} outerRadius={100} label>{data.map((_,i)=><Cell key={i} fill={COL[i%8]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer>:
       r.chart==='table'?<table><tbody>{data.map(x=><tr key={x.name}><td dir="auto">{x.name}</td><td><b>{nf(x.value)}</b></td></tr>)}</tbody></table>:
       <ResponsiveContainer height={Math.max(180,data.length*38)}><BarChart data={data} layout="vertical" margin={{left:10,right:30}}>
         <XAxis type="number"/><YAxis type="category" dataKey="name" width={170} tick={{fontSize:12}} tickFormatter={s=>String(s).slice(0,26)}/><Tooltip formatter={nf}/>
         <Bar dataKey="value" radius={[0,6,6,0]}>{data.map((_,i)=><Cell key={i} fill={COL[i%8]}/>)}</Bar></BarChart></ResponsiveContainer>}
      <small>{r.n} ligne(s) · mesure : {r.unit}{r.fictif&&<span className="fic"> · données d'exécution fictives</span>}</small></div>}
  </section>
}
