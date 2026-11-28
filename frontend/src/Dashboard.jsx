import {lazy,Suspense,useMemo,useState} from 'react'
const City3D=lazy(()=>import('./City3D.jsx'))
import {Bar,BarChart,Cell,ResponsiveContainer,Tooltip,XAxis} from 'recharts'
const nf=n=>Math.round(n||0).toLocaleString('fr-FR')
const NIV=[['','Toutes'],['critique','Critiques'],['vigilance','Vigilance'],['info','Infos']]

export default function Dashboard({d}){
  const [f,setF]=useState({niv:'',st:'',mois:'',q:''}),[s,setS]=useState({k:'jours_j120',d:1})
  const set=p=>setF(o=>({...o,...p})),reset=()=>setF({niv:'',st:'',mois:'',q:''}),k=d.kpis,c=d.contact
  const kp=[['Marchés suivis',k.marches,{}],['En attente de contrat',k.en_attente_contrat,{st:'En attente de contrat'}],['Alertes critiques',k.alertes_critiques,{niv:'critique'},'crit'],
    ['Ouvertures ≤ 7 j',k.ouvertures_7j,{niv:'info'}],['Infructueux',k.infructueux,{st:'Infructueux'}],['Pénalités estimées (DT)',nf(k.penalites_estimees),{}]]
  const alerts=d.alerts.filter(a=>!f.niv||a.niveau===f.niv)
  const plan=d.plan.map(p=>({...p,label:p.m.slice(5)+'/'+p.m.slice(2,4)}))
  const sts=[...new Set(d.marches.map(m=>m.statut))]
  const rows=useMemo(()=>{const q=f.q.toLowerCase()
    return d.marches.filter(m=>(!f.st||m.statut===f.st)&&(!f.mois||m.mois_ouverture===f.mois)&&(!q||(m.reference+m.objet+(m.societe||'')).toLowerCase().includes(q)))
      .sort((a,b)=>((a[s.k]??1e9)>(b[s.k]??1e9)?1:-1)*s.d)},[d,f,s])
  const m3d=useMemo(()=>d.marches.filter(m=>(!f.st||m.statut===f.st)&&(!f.mois||m.mois_ouverture===f.mois)),[d,f.st,f.mois])
  const th=(k,l)=><th onClick={()=>setS({k,d:s.k===k?-s.d:1})}>{l}{s.k===k?(s.d>0?' ▲':' ▼'):''}</th>
  return <>
    <section className="kpis">{kp.map(([l,v,p,cl])=><div key={l} className={'kpi '+(cl||'')} onClick={()=>setF({niv:'',st:'',mois:'',q:'',...p})}><b>{v}</b><span>{l}</span></div>)}</section>
    <section className="card"><h2>🏙️ Ville des marchés <span className="mut">vue 3D</span></h2>
      <Suspense fallback={<p>Chargement de la 3D…</p>}><City3D marches={m3d} onPick={m=>set({q:m.reference})}/></Suspense></section>
    <div className="cols">
      <section className="card"><h2>🔔 Alertes <span className="mut">({alerts.length})</span></h2>
        <div className="chips">{NIV.map(([v,l])=><button key={v} className={'chip '+(f.niv===v?'on':'')} onClick={()=>set({niv:v})}>{l}</button>)}</div>
        <div className="list">{alerts.map(a=>{const t=encodeURIComponent(`Alerte AFI : ${a.titre} — ${a.detail}`)
          return <div key={a.id} className={'alert '+a.niveau}><b dir="auto">{a.titre}</b><small>{a.detail}</small>
            <div className="acts"><a href={`mailto:${c.email}?subject=Alerte AFI&body=${t}`}>✉️ E-mail</a><a target="_blank" rel="noreferrer" href={`https://wa.me/${c.phone}?text=${t}`}>💬 WhatsApp</a>{c.phone&&<a href={`tel:+${c.phone}`}>📞 Appeler</a>}</div></div>})}
          {!alerts.length&&<p>Aucune alerte.</p>}</div></section>
      <div className="stack">
        <section className="card"><h2>🏗️ Exécution <span className="fic">données fictives</span></h2>
          {d.execution.map(x=><div key={x.reference} className="row"><b>{x.reference}</b><div>
            <div className="bar t"><i style={{width:Math.min(x.delai_ecoule_pct,100)+'%'}}/></div><div className="bar"><i style={{width:x.avancement_physique_pct+'%'}}/></div>
            <small>délai {Math.round(x.delai_ecoule_pct)} % · réalisé {Math.round(x.avancement_physique_pct)} %{x.penalite?` · pénalité ${nf(x.penalite)} DT`:''}</small></div></div>)}</section>
        <section className="card"><h2>📅 Ouvertures par mois <span className="mut">(clic = filtrer)</span></h2>
          <ResponsiveContainer height={150}><BarChart data={plan}><XAxis dataKey="label" fontSize={11}/><Tooltip/>
            <Bar dataKey="n" radius={[6,6,0,0]} onClick={e=>set({mois:f.mois===e.m?'':e.m})} cursor="pointer">{plan.map(p=><Cell key={p.m} fill={f.mois===p.m?'#7c4dff':'#2f5bea'}/>)}</Bar></BarChart></ResponsiveContainer></section>
      </div></div>
    <section className="card"><h2>📋 Marchés en passation</h2>
      <div className="filters"><input placeholder="Rechercher…" value={f.q} onChange={e=>set({q:e.target.value})}/>
        <select value={f.st} onChange={e=>set({st:e.target.value})}><option value="">Tous les statuts</option>{sts.map(x=><option key={x}>{x}</option>)}</select>
        <button className="chip" onClick={reset}>Réinitialiser</button><span className="mut">{rows.length} marché(s){f.mois&&` · ouverture ${f.mois}`}</span></div>
      <div className="scroll"><table><thead><tr>{th('reference','Réf.')}{th('objet','Objet')}{th('statut','Statut')}{th('date_ouverture','Ouverture')}{th('jours_j120','J120 (jours)')}</tr></thead>
        <tbody>{rows.map(m=>{const j=m.jours_j120,p=j==null?'':j<=15?'p-c':j<=45?'p-w':'p-o'
          return <tr key={m.reference+m.date_ouverture}><td><b>{m.reference}</b></td><td className="o" dir="auto" title={m.objet}>{m.objet}</td><td>{m.statut}</td><td>{m.date_ouverture||'—'}</td><td>{j==null?'—':<span className={'pill '+p}>{j} j</span>}</td></tr>})}</tbody></table></div></section>
  </>
}
