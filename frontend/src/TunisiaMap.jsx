import {useMemo,useState} from 'react'

// Coordonnées normalisées (viewBox 0 0 320 520) des gouvernorats tunisiens
const GOVS=[
  {id:'bizerte',name:'Bizerte',x:155,y:34,keys:['bizerte','بنزرت','منزل بورقيبة']},
  {id:'tunis',name:'Tunis / Siège AFI',x:182,y:58,keys:['tunis','تونس','الوكالة العقارية','اعوان','مستهلكات','حافظة','منظومات','أريانة','ariana','بن عروس','ben arous','منوبة','manouba','المغيرة','fouchana','فوشانة']},
  {id:'nabeul',name:'Nabeul',x:212,y:76,keys:['nabeul','نابل','منزل تميم','قرمبالية','الحمامات']},
  {id:'beja',name:'Béja',x:120,y:62,keys:['beja','béja','باجة','مجاز الباب']},
  {id:'jendouba',name:'Jendouba',x:88,y:68,keys:['jendouba','جندوبة','طبرقة']},
  {id:'zaghouan',name:'Zaghouan',x:172,y:96,keys:['zaghouan','زغوان','الفحص','جبل الوسط']},
  {id:'kef',name:'Le Kef',x:92,y:106,keys:['kef','الكاف']},
  {id:'siliana',name:'Siliana',x:132,y:116,keys:['siliana','سليانة']},
  {id:'sousse',name:'Sousse',x:194,y:134,keys:['sousse','سوسة','كندار','النفيضة']},
  {id:'kairouan',name:'Kairouan',x:156,y:152,keys:['kairouan','القيروان','السبيخة']},
  {id:'monastir',name:'Monastir',x:212,y:152,keys:['monastir','المنستير']},
  {id:'mahdia',name:'Mahdia',x:212,y:176,keys:['mahdia','المهدية']},
  {id:'kasserine',name:'Kasserine',x:98,y:168,keys:['kasserine','القصرين','سبيطلة']},
  {id:'sidi_bouzid',name:'Sidi Bouzid',x:138,y:198,keys:['sidi bouzid','سيدي بوزيد']},
  {id:'sfax',name:'Sfax',x:198,y:218,keys:['sfax','صفاقس','المحرس','عقارب']},
  {id:'gafsa',name:'Gafsa',x:102,y:248,keys:['gafsa','قفصة']},
  {id:'gabes',name:'Gabès',x:176,y:284,keys:['gabes','gabès','قابس']},
  {id:'tozeur',name:'Tozeur',x:66,y:280,keys:['tozeur','توزر']},
  {id:'kebili',name:'Kébili',x:116,y:308,keys:['kebili','kébili','قبلي']},
  {id:'medenine',name:'Médenine',x:212,y:326,keys:['medenine','médenine','مدنين','جرجيس']},
  {id:'tataouine',name:'Tataouine',x:184,y:402,keys:['tataouine','تطاوين']},
]

// Silhouette stylisée de la Tunisie
const TUNISIA_PATH='M145,18 L175,20 L194,42 L222,68 L226,88 L204,102 L202,126 L222,148 L222,182 L206,204 L214,226 L192,248 L188,278 L222,306 L236,338 L224,378 L206,426 L186,492 L162,464 L144,412 L124,358 L78,318 L50,282 L64,242 L76,188 L74,132 L72,82 L94,46 L122,26 Z'

const colorFor=ms=>{
  const js=ms.map(m=>m.jours_j120).filter(j=>j!=null)
  if(!js.length)return '#6366f1'
  const min=Math.min(...js)
  if(min<0)return '#9e1c30'
  if(min<=15)return '#e5383b'
  if(min<=45)return '#f0a000'
  return '#18b25a'
}

export default function TunisiaMap({marches,onFilterGov}){
  const [selId,setSelId]=useState(null)

  const grouped=useMemo(()=>{
    const map=new Map()
    GOVS.forEach(g=>map.set(g.id,{...g,items:[]}))
    marches.forEach(m=>{
      const txt=(m.objet||'').toLowerCase()
      const match=GOVS.find(g=>g.keys.some(k=>txt.includes(k)))
      const target=match?match.id:'tunis'
      map.get(target).items.push(m)
    })
    return [...map.values()].filter(g=>g.items.length>0)
  },[marches])

  const selected=grouped.find(g=>g.id===selId)||grouped[0]||null

  return <div className="map-layout">
    <div className="map-canvas">
      <div className="map-head">
        <div>
          <h3>🗺️ Carte des marchés AFI en Tunisie</h3>
          <small className="mut">Localisation détectée depuis les objets de marchés ({grouped.length} zones actives)</small>
        </div>
        <div className="map-legend">
          <span><i style={{background:'#e5383b'}}/>Critique ≤15j</span>
          <span><i style={{background:'#f0a000'}}/>Vigilance</span>
          <span><i style={{background:'#18b25a'}}/>Confortable</span>
          <span><i style={{background:'#6366f1'}}/>Sans J120</span>
        </div>
      </div>

      <svg viewBox="0 0 300 510" className="tunisia-svg" role="img" aria-label="Carte de Tunisie des marchés AFI">
        <defs>
          <linearGradient id="tnGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--pri)" stopOpacity="0.14"/>
            <stop offset="100%" stopColor="var(--pri2)" stopOpacity="0.06"/>
          </linearGradient>
        </defs>
        <path d={TUNISIA_PATH} fill="url(#tnGrad)" stroke="var(--pri)" strokeOpacity="0.45" strokeWidth="2"/>

        {grouped.map(g=>{
          const c=colorFor(g.items)
          const r=Math.min(18,8+g.items.length*1.5)
          const active=selected?.id===g.id
          return <g key={g.id} transform={`translate(${g.x},${g.y})`} className="map-pin" onClick={()=>setSelId(g.id)}>
            <circle r={r+6} fill={c} opacity={active?0.28:0.12}/>
            <circle r={r} fill={c} stroke="#fff" strokeWidth={active?2.5:1.5}/>
            <text y="4" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">{g.items.length}</text>
            <text x={r+6} y="4" fill="var(--tx)" fontSize="10.5" fontWeight={active?700:500}>{g.name.split(' / ')[0]}</text>
          </g>
        })}
      </svg>
    </div>

    <aside className="map-side">
      {selected?(
        <>
          <div className="map-side-head">
            <div>
              <span className="rec-tag">Gouvernorat / Zone</span>
              <h3>{selected.name}</h3>
            </div>
            <span className="pill" style={{background:colorFor(selected.items),color:'#fff'}}>{selected.items.length} marché(s)</span>
          </div>
          <div className="map-list">
            {selected.items.map(m=><div key={m.reference+m.date_ouverture} className="map-item">
              <div className="map-item-top">
                <b>{m.reference}</b>
                <span className="mut">{m.statut}</span>
              </div>
              <p dir="auto">{m.objet}</p>
              <div className="map-item-foot">
                <small className="mut">{m.date_ouverture||'—'}</small>
                {m.jours_j120!=null&&<span className={'pill '+(m.jours_j120<=15?'p-c':m.jours_j120<=45?'p-w':'p-o')}>{m.jours_j120} j</span>}
              </div>
            </div>)}
          </div>
          {onFilterGov&&<button type="button" className="btn" style={{width:'100%',padding:'10px 14px',marginTop:10}}
            onClick={()=>onFilterGov(selected.keys[0])}>
            Filtrer le registre sur cette zone
          </button>}
        </>
      ):<p className="mut">Aucune zone détectée.</p>}
    </aside>
  </div>
}
