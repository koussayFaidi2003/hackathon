import {useState} from 'react'
import {Bar,BarChart,CartesianGrid,Cell,LabelList,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'

const COL=['#2f5bea','#7c4dff','#12a150','#d98a00','#e5383b','#00a3bf','#c2418f','#5c6b7a']
const EX=[
  "Top 5 des marchés par pénalité",
  "Répartition des marchés par statut",
  "Coût du plan par mois d'ouverture",
  "Marchés dont la validité expire dans moins de 30 jours",
  "Avancement physique par marché en exécution"
]
const nf=n=>Math.round(n||0).toLocaleString('fr-FR')

export function VizChart({r,orientation='horizontal'}){
  const data=(r?.labels||[]).map((l,i)=>({name:String(l),value:Number(r.values?.[i]??0)}))
  if(!data.length)return <p className="mut">Aucune donnée pour ce visuel.</p>

  if(orientation==='donut'){
    return <ResponsiveContainer width="100%" height={270}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={96} paddingAngle={2}
          label={({name,value})=>`${String(name).slice(0,16)} (${nf(value)})`}>
          {data.map((_,i)=><Cell key={i} fill={COL[i%COL.length]}/>)}
        </Pie>
        <Tooltip formatter={v=>nf(v)} contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
      </PieChart>
    </ResponsiveContainer>
  }

  if(r.chart==='table'&&data.length<=8&&orientation==='horizontal'){
    return <div className="viz-bars-compact">
      {data.map((x,i)=><div key={x.name} className="viz-row">
        <span className="viz-lbl" dir="auto" title={x.name}>{x.name}</span>
        <div className="viz-track"><i style={{width:`${Math.max(4,Math.round(x.value/Math.max(1,...data.map(d=>d.value))*100))}%`,background:COL[i%COL.length]}}/></div>
        <b className="viz-val">{nf(x.value)}</b>
      </div>)}
    </div>
  }

  if(orientation==='vertical'&&data.length<=10){
    return <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{top:18,right:16,left:4,bottom:8}}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--bd)"/>
        <XAxis dataKey="name" tick={{fontSize:11,fill:'var(--mut)'}} interval={0} tickFormatter={s=>s.length>14?s.slice(0,13)+'…':s}/>
        <YAxis tick={{fontSize:11,fill:'var(--mut)'}} tickFormatter={nf}/>
        <Tooltip formatter={v=>nf(v)} contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
        <Bar dataKey="value" radius={[8,8,0,0]} maxBarSize={44}>
          {data.map((_,i)=><Cell key={i} fill={COL[i%COL.length]}/>)}
          <LabelList dataKey="value" position="top" formatter={nf} style={{fontSize:11,fill:'var(--tx)',fontWeight:600}}/>
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  }

  return <ResponsiveContainer width="100%" height={Math.max(200,data.length*42)}>
    <BarChart data={data} layout="vertical" margin={{top:6,left:8,right:44,bottom:6}}>
      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--bd)"/>
      <XAxis type="number" tick={{fontSize:11,fill:'var(--mut)'}} tickFormatter={nf}/>
      <YAxis type="category" dataKey="name" width={180} tick={{fontSize:12,fill:'var(--tx)'}} tickFormatter={s=>s.length>26?s.slice(0,25)+'…':s}/>
      <Tooltip formatter={v=>nf(v)} contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
      <Bar dataKey="value" radius={[0,8,8,0]} barSize={22}>
        {data.map((_,i)=><Cell key={i} fill={COL[i%COL.length]}/>)}
        <LabelList dataKey="value" position="right" formatter={nf} style={{fontSize:11,fill:'var(--tx)',fontWeight:600}}/>
      </Bar>
    </BarChart>
  </ResponsiveContainer>
}

export default function Viz({onPin,pinnedIds=[]}){
  const [q,setQ]=useState(''),[r,setR]=useState(null),[busy,setBusy]=useState(false),[orient,setOrient]=useState('horizontal')
  const ask=async p=>{
    const prompt=(p??q).trim()
    if(!prompt)return
    setQ(prompt);setBusy(true);setR(null)
    try{
      const res=await (await fetch('/api/viz',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt})})).json()
      setR({...res,prompt})
    }catch{setR({erreur:'Erreur réseau.'})}
    setBusy(false)
  }

  const isPinned=r&&!r.erreur&&pinnedIds.includes(r.titre)

  return <section className="card">
    <div className="card-head">
      <div><h2>✨ Générateur de visuels personnalisés</h2><small className="mut">Posez une question — choisissez l'affichage (Barres H, Barres V ou Camembert) et épinglez dans votre espace</small></div>
    </div>
    <form className="ask" onSubmit={e=>{e.preventDefault();ask()}}>
      <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Ex : top 5 des marchés par pénalité · répartition par statut · coût par mois"/>
      <button className="btn" disabled={busy}>{busy?'…':'Générer'}</button>
    </form>
    <div className="chips">{EX.map(e=><button key={e} type="button" className="chip" onClick={()=>ask(e)}>{e}</button>)}</div>
    {busy&&<p className="mut" style={{marginTop:12}}>Génération du visuel en cours…</p>}
    {r?.erreur&&<p className="err" style={{marginTop:12}}>{r.erreur}</p>}
    {r&&!r.erreur&&<div className="viz">
      <div className="viz-head">
        <div>
          <h3>{r.titre}</h3>
          <small className="mut">{r.n} ligne(s) · mesure : {r.unit}{r.fictif&&<span className="fic"> · données d'exécution fictives</span>}</small>
        </div>
        <div className="viz-actions">
          <button type="button" className={'seg'+(orient==='horizontal'?' on':'')} onClick={()=>setOrient('horizontal')}>Barres H</button>
          <button type="button" className={'seg'+(orient==='vertical'?' on':'')} onClick={()=>setOrient('vertical')}>Barres V</button>
          <button type="button" className={'seg'+(orient==='donut'?' on':'')} onClick={()=>setOrient('donut')}>Camembert</button>
          {onPin&&<button type="button" className={'btn-pin'+(isPinned?' pinned':'')} onClick={()=>onPin({...r,id:Date.now(),orient})} disabled={isPinned}>
            {isPinned?'✓ Épinglé':'📌 Épingler au tableau'}
          </button>}
        </div>
      </div>
      <VizChart r={r} orientation={orient}/>
    </div>}
  </section>
}
