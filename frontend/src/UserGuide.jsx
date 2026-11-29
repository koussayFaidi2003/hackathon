import {useState} from 'react'

export function CardHelp({text}){
  const [open,setOpen]=useState(false)
  return <span className="help-wrap no-print">
    <button type="button" className={'help-btn'+(open?' on':'')} onClick={()=>setOpen(v=>!v)} title={text} aria-label="Explication de ce cadre">
      ⓘ
    </button>
    {open&&<div className="help-pop" role="note">
      <p>{text}</p>
      <button type="button" className="help-close" onClick={()=>setOpen(false)}>Compris</button>
    </div>}
  </span>
}

export function PageIntro({step,title,desc,tip,onOpenGuide}){
  return <div className="page-intro no-print">
    <div className="pi-left">
      <span className="pi-step">{step}</span>
      <div>
        <h2>{title}</h2>
        <p>{desc}</p>
      </div>
    </div>
    <div className="pi-right">
      {tip&&<span className="pi-tip">💡 {tip}</span>}
      {onOpenGuide&&<button type="button" className="chip" onClick={onOpenGuide}>🧭 Guide</button>}
    </div>
  </div>
}

export function GuideModal({open,onClose,onGo}){
  if(!open)return null
  const steps=[
    {id:'story',icon:'1️⃣',title:'Vue d’ensemble (Storytelling)',desc:'Commencez ici : lisez le récit en 4 étapes, consultez vos KPIs clés et cochez les recommandations prioritaires du jour.'},
    {id:'analytics',icon:'2️⃣',title:'Analyses & Sur-mesure',desc:'Organisé en 3 sous-onglets : Graphiques & Jalons (J60/J90/J120), Exécution & Simulateur de pénalités, et vos KPIs/Visuels IA épinglés.'},
    {id:'spatial',icon:'3️⃣',title:'Carte & Ville 3D',desc:'Explorez vos marchés dans l’espace : jumeau 3D par statut (clic sur une zone = zoom, 🔦 = urgences) ou Carte de Tunisie par gouvernorat.'},
    {id:'register',icon:'4️⃣',title:'Registre & Alertes',desc:'Recherchez, filtrez, sauvegardez vos vues rapides, exportez en CSV pour Excel ou traitez les alertes (E-mail, WhatsApp, Dalila IA).'},
  ]
  return <div className="cmd-backdrop no-print" onClick={onClose}>
    <div className="guide-modal" onClick={e=>e.stopPropagation()}>
      <div className="copilot-head">
        <div>
          <h3>🧭 Guide d’utilisation — Dalila Marchés</h3>
          <small className="mut">Comment naviguer efficacement dans votre tableau de bord</small>
        </div>
        <button type="button" className="x-btn" onClick={onClose}>✕</button>
      </div>

      <div className="guide-body">
        <div className="guide-grid">
          {steps.map(s=><button key={s.id} type="button" className="guide-card" onClick={()=>{onGo(s.id);onClose()}}>
            <span className="guide-ic">{s.icon}</span>
            <b>{s.title}</b>
            <small>{s.desc}</small>
          </button>)}
        </div>

        <div className="guide-legend">
          <b>Repères visuels & outils :</b>
          <div className="guide-pills">
            <span><i className="dot-c"/> Rouge : Critique (J120 ≤ 15 j ou dépassé)</span>
            <span><i className="dot-w"/> Orange : Vigilance (16 à 45 j)</span>
            <span><i className="dot-o"/> Vert : Confortable (&gt; 45 j)</span>
          </div>
          <p className="mut" style={{margin:'8px 0 0',fontSize:'.85rem'}}>
            Astuces : Cliquez sur <b>ⓘ</b> en haut à droite de n’importe quel cadre pour lire son explication, utilisez <b>Ctrl + K</b> pour rechercher instantanément, ou lancez <b>🎙️ Briefing vocal</b> pour écouter le résumé.
          </p>
        </div>
      </div>
    </div>
  </div>
}
