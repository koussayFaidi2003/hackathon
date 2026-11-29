import {lazy,Suspense,useEffect,useMemo,useState} from 'react'
import {
  Area,AreaChart,Bar,BarChart,CartesianGrid,Cell,ComposedChart,LabelList,Legend,Line,
  PolarAngleAxis,PolarGrid,Radar,RadarChart,ResponsiveContainer,Tooltip,XAxis,YAxis
} from 'recharts'
import Viz,{VizChart} from './Viz.jsx'
import TunisiaMap from './TunisiaMap.jsx'
import CopilotDrawer from './CopilotDrawer.jsx'
import CommandPalette from './CommandPalette.jsx'
import {CardHelp,GuideModal,PageIntro} from './UserGuide.jsx'

const City3D=lazy(()=>import('./City3D.jsx'))
const nf=n=>Math.round(n||0).toLocaleString('fr-FR')
const NIV=[['','Toutes'],['critique','Critiques'],['vigilance','Vigilance'],['info','Infos']]
const STATUT_COL={'En attente de contrat':'#2f5bea','Infructueux':'#ef4444','Autre':'#7c4dff'}
const URG_COL={'Dépassé (<0 j)':'#be123c','Critique (0-15 j)':'#ef4444','Vigilance (16-45 j)':'#f59e0b','Confortable (>45 j)':'#10b981','Sans J120':'#8b95a8'}
const NAT_COL=['#2f5bea','#7c4dff','#10b981','#06b6d4','#f59e0b','#ef4444']

const ROLES=[
  {id:'all',label:'🌐 Vue Complète',kpis:['marches','en_attente_contrat','alertes_critiques','ouvertures_7j','infructueux','penalites_estimees']},
  {id:'dg',label:'👔 Direction Générale',kpis:['marches','alertes_critiques','penalites_estimees','taux_infructueux','avancement_moy','taux_attente']},
  {id:'passation',label:'📑 Passation',kpis:['en_attente_contrat','j120_15','ouvertures_7j','j120_moy','infructueux','marches']},
  {id:'execution',label:'🏗️ Suivi Exécution',kpis:['avancement_moy','penalites_estimees','alertes_critiques','marches']}
]

const NAV=[
  {id:'story',icon:'1️⃣',label:'Vue d’ensemble',sub:'Histoire, KPIs & priorités'},
  {id:'analytics',icon:'2️⃣',label:'Analyses & Sur-mesure',sub:'Graphiques, simulateur & IA'},
  {id:'spatial',icon:'3️⃣',label:'Carte & Ville 3D',sub:'Tunisie AFI & jumeau 3D'},
  {id:'register',icon:'4️⃣',label:'Registre & Alertes',sub:'Tableau, CSV & alertes'}
]

function useLocalStorage(key,init){
  const [val,setVal]=useState(()=>{
    try{const s=localStorage.getItem(key);return s?JSON.parse(s):init}catch{return init}
  })
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(val))}catch{}},[key,val])
  return [val,setVal]
}

export default function Dashboard({d,dark=false}){
  const [page,setPage]=useState('story')
  const [analyticsTab,setAnalyticsTab]=useState('charts')
  const [spatialMode,setSpatialMode]=useState('3d')
  const [guideOpen,setGuideOpen]=useState(false)
  const [role,setRole]=useLocalStorage('afi_role','all')
  const [f,setF]=useState({niv:'',st:'',mois:'',urg:'',q:''})
  const [s,setS]=useState({k:'jours_j120',d:1})
  const [showAllRows,setShowAllRows]=useState(false)
  const [editKpis,setEditKpis]=useState(false)

  const [kpiIds,setKpiIds]=useLocalStorage('afi_kpi_ids',ROLES[0].kpis)
  const [customKpis,setCustomKpis]=useLocalStorage('afi_custom_kpis',[])
  const [pinnedViz,setPinnedViz]=useLocalStorage('afi_pinned_viz',[])
  const [presets,setPresets]=useLocalStorage('afi_filter_presets',[])
  const [presetName,setPresetName]=useState('')

  const [ckLabel,setCkLabel]=useState('')
  const [ckStatut,setCkStatut]=useState('')
  const [ckMaxJ,setCkMaxJ]=useState('30')

  const [simRef,setSimRef]=useState(()=>d.execution[0]?.reference||'')
  const [simExtraDays,setSimExtraDays]=useState(10)

  const [speaking,setSpeaking]=useState(false)
  const [speechText,setSpeechText]=useState('')
  const [copilotOpen,setCopilotOpen]=useState(false)
  const [copilotPrompt,setCopilotPrompt]=useState('')
  const [cmdOpen,setCmdOpen]=useState(false)
  const [doneIds,setDoneIds]=useLocalStorage('afi_done_actions',[])

  const askDalila=prompt=>{setCopilotPrompt(prompt);setCopilotOpen(true)}
  const toggleDone=id=>setDoneIds(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])

  useEffect(()=>{
    const onKey=e=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();setCmdOpen(v=>!v)
      }
    }
    window.addEventListener('keydown',onKey)
    return()=>window.removeEventListener('keydown',onKey)
  },[])

  const set=p=>setF(o=>({...o,...p}))
  const reset=()=>setF({niv:'',st:'',mois:'',urg:'',q:''})
  const k=d.kpis,c=d.contact

  const switchRole=rId=>{
    setRole(rId)
    const found=ROLES.find(r=>r.id===rId)
    if(found)setKpiIds(found.kpis)
  }

  const kpiCatalog=useMemo(()=>{
    const total=Math.max(1,k.marches||0)
    const j15=d.marches.filter(m=>m.jours_j120!=null&&m.jours_j120<=15).length
    const avgAv=d.execution.length?Math.round(d.execution.reduce((a,x)=>a+(x.avancement_physique_pct||0),0)/d.execution.length):0
    const avgJ=d.marches.filter(m=>m.jours_j120!=null)
    const meanJ=avgJ.length?Math.round(avgJ.reduce((a,m)=>a+m.jours_j120,0)/avgJ.length):0
    return [
      {id:'marches',label:'Marchés suivis',val:k.marches,filter:{}},
      {id:'en_attente_contrat',label:'En attente de contrat',val:k.en_attente_contrat,filter:{st:'En attente de contrat'}},
      {id:'taux_attente',label:'Part en attente',val:`${Math.round(k.en_attente_contrat/total*100)} %`,filter:{st:'En attente de contrat'}},
      {id:'alertes_critiques',label:'Alertes critiques',val:k.alertes_critiques,filter:{niv:'critique'},cls:'crit'},
      {id:'j120_15',label:'Validité J120 ≤ 15 j',val:j15,filter:{urg:'Critique (0-15 j)'},cls:j15>0?'crit':''},
      {id:'ouvertures_7j',label:'Ouvertures ≤ 7 j',val:k.ouvertures_7j,filter:{niv:'info'}},
      {id:'infructueux',label:'Infructueux',val:k.infructueux,filter:{st:'Infructueux'}},
      {id:'taux_infructueux',label:'Taux infructueux',val:`${Math.round(k.infructueux/total*100)} %`,filter:{st:'Infructueux'}},
      {id:'avancement_moy',label:'Avancement moyen (exéc.)',val:`${avgAv} %`,filter:{}},
      {id:'j120_moy',label:'J120 moyen restant',val:`${meanJ} j`,filter:{}},
      {id:'penalites_estimees',label:'Pénalités estimées (DT)',val:nf(k.penalites_estimees),filter:{},cls:k.penalites_estimees>0?'warn':''},
    ]
  },[d,k])

  const activeKpis=useMemo(()=>kpiCatalog.filter(x=>kpiIds.includes(x.id)),[kpiCatalog,kpiIds])

  const computedCustomKpis=useMemo(()=>customKpis.map(ck=>{
    const maxJ=ck.maxJ===''||ck.maxJ==null?null:Number(ck.maxJ)
    const count=d.marches.filter(m=>{
      if(ck.statut&&m.statut!==ck.statut)return false
      if(maxJ!=null&&(m.jours_j120==null||m.jours_j120>maxJ))return false
      return true
    }).length
    return {...ck,val:count}
  }),[customKpis,d.marches])

  const toggleKpi=id=>setKpiIds(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])

  const addCustomKpi=e=>{
    e.preventDefault()
    if(!ckLabel.trim())return
    setCustomKpis(prev=>[...prev,{id:'ck-'+Date.now(),label:ckLabel.trim(),statut:ckStatut,maxJ:ckMaxJ}])
    setCkLabel('')
  }

  const savePreset=e=>{
    e.preventDefault()
    if(!presetName.trim())return
    setPresets(prev=>[...prev,{id:'pr-'+Date.now(),name:presetName.trim(),f:{...f}}])
    setPresetName('')
  }

  const pinViz=v=>setPinnedViz(prev=>prev.some(x=>x.titre===v.titre)?prev:[v,...prev])
  const unpinViz=id=>setPinnedViz(prev=>prev.filter(x=>x.id!==id))

  // Données graphiques variés
  const statusData=useMemo(()=>{
    const counts={}
    d.marches.forEach(m=>{counts[m.statut]=(counts[m.statut]||0)+1})
    return Object.entries(counts).map(([name,value])=>({name,value,fill:STATUT_COL[name]||'#2f5bea'})).sort((a,b)=>b.value-a.value)
  },[d.marches])

  const urgencyBucket=j=>j==null?'Sans J120':j<0?'Dépassé (<0 j)':j<=15?'Critique (0-15 j)':j<=45?'Vigilance (16-45 j)':'Confortable (>45 j)'

  const urgencyData=useMemo(()=>{
    const order=['Dépassé (<0 j)','Critique (0-15 j)','Vigilance (16-45 j)','Confortable (>45 j)','Sans J120']
    const counts=Object.fromEntries(order.map(o=>[o,0]))
    d.marches.forEach(m=>{counts[urgencyBucket(m.jours_j120)]++})
    return order.map(name=>({name,value:counts[name],fill:URG_COL[name]})).filter(x=>x.value>0)
  },[d.marches])

  const radarData=useMemo(()=>{
    const b={'S+1 (0-7 j)':0,'S+2 (8-14 j)':0,'S+3/4 (15-30 j)':0,'1-2 mois':0,'> 60 j':0}
    d.marches.forEach(m=>{
      const j=m.jours_j120
      if(j==null||j<0)return
      if(j<=7)b['S+1 (0-7 j)']++
      else if(j<=14)b['S+2 (8-14 j)']++
      else if(j<=30)b['S+3/4 (15-30 j)']++
      else if(j<=60)b['1-2 mois']++
      else b['> 60 j']++
    })
    const cols=['#ef4444','#f59e0b','#2f5bea','#7c4dff','#10b981']
    return Object.entries(b).map(([name,value],i)=>({name,value,fill:cols[i]}))
  },[d.marches])

  const natureData=useMemo(()=>{
    const counts={}
    d.marches.forEach(m=>{
      const n=(m.nature||'Non précisée').trim()
      counts[n]=(counts[n]||0)+1
    })
    return Object.entries(counts).map(([name,value],i)=>({name,value,fill:NAT_COL[i%NAT_COL.length]})).sort((a,b)=>b.value-a.value).slice(0,6)
  },[d.marches])

  const portfolioRadar=useMemo(()=>{
    const total=Math.max(1,k.marches||0)
    const j15=d.marches.filter(m=>m.jours_j120!=null&&m.jours_j120<=15).length
    const avgAv=d.execution.length?Math.round(d.execution.reduce((a,x)=>a+(x.avancement_physique_pct||0),0)/d.execution.length):0
    return [
      {axis:'En attente',val:Math.round(k.en_attente_contrat/total*100)},
      {axis:'Urgences J120',val:Math.round(j15/total*100)},
      {axis:'Infructueux',val:Math.round(k.infructueux/total*100)},
      {axis:'Avancement exéc.',val:avgAv},
      {axis:'Ouvertures 7j',val:Math.min(100,k.ouvertures_7j*15)},
    ]
  },[d,k])

  const execChartData=useMemo(()=>d.execution.map(x=>({
    name:x.reference,
    delai:Math.round(x.delai_ecoule_pct||0),
    avancement:Math.round(x.avancement_physique_pct||0),
    ecart:Math.round((x.avancement_physique_pct||0)-(x.delai_ecoule_pct||0)),
    penalite:x.penalite||0
  })),[d.execution])

  const simItem=useMemo(()=>d.execution.find(x=>x.reference===simRef)||d.execution[0],[d.execution,simRef])
  const simCalc=useMemo(()=>{
    if(!simItem)return null
    const baseDays=simItem.retard_jours||0
    const totalDays=baseDays+simExtraDays
    const montant=simItem.montant_ht||0
    const denom=simItem.taux_penalite_denominateur||1000
    const plafond=montant*0.05
    const brut=(montant/denom)*totalDays
    const retenue=Math.min(brut,plafond)
    const pctPlafond=plafond>0?Math.min(100,Math.round(retenue/plafond*100)):0
    return {baseDays,totalDays,retenue,plafond,pctPlafond,atteint:brut>=plafond&&plafond>0}
  },[simItem,simExtraDays])

  const recommendations=useMemo(()=>{
    const recs=[]
    const j15=d.marches.filter(m=>m.jours_j120!=null&&m.jours_j120<=15&&m.statut==='En attente de contrat')
    if(j15.length){
      recs.push({
        id:'rec-j120',level:'critique',badge:'URGENT',tag:'Passation · J120',
        title:`Proroger la validité de ${j15.length} marché(s)`,
        detail:`${j15.slice(0,3).map(m=>m.reference).join(', ')}${j15.length>3?'…':''} expirent sous 15 jours.`,
        actionLabel:'Voir les marchés',onAction:()=>{setF({niv:'',st:'En attente de contrat',mois:'',urg:'Critique (0-15 j)',q:''});setPage('register')}
      })
    }
    if(k.ouvertures_7j>0){
      recs.push({
        id:'rec-open',level:'info',badge:'ACTION',tag:'Commission (Art. 58)',
        title:`Convoquer la commission (${k.ouvertures_7j} plis ≤ 7 j)`,
        detail:`Respecter le délai de convocation de 3 jours ouvrables avant séance.`,
        actionLabel:'Voir les alertes',onAction:()=>{set({niv:'info'});setPage('register')}
      })
    }
    const execRetard=d.execution.filter(x=>x.niveau==='critique'||x.retard_jours>0)
    if(execRetard.length){
      recs.push({
        id:'rec-exec',level:'vigilance',badge:'RISQUE',tag:'Exécution (fictif)',
        title:`Anticiper les pénalités (${nf(k.penalites_estimees)} DT)`,
        detail:`${execRetard.length} marché(s) en retard. Testez l'impact dans le simulateur.`,
        actionLabel:'Ouvrir simulateur',onAction:()=>{setSimRef(execRetard[0].reference);setSimExtraDays(15);setPage('analytics')}
      })
    }
    if(k.infructueux>0){
      recs.push({
        id:'rec-inf',level:'vigilance',badge:'CONSEIL',tag:'Optimisation',
        title:`Revoir ${k.infructueux} marché(s) infructueux`,
        detail:`Analyser les cahiers des charges ou seuils (art. 50) avant relance.`,
        actionLabel:'Filtrer infructueux',onAction:()=>{setF({niv:'',st:'Infructueux',mois:'',urg:'',q:''});setPage('register')}
      })
    }
    return recs
  },[d,k])

  const buildStoryScript=()=>{
    const urgentCount=d.marches.filter(m=>m.jours_j120!=null&&m.jours_j120<=15).length
    const pctAttente=k.marches?Math.round(k.en_attente_contrat/k.marches*100):0
    const roleLabel=ROLES.find(r=>r.id===role)?.label.replace(/^[^\w]+/,'')||'Vue complète'
    return [
      `Bonjour, voici votre briefing Dalila Marchés en mode ${roleLabel}.`,
      `Actuellement, ${k.marches} marchés publics sont suivis, dont ${k.en_attente_contrat} en attente de contrat, soit ${pctAttente} pour cent du portefeuille.`,
      urgentCount>0
        ?`Attention prioritaire : ${urgentCount} marchés ont une validité J120 critique de 15 jours ou moins.`
        :`Aucune validité J120 critique n'est signalée aujourd'hui.`,
      k.ouvertures_7j>0?`${k.ouvertures_7j} ouvertures de plis sont prévues dans les 7 prochains jours.`:'',
      k.penalites_estimees>0?`Côté exécution, les pénalités estimées atteignent ${Math.round(k.penalites_estimees)} dinars.`:'',
      `Au total, ${k.alertes_critiques} alertes critiques demandent votre attention.`
    ].filter(Boolean).join(' ')
  }

  const toggleSpeech=()=>{
    if(!('speechSynthesis' in window)){
      setSpeechText("La synthèse vocale n'est pas prise en charge par ce navigateur.")
      return
    }
    if(speaking){
      window.speechSynthesis.cancel();setSpeaking(false);return
    }
    const text=buildStoryScript()
    setSpeechText(text)
    window.speechSynthesis.cancel()
    const u=new SpeechSynthesisUtterance(text)
    u.lang='fr-FR';u.rate=1.02
    u.onend=()=>setSpeaking(false);u.onerror=()=>setSpeaking(false)
    setSpeaking(true)
    window.speechSynthesis.speak(u)
  }

  useEffect(()=>()=>{if('speechSynthesis' in window)window.speechSynthesis.cancel()},[])

  const alerts=d.alerts.filter(a=>!f.niv||a.niveau===f.niv)
  const plan=d.plan.map(p=>({...p,label:p.m.slice(5)+'/'+p.m.slice(2,4)}))
  const sts=[...new Set(d.marches.map(m=>m.statut))]

  const rows=useMemo(()=>{
    const q=f.q.toLowerCase()
    return d.marches.filter(m=>
      (!f.st||m.statut===f.st)&&
      (!f.mois||m.mois_ouverture===f.mois)&&
      (!f.urg||urgencyBucket(m.jours_j120)===f.urg)&&
      (!q||(m.reference+m.objet+(m.societe||'')).toLowerCase().includes(q))
    ).sort((a,b)=>((a[s.k]??1e9)>(b[s.k]??1e9)?1:-1)*s.d)
  },[d,f,s])

  const visibleRows=showAllRows?rows:rows.slice(0,8)
  const m3d=useMemo(()=>d.marches.filter(m=>
    (!f.st||m.statut===f.st)&&
    (!f.mois||m.mois_ouverture===f.mois)&&
    (!f.urg||urgencyBucket(m.jours_j120)===f.urg)
  ),[d,f.st,f.mois,f.urg])

  const th=(key,l)=><th onClick={()=>setS({k:key,d:s.k===key?-s.d:1})}>{l}{s.k===key?(s.d>0?' ▲':' ▼'):''}</th>

  const urgentCount=d.marches.filter(m=>m.jours_j120!=null&&m.jours_j120<=15).length
  const pctAttente=k.marches?Math.round(k.en_attente_contrat/k.marches*100):0
  const hasFilter=Boolean(f.st||f.urg||f.mois||f.niv||f.q)

  const milestoneMarkets=useMemo(()=>d.marches
    .filter(m=>m.jours_j120!=null)
    .sort((a,b)=>a.jours_j120-b.jours_j120)
    .slice(0,7)
  ,[d.marches])

  const doneCount=useMemo(()=>recommendations.filter(r=>doneIds.includes(r.id)).length,[recommendations,doneIds])

  const exportCsv=()=>{
    const esc=v=>`"${String(v??'').replace(/"/g,'""')}"`
    const head=['Référence','Objet','Statut','Société','Date ouverture','J120 (jours)','Durée contractuelle (j)']
    const body=rows.map(m=>[m.reference,m.objet,m.statut,m.societe||'',m.date_ouverture||'',m.jours_j120??'',m.delai_contractuel_jours??''].map(esc).join(';'))
    const blob=new Blob(['\uFEFF'+[head.join(';'),...body].join('\n')],{type:'text/csv;charset=utf-8;'})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=`afi_marches_${new Date().toISOString().slice(0,10)}.csv`
    a.click()
  }

  const cmdActions=useMemo(()=>[
    {id:'go-story',icon:'🏠',label:'Aller à Synthèse & Storytelling',sub:'Vue exécutive',run:()=>setPage('story')},
    {id:'go-analytics',icon:'📊',label:'Aller à Analytics & KPIs',sub:'Multi-graphiques & simulateur',run:()=>setPage('analytics')},
    {id:'go-3d',icon:'🏙️',label:'Ouvrir la Ville 3D',sub:'Jumeau numérique',run:()=>{setSpatialMode('3d');setPage('spatial')}},
    {id:'go-map',icon:'🗺️',label:'Ouvrir la Carte de Tunisie',sub:'Répartition géographique',run:()=>{setSpatialMode('map');setPage('spatial')}},
    {id:'open-copilot',icon:'🤖',label:'Ouvrir Dalila Copilote IA',sub:'Poser une question ou rédiger un courrier',run:()=>setCopilotOpen(true)},
    {id:'voice',icon:'🎙️',label:'Lancer / Arrêter le Briefing vocal',sub:'Lecture storytelling',run:toggleSpeech},
    {id:'csv',icon:'📥',label:'Exporter le registre filtré (CSV)',sub:`${rows.length} marché(s)`,run:exportCsv},
    {id:'print',icon:'🖨️',label:'Imprimer Synthèse DG (PDF)',sub:'Mise en page rapport',run:()=>window.print()},
    {id:'pick-market',icon:'📋',label:'Voir dans le registre',run:m=>{set({q:m.reference});setPage('register')}},
    {id:'ask-market',icon:'✨',label:'Analyser avec Dalila',run:m=>askDalila(`Analyse le marché ${m.reference} (${m.statut}, J120=${m.jours_j120??'N/A'} j) et dis-moi les actions recommandées.`)},
  ],[rows.length,speaking])

  return <div className="shell">
    {/* SIDEBAR DE NAVIGATION MODERNE */}
    <aside className="sidebar no-print">
      <div className="side-grp">
        <span className="side-title">Espaces</span>
        {NAV.map(n=><button key={n.id} type="button" className={'nav-item'+(page===n.id?' on':'')} onClick={()=>setPage(n.id)}>
          <span className="nav-ic">{n.icon}</span>
          <div><b>{n.label}</b><small>{n.sub}</small></div>
        </button>)}
      </div>

      <div className="side-grp">
        <span className="side-title">Profil métier</span>
        <select className="role-select full" value={role} onChange={e=>switchRole(e.target.value)}>
          {ROLES.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </div>

      <div className="side-grp">
        <span className="side-title">Actions rapides</span>
        <button type="button" className="cmd-trigger full" onClick={()=>setCmdOpen(true)}>
          <span>🔍 Rechercher…</span><kbd>Ctrl K</kbd>
        </button>
        <button type="button" className="copilot-btn full" onClick={()=>setCopilotOpen(true)}>
          🤖 Dalila Copilote IA
        </button>
        <button type="button" className={'voice-btn full'+(speaking?' speaking':'')} onClick={toggleSpeech}>
          {speaking?'⏹️ Arrêter briefing':'🎙️ Briefing vocal'}
        </button>
        <button type="button" className="chip full" onClick={exportCsv}>
          📥 Export CSV ({rows.length})
        </button>
        <button type="button" className="chip full" onClick={()=>window.print()}>
          🖨️ Synthèse DG (PDF)
        </button>
        <button type="button" className="chip full" onClick={()=>setGuideOpen(true)}>
          🧭 Guide d’utilisation
        </button>
      </div>

      {hasFilter&&<div className="side-filter-box">
        <small>Filtres actifs ({rows.length} marchés)</small>
        <button type="button" className="chip on full" onClick={reset}>✕ Réinitialiser</button>
      </div>}
    </aside>

    {/* CONTENU PRINCIPAL */}
    <div className="workspace">
      {(speaking||speechText)&&<div className="voice-banner no-print">
        <span className={'voice-dot'+(speaking?' active':'')}/>
        <p>{speechText}</p>
        <button type="button" className="kpi-del" onClick={()=>{if('speechSynthesis' in window)window.speechSynthesis.cancel();setSpeaking(false);setSpeechText('')}}>✕</button>
      </div>}

      {/* PAGE 1 : SYNTHÈSE & STORYTELLING */}
      {page==='story'&&<div className="page-grid">
        <PageIntro step="Étape 1 / 4" title="Vue d’ensemble & Storytelling"
          desc="L’essentiel de votre portefeuille en un coup d’œil : récit synthétique, indicateurs clés et actions prioritaires."
          tip="Cliquez sur ⓘ sur chaque cadre pour comprendre son rôle" onOpenGuide={()=>setGuideOpen(true)}/>

        {/* Carte Narrative Storytelling */}
        <section className="card story-hero">
          <div className="story-hero-head">
            <div>
              <span className="rec-tag">Briefing Exécutif · {ROLES.find(r=>r.id===role)?.label}</span>
              <h2>Histoire de votre portefeuille aujourd'hui <CardHelp text="Ce cadre résume automatiquement vos données en 4 chapitres (Volume, Urgences J120, Exécution, Calendrier). Utilisez « 🎙️ Briefing vocal » à gauche pour l’écouter."/></h2>
            </div>
            <div className="story-hero-acts no-print">
              <button type="button" className="chip" onClick={()=>setEditKpis(v=>!v)}>
                {editKpis?'Fermer KPIs':'⚙️ Personnaliser KPIs'}
              </button>
            </div>
          </div>

          <div className="story-chapters">
            <div className="st-chap">
              <span className="st-badge">1. Volume</span>
              <p>L'AFI suit actuellement <b className="hl">{k.marches} marchés</b>, dont <b className="hl">{k.en_attente_contrat} ({pctAttente} %)</b> sont en attente de contrat.</p>
            </div>
            <div className="st-chap">
              <span className="st-badge crit">2. Urgences</span>
              <p>{urgentCount>0
                ?<>Attention sur <b className="hl-crit">{urgentCount} marché(s)</b> dont la validité J120 expire dans ≤ 15 jours ({k.alertes_critiques} alertes critiques).</>
                :<>Aucune urgence critique J120 sous 15 jours n'est détectée.</>}</p>
            </div>
            <div className="st-chap">
              <span className="st-badge warn">3. Exécution</span>
              <p>Les pénalités de retard estimées s'élèvent à <b className="hl-warn">{nf(k.penalites_estimees)} DT</b> sur les chantiers suivis.</p>
            </div>
            <div className="st-chap">
              <span className="st-badge ok">4. Calendrier</span>
              <p><b className="hl-ok">{k.ouvertures_7j} ouverture(s)</b> de plis prévues sous 7 jours et <b className="hl">{k.infructueux}</b> marché(s) infructueux à réorienter.</p>
            </div>
          </div>
        </section>

        {editKpis&&<div className="card kpi-drawer no-print">
          <small className="mut" style={{display:'block',marginBottom:8}}>Cochez les KPIs à afficher :</small>
          <div className="kpi-picker">
            {kpiCatalog.map(item=><button key={item.id} type="button"
              className={'chip '+(kpiIds.includes(item.id)?'on':'')}
              onClick={()=>toggleKpi(item.id)}>
              {kpiIds.includes(item.id)?'✓ ':'+ '}{item.label}
            </button>)}
          </div>
        </div>}

        <section className="kpis">
          {activeKpis.map(item=><div key={item.id} className={'kpi '+(item.cls||'')} onClick={()=>{setF({niv:'',st:'',mois:'',urg:'',q:'',...item.filter});setPage('register')}}>
            <b>{item.val}</b><span>{item.label}</span>
          </div>)}
          {computedCustomKpis.map(ck=><div key={ck.id} className="kpi custom-kpi" onClick={()=>{setF({niv:'',st:ck.statut||'',mois:'',urg:'',q:''});setPage('register')}}>
            <b>{ck.val}</b><span>{ck.label}</span>
          </div>)}
        </section>

        {/* Recommandations IA + Checklist du jour */}
        {recommendations.length>0&&<section className="card">
          <div className="card-head">
            <div><h3>💡 Recommandations & Priorités du jour <CardHelp text="Actions détectées automatiquement (validités J120 ≤ 15 j, convocations art. 58, retards). Cliquez sur « ✨ Dalila » pour préparer un courrier ou sur « ○ » pour marquer comme traité."/></h3><small className="mut">Cochez vos actions traitées ou lancez Dalila Copilote</small></div>
            <div className="day-prog">
              <small><b>{doneCount} / {recommendations.length}</b> traitées</small>
              <div className="bar" style={{width:110}}><i style={{width:`${Math.round(doneCount/recommendations.length*100)}%`,background:doneCount===recommendations.length?'var(--ok)':'var(--pri)'}}/></div>
            </div>
          </div>
          <div className="recs-grid">
            {recommendations.map(rec=>{
              const isDone=doneIds.includes(rec.id)
              return <div key={rec.id} className={'rec-item '+rec.level+(isDone?' is-done':'')}>
                <div className="rec-top"><span className="rec-tag">{rec.tag}</span><span className={'rec-badge '+rec.level}>{isDone?'✓ FAIT':rec.badge}</span></div>
                <b>{rec.title}</b>
                <small>{rec.detail}</small>
                <div className="rec-acts no-print">
                  <button type="button" className="chip" onClick={rec.onAction}>{rec.actionLabel} →</button>
                  <button type="button" className="chip" onClick={()=>askDalila(`${rec.title}. ${rec.detail} Prépare un plan d'action ou projet de courrier.`)}>✨ Dalila</button>
                  <button type="button" className={'chip'+(isDone?' on':'')} onClick={()=>toggleDone(rec.id)}>{isDone?'✓':'○'}</button>
                </div>
              </div>
            })}
          </div>
        </section>}

        {/* Aperçu visuel 2 colonnes */}
        <div className="cols-2">
          <section className="card">
            <div className="card-head">
              <h3>📊 Statut des marchés <CardHelp text="Répartition de vos marchés par statut. Cliquez sur une barre pour ouvrir directement le registre filtré sur ce statut."/></h3>
              <button type="button" className="chip no-print" onClick={()=>setPage('analytics')}>Tous les graphiques →</button>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={statusData} layout="vertical" margin={{top:4,left:8,right:36,bottom:4}}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--bd)"/>
                <XAxis type="number" tick={{fontSize:11,fill:'var(--mut)'}} allowDecimals={false}/>
                <YAxis type="category" dataKey="name" width={155} tick={{fontSize:12,fill:'var(--tx)'}}/>
                <Tooltip contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
                <Bar dataKey="value" radius={[0,8,8,0]} barSize={24} cursor="pointer"
                  onClick={e=>{set({st:e.name});setPage('register')}}>
                  {statusData.map(x=><Cell key={x.name} fill={x.fill}/>)}
                  <LabelList dataKey="value" position="right" style={{fontSize:12,fill:'var(--tx)',fontWeight:700}}/>
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>

          <section className="card">
            <div className="card-head">
              <h3>📈 Tendance des ouvertures <CardHelp text="Courbe mensuelle issue du plan prévisionnel : permet d’anticiper les pics de charge pour la commission d’ouverture."/></h3>
              <button type="button" className="chip no-print" onClick={()=>setPage('spatial')}>Carte & 3D →</button>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={plan} margin={{top:10,right:12,left:0,bottom:4}}>
                <defs>
                  <linearGradient id="areaPri" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2f5bea" stopOpacity={0.38}/>
                    <stop offset="95%" stopColor="#7c4dff" stopOpacity={0.02}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--bd)"/>
                <XAxis dataKey="label" tick={{fontSize:11,fill:'var(--mut)'}} interval={0}/>
                <YAxis tick={{fontSize:11,fill:'var(--mut)'}} allowDecimals={false} width={28}/>
                <Tooltip contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
                <Area type="monotone" dataKey="n" name="Ouvertures" stroke="#2f5bea" strokeWidth={2.5} fill="url(#areaPri)"/>
              </AreaChart>
            </ResponsiveContainer>
          </section>
        </div>
      </div>}

      {/* PAGE 2 : ANALYTICS MULTI-VISUELS & PERSONNALISATION */}
      {page==='analytics'&&<div className="page-grid">
        <PageIntro step="Étape 2 / 4" title="Analyses & Sur-mesure"
          desc="Explorez vos données sous plusieurs angles grâce aux 3 onglets ci-dessous : Graphiques, Exécution ou Visuels IA."
          tip="Chaque cadre possède son bouton ⓘ explicatif" onOpenGuide={()=>setGuideOpen(true)}/>

        <div className="subtabs no-print">
          <button type="button" className={'stab'+(analyticsTab==='charts'?' on':'')} onClick={()=>setAnalyticsTab('charts')}>📈 Graphiques & Jalons J120</button>
          <button type="button" className={'stab'+(analyticsTab==='exec'?' on':'')} onClick={()=>setAnalyticsTab('exec')}>🏗️ Exécution & Simulateur</button>
          <button type="button" className={'stab'+(analyticsTab==='custom'?' on':'')} onClick={()=>setAnalyticsTab('custom')}>⭐ Mes KPIs & Visuels IA ({pinnedViz.length+computedCustomKpis.length})</button>
        </div>

        {analyticsTab==='charts'&&<>
        <div className="cols-2">
          <section className="card">
            <h3>🕸️ Profil global du portefeuille (Radar) <CardHelp text="Vue multi-axes en pourcentage : permet de repérer d’un coup d’œil si le risque vient des attentes de contrat, des J120 critiques ou des infructueux."/></h3>
            <ResponsiveContainer width="100%" height={250}>
              <RadarChart data={portfolioRadar}>
                <PolarGrid stroke="var(--bd)"/>
                <PolarAngleAxis dataKey="axis" tick={{fontSize:11,fill:'var(--tx)'}}/>
                <Radar name="Indice (%)" dataKey="val" stroke="#7c4dff" fill="#7c4dff" fillOpacity={0.35}/>
                <Tooltip formatter={v=>`${v} %`} contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
              </RadarChart>
            </ResponsiveContainer>
          </section>

          <section className="card">
            <h3>⏳ Profil d'urgence J120 (Barres) <CardHelp text="Classe vos marchés selon les jours restants avant la fin de validité des offres (J120). Cliquez sur une barre pour filtrer le registre."/></h3>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={urgencyData} layout="vertical" margin={{top:8,left:8,right:40,bottom:8}}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--bd)"/>
                <XAxis type="number" tick={{fontSize:11,fill:'var(--mut)'}} allowDecimals={false}/>
                <YAxis type="category" dataKey="name" width={155} tick={{fontSize:12,fill:'var(--tx)'}}/>
                <Tooltip contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
                <Bar dataKey="value" radius={[0,8,8,0]} barSize={22} cursor="pointer"
                  onClick={e=>{set({urg:e.name});setPage('register')}}>
                  {urgencyData.map(x=><Cell key={x.name} fill={x.fill}/>)}
                  <LabelList dataKey="value" position="right" style={{fontSize:12,fill:'var(--tx)',fontWeight:700}}/>
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>

          <section className="card">
            <h3>📡 Radar des échéances J120 par semaine <CardHelp text="Regroupe les fins de validité J120 à venir par horizon (S+1, S+2, S+3/4…) pour planifier les prorogations à l’avance."/></h3>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={radarData} margin={{top:16,right:12,left:0,bottom:4}}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--bd)"/>
                <XAxis dataKey="name" tick={{fontSize:11,fill:'var(--mut)'}} interval={0}/>
                <YAxis tick={{fontSize:11,fill:'var(--mut)'}} allowDecimals={false} width={28}/>
                <Tooltip contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
                <Bar dataKey="value" name="Marchés" radius={[8,8,0,0]} maxBarSize={42}>
                  {radarData.map(x=><Cell key={x.name} fill={x.fill}/>)}
                  <LabelList dataKey="value" position="top" style={{fontSize:11,fill:'var(--tx)',fontWeight:700}}/>
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>

          <section className="card">
            <h3>🏷️ Répartition par nature <CardHelp text="Montre le volume de marchés par type de prestation (travaux, fournitures, services, études)."/></h3>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={natureData} layout="vertical" margin={{top:8,left:8,right:40,bottom:8}}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--bd)"/>
                <XAxis type="number" tick={{fontSize:11,fill:'var(--mut)'}} allowDecimals={false}/>
                <YAxis type="category" dataKey="name" width={145} tick={{fontSize:12,fill:'var(--tx)'}} tickFormatter={v=>v.length>20?v.slice(0,19)+'…':v}/>
                <Tooltip contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
                <Bar dataKey="value" radius={[0,8,8,0]} barSize={20}>
                  {natureData.map(x=><Cell key={x.name} fill={x.fill}/>)}
                  <LabelList dataKey="value" position="right" style={{fontSize:12,fill:'var(--tx)',fontWeight:700}}/>
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>
        </div>

        {/* Frise des Jalons J60 -> J90 -> J120 */}
        {milestoneMarkets.length>0&&<section className="card">
          <div className="card-head">
            <div><h3>📏 Frise des Jalons (Ouverture → J60 → J90 → J120) <CardHelp text="Visualise où se situe chaque marché entre sa date d’ouverture et la date limite de validité (J120). Plus la barre est pleine et rouge, plus l’échéance est proche."/></h3><small className="mut">Position des 7 marchés les plus proches de l'expiration de validité</small></div>
          </div>
          <div className="jalon-list">
            {milestoneMarkets.map(m=>{
              const elapsed=Math.max(0,Math.min(130,120-m.jours_j120))
              const pct=Math.min(100,Math.round(elapsed/120*100))
              const col=m.jours_j120<=15?'var(--crit)':m.jours_j120<=45?'var(--warn)':'var(--ok)'
              return <div key={m.reference+m.date_ouverture} className="jalon-row">
                <div className="jalon-meta">
                  <b>{m.reference}</b>
                  <span className="mut">{m.jours_j120<0?`Dépassé (${-m.jours_j120} j)`:`Reste ${m.jours_j120} j`}</span>
                </div>
                <div className="jalon-track">
                  <div className="jalon-fill" style={{width:`${pct}%`,background:col}}/>
                  <span className="jalon-mark" style={{left:'50%'}}>J60</span>
                  <span className="jalon-mark" style={{left:'75%'}}>J90</span>
                  <span className="jalon-mark" style={{left:'98%'}}>J120</span>
                </div>
              </div>
            })}
          </div>
        </section>}
        </>}

        {analyticsTab==='exec'&&<>
        {/* Exécution + Simulateur */}
        <div className="cols">
          <section className="card">
            <h3>🏗️ Exécution : Délai vs Réalisé (%) <span className="fic">fictif</span> <CardHelp text="Compare le pourcentage du délai contractuel déjà écoulé (orange) à l’avancement physique réel (bleu). Si l’orange dépasse nettement le bleu, il y a risque de retard."/></h3>
            <ResponsiveContainer width="100%" height={240}>
              <ComposedChart data={execChartData} margin={{top:12,right:16,left:0,bottom:4}}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--bd)"/>
                <XAxis dataKey="name" tick={{fontSize:11,fill:'var(--mut)'}}/>
                <YAxis domain={[0,100]} tick={{fontSize:11,fill:'var(--mut)'}} unit="%"/>
                <Tooltip formatter={v=>`${v} %`} contentStyle={{background:'var(--card)',border:'1px solid var(--bd)',borderRadius:10}}/>
                <Legend wrapperStyle={{fontSize:12}}/>
                <Bar dataKey="delai" name="Délai écoulé %" fill="#f59e0b" radius={[6,6,0,0]} maxBarSize={28}/>
                <Bar dataKey="avancement" name="Réalisé %" fill="#2f5bea" radius={[6,6,0,0]} maxBarSize={28}/>
                <Line type="monotone" dataKey="avancement" name="Tendance réalisé" stroke="#7c4dff" strokeWidth={2} dot={{r:3}}/>
              </ComposedChart>
            </ResponsiveContainer>
          </section>

          {simItem&&simCalc&&<section className="card sim-card">
            <div className="card-head">
              <div>
                <h3>🎛️ Simulateur de pénalités <span className="fic">fictif</span> <CardHelp text="Simule l’impact financier d’un retard supplémentaire selon la clause AFI (1/400, 1/600 ou 1/1000 par jour, plafonné à 5 % du montant HT)."/></h3>
                <small className="mut">1/{simItem.taux_penalite_denominateur||1000} par jour · plafond 5 % HT</small>
              </div>
              <select value={simItem.reference} onChange={e=>setSimRef(e.target.value)}>
                {d.execution.map(x=><option key={x.reference} value={x.reference}>{x.reference}</option>)}
              </select>
            </div>
            <label className="sim-slider">
              <span>Retard simulé supplémentaire : <b>+{simExtraDays} j</b> (total {simCalc.totalDays} j)</span>
              <input type="range" min="0" max="60" value={simExtraDays} onChange={e=>setSimExtraDays(Number(e.target.value))}/>
            </label>
            <div className="sim-res">
              <div><small className="mut">Pénalité simulée</small><b className={simCalc.atteint?'txt-crit':''}>{nf(simCalc.retenue)} DT</b></div>
              <div><small className="mut">Plafond (5 % HT)</small><b>{nf(simCalc.plafond)} DT ({simCalc.pctPlafond} %)</b></div>
            </div>
            <div className="bar"><i style={{width:`${simCalc.pctPlafond}%`,background:simCalc.atteint?'var(--crit)':'linear-gradient(90deg,var(--pri),var(--warn))'}}/></div>
          </section>}
        </div>
        </>}

        {analyticsTab==='custom'&&<>
        {/* KPIs Personnalisés + Générateur IA */}
        <section className="card">
          <div className="card-head">
            <div><h3>⭐ Mes KPIs sur-mesure <CardHelp text="Créez vos propres compteurs filtrés (ex : marchés en attente dont le J120 ≤ 30 j). Ils apparaîtront aussi dans votre Vue d’ensemble."/></h3><small className="mut">Créez vos indicateurs personnalisés</small></div>
            <button type="button" className="chip" onClick={()=>setKpiIds(ROLES[0].kpis)}>Réinitialiser</button>
          </div>
          <form className="ck-form" style={{marginTop:0,paddingTop:0,borderTop:0}} onSubmit={addCustomKpi}>
            <input value={ckLabel} onChange={e=>setCkLabel(e.target.value)} placeholder="Nom du KPI (ex : Urgents en attente ≤ 30 j)"/>
            <select value={ckStatut} onChange={e=>setCkStatut(e.target.value)}>
              <option value="">Tous les statuts</option>
              {sts.map(x=><option key={x} value={x}>{x}</option>)}
            </select>
            <input type="number" value={ckMaxJ} onChange={e=>setCkMaxJ(e.target.value)} placeholder="J120 max" style={{width:130}}/>
            <button className="btn" type="submit">+ Créer KPI</button>
          </form>
          {computedCustomKpis.length>0&&<section className="kpis" style={{marginTop:14}}>
            {computedCustomKpis.map(ck=><div key={ck.id} className="kpi custom-kpi">
              <button type="button" className="kpi-del" onClick={()=>setCustomKpis(p=>p.filter(x=>x.id!==ck.id))}>✕</button>
              <b>{ck.val}</b><span>{ck.label}</span>
              <small className="mut">{ck.statut||'Tous statuts'}{ck.maxJ!==''&&ck.maxJ!=null?` · J120 ≤ ${ck.maxJ} j`:''}</small>
            </div>)}
          </section>}
        </section>

        <Viz onPin={pinViz} pinnedIds={pinnedViz.map(x=>x.titre)}/>

        {pinnedViz.length>0&&<section className="card">
          <div className="card-head"><h3>📌 Mes Visuels Épinglés ({pinnedViz.length}) <CardHelp text="Retrouvez ici tous les graphiques générés avec l’IA et épinglés pour votre suivi personnel."/></h3></div>
          <div className="pinned-grid">
            {pinnedViz.map(v=><div key={v.id} className="pinned-card">
              <div className="pinned-head">
                <div><h3>{v.titre}</h3><small className="mut">{v.n} ligne(s) · {v.unit}</small></div>
                <button type="button" className="chip" onClick={()=>unpinViz(v.id)}>✕ Retirer</button>
              </div>
              <VizChart r={v} orientation={v.orient||'horizontal'}/>
            </div>)}
          </div>
        </section>}
        </>}
      </div>}

      {/* PAGE 3 : CARTE DE TUNISIE & VILLE 3D */}
      {page==='spatial'&&<div className="page-grid">
        <PageIntro step="Étape 3 / 4" title="Carte & Ville 3D"
          desc="Visualisez vos marchés dans l’espace : par îlots de statut en 3D ou par gouvernorat sur la carte de Tunisie."
          tip="En 3D, cliquez sur un nom de zone pour zoomer ou sur 🔦 Projecteur" onOpenGuide={()=>setGuideOpen(true)}/>

        <div className="card spatial-switch">
          <div className="card-head" style={{marginBottom:0}}>
            <div>
              <h2>🗺️ Exploration Spatiale des Marchés</h2>
              <small className="mut">Basculez entre le jumeau numérique 3D par statut et la carte géographique des zones AFI en Tunisie</small>
            </div>
            <div className="viz-actions">
              <button type="button" className={'seg'+(spatialMode==='3d'?' on':'')} onClick={()=>setSpatialMode('3d')}>🏙️ Ville 3D Moderne</button>
              <button type="button" className={'seg'+(spatialMode==='map'?' on':'')} onClick={()=>setSpatialMode('map')}>🗺️ Carte de Tunisie</button>
            </div>
          </div>
        </div>

        <section className="card">
          {spatialMode==='3d'?(
            <Suspense fallback={<p className="mut">Chargement de la scène 3D…</p>}>
              <City3D marches={m3d} onPick={m=>{set({q:m.reference});setPage('register')}} onAskDalila={m=>askDalila(`Analyse le marché ${m.reference} (${m.statut}, J120=${m.jours_j120??'N/A'} j) et propose les prochaines actions.`)} dark={dark}/>
            </Suspense>
          ):(
            <TunisiaMap marches={m3d} onFilterGov={kw=>{set({q:kw});setPage('register')}}/>
          )}
        </section>
      </div>}

      {/* PAGE 4 : REGISTRE & ALERTES */}
      {page==='register'&&<div className="page-grid">
        <PageIntro step="Étape 4 / 4" title="Registre & Centre d’alertes"
          desc="Filtrez le tableau complet, sauvegardez vos vues fréquentes, exportez en CSV et traitez vos alertes."
          tip="Utilisez ✨ pour analyser un marché avec Dalila IA" onOpenGuide={()=>setGuideOpen(true)}/>

        <section className="card">
          <div className="card-head">
            <div><h3>📋 Registre des marchés <CardHelp text="Tableau détaillé des marchés en passation. Cliquez sur les en-têtes de colonnes pour trier, ou sur « 📥 Export CSV » pour ouvrir dans Excel."/></h3><small className="mut">{rows.length} marché(s){f.mois&&` · ouverture ${f.mois}`}{f.urg&&` · ${f.urg}`}</small></div>
            <div className="viz-actions">
              <button type="button" className="chip" onClick={exportCsv}>📥 Export CSV</button>
              {rows.length>8&&<button type="button" className="chip" onClick={()=>setShowAllRows(v=>!v)}>
                {showAllRows?`Réduire (8 / ${rows.length})`:`Voir tout (${rows.length})`}
              </button>}
            </div>
          </div>

          <div className="filters">
            <input placeholder="Rechercher référence, objet, société…" value={f.q} onChange={e=>set({q:e.target.value})}/>
            <select value={f.st} onChange={e=>set({st:e.target.value})}>
              <option value="">Tous les statuts</option>
              {sts.map(x=><option key={x}>{x}</option>)}
            </select>
            <button type="button" className="chip" onClick={reset}>Réinitialiser</button>
          </div>

          {(hasFilter||presets.length>0)&&<div className="presets-bar" style={{marginBottom:12}}>
            <span className="mut">Vues rapides :</span>
            {presets.map(pr=><span key={pr.id} className="preset-pill">
              <button type="button" onClick={()=>setF(pr.f)}>{pr.name}</button>
              <i onClick={()=>setPresets(p=>p.filter(x=>x.id!==pr.id))}>✕</i>
            </span>)}
            {hasFilter&&<form className="preset-form" onSubmit={savePreset}>
              <input value={presetName} onChange={e=>setPresetName(e.target.value)} placeholder="Nommer ce filtre…"/>
              <button type="submit" className="chip on">+ Sauvegarder</button>
            </form>}
          </div>}

          <div className="scroll">
            <table>
              <thead><tr>{th('reference','Réf.')}{th('objet','Objet')}{th('statut','Statut')}{th('date_ouverture','Ouverture')}{th('jours_j120','J120 (jours)')}<th className="no-print">IA</th></tr></thead>
              <tbody>
                {visibleRows.map(m=>{
                  const j=m.jours_j120,p=j==null?'':j<=15?'p-c':j<=45?'p-w':'p-o'
                  return <tr key={m.reference+m.date_ouverture}>
                    <td><b>{m.reference}</b></td>
                    <td className="o" dir="auto" title={m.objet}>{m.objet}</td>
                    <td>{m.statut}</td>
                    <td>{m.date_ouverture||'—'}</td>
                    <td>{j==null?'—':<span className={'pill '+p}>{j} j</span>}</td>
                    <td className="no-print"><button type="button" className="chip" style={{padding:'2px 9px',fontSize:'.78rem'}} onClick={()=>askDalila(`Analyse le marché ${m.reference} (${m.statut}, J120=${m.jours_j120??'N/A'} j).`)}>✨</button></td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h3>🔔 Centre d'alertes <span className="mut">({alerts.length})</span> <CardHelp text="Alertes classées par criticité (validité J120, ouvertures sous 7 j, retards d’exécution). Vous pouvez notifier par E-mail/WhatsApp ou marquer une alerte comme traitée."/></h3>
          <div className="chips">{NIV.map(([v,l])=><button key={v} type="button" className={'chip '+(f.niv===v?'on':'')} onClick={()=>set({niv:v})}>{l}</button>)}</div>
          <div className="list alert-scroll">
            {alerts.map(a=>{
              const t=encodeURIComponent(`Alerte AFI : ${a.titre} — ${a.detail}`)
              const isDone=doneIds.includes(a.id)
              return <div key={a.id} className={'alert '+a.niveau+(isDone?' is-done':'')}>
                <b dir="auto">{a.titre}</b>
                <small>{a.detail}</small>
                <div className="acts">
                  <a href={`mailto:${c.email}?subject=Alerte AFI&body=${t}`}>✉️ E-mail</a>
                  <a target="_blank" rel="noreferrer" href={`https://wa.me/${c.phone}?text=${t}`}>💬 WhatsApp</a>
                  {c.phone&&<a href={`tel:+${c.phone}`}>📞 Appeler</a>}
                  <button type="button" className="chip" style={{padding:'2px 10px',fontSize:'.78rem',marginRight:6}} onClick={()=>askDalila(`Alerte : ${a.titre}. ${a.detail} Prépare un projet d'action ou de courrier.`)}>✨ Dalila</button>
                  <button type="button" className={'chip'+(isDone?' on':'')} style={{padding:'2px 10px',fontSize:'.78rem'}} onClick={()=>toggleDone(a.id)}>{isDone?'✓ Traitée':'○ Marquer traitée'}</button>
                </div>
              </div>
            })}
            {!alerts.length&&<p className="mut">Aucune alerte pour ce niveau.</p>}
          </div>
        </section>
      </div>}
    </div>

    <CopilotDrawer open={copilotOpen} onClose={()=>setCopilotOpen(false)} initialPrompt={copilotPrompt} onClearPrompt={()=>setCopilotPrompt('')}/>
    <CommandPalette open={cmdOpen} onClose={()=>setCmdOpen(false)} marches={d.marches} actions={cmdActions}/>
    <GuideModal open={guideOpen} onClose={()=>setGuideOpen(false)} onGo={id=>setPage(id)}/>
  </div>
}
