import {useEffect,useMemo,useRef,useState} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {ContactShadows,Grid,Html,OrbitControls,RoundedBox} from '@react-three/drei'
import {Vector3} from 'three'

const SP=1.38
const VIEWS={
  vue:[11,8.5,14],
  dessus:[0,22,0.01],
  face:[0,3.6,16]
}

const color=j=>j==null?'#8b95a8':j<0?'#be123c':j<=15?'#ef4444':j<=45?'#f59e0b':'#10b981'
const urgenceLabel=j=>j==null?'Sans J120':j<0?`Dépassé (${-j} j)`:j<=15?`Critique (${j} j)`:j<=45?`Vigilance (${j} j)`:`Confortable (${j} j)`
const short=r=>(String(r).match(/\d+\/\d{4}/)||[r])[0]
const height=(m,mode,maxD)=>mode==='duree'
  ?0.8+3.4*Math.pow((m.delai_contractuel_jours||30)/maxD,0.6)
  :(m.jours_j120==null?0.6:m.jours_j120<0?4.3:4.3-Math.min(m.jours_j120,120)/120*3.7)

function layout(ms,mode){
  const g={}
  ms.forEach(m=>(g[m.statut]??=[]).push(m))
  const maxD=Math.max(1,...ms.map(m=>m.delai_contractuel_jours||0))
  let off=0
  const items=[],zones=[]
  Object.entries(g).sort((a,b)=>b[1].length-a[1].length).forEach(([name,l])=>{
    l.sort((a,b)=>(a.jours_j120??1e9)-(b.jours_j120??1e9))
    const c=Math.ceil(Math.sqrt(l.length)),r=Math.ceil(l.length/c),W=c*SP,D=r*SP
    l.forEach((m,i)=>items.push({m,x:off+(i%c+0.5)*SP,z:(Math.floor(i/c)+0.5)*SP-D/2,h:height(m,mode,maxD)}))
    zones.push({name,n:l.length,x:off+W/2,w:W+0.9,d:D+0.9,D})
    off+=W+2.1
  })
  const s=(off-2.1)/2
  return {items:items.map(i=>({...i,x:i.x-s})),zones:zones.map(z=>({...z,x:z.x-s}))}
}

function UrgentRing({color:c}){
  const ref=useRef()
  useFrame(({clock})=>{
    if(!ref.current)return
    const t=(clock.getElapsedTime()*1.5)%1
    const sc=1+t*0.58
    ref.current.scale.set(sc,sc,1)
    ref.current.material.opacity=(1-t)*0.7
  })
  return <mesh ref={ref} rotation={[-Math.PI/2,0,0]} position={[0,0.03,0]}>
    <ringGeometry args={[0.46,0.55,32]}/>
    <meshBasicMaterial color={c} transparent opacity={0.65}/>
  </mesh>
}

function Tower({it,sel,onSel,showAllLabels,spotlightUrgent,dark}){
  const g=useRef(),[hov,setHov]=useState(false),cur=useRef(0.02)
  const {m,x,z,h}=it,c=color(m.jours_j120)
  const on=sel?.reference===m.reference
  const isCrit=m.jours_j120!=null&&m.jours_j120<=15
  const dim=(sel&&!on)||(spotlightUrgent&&!isCrit)
  const showLabel=on||hov||(showAllLabels&&!spotlightUrgent)||(!sel&&isCrit)
  const bodyColor=on||hov?c:(dark?'#1e293b':'#cbd5e1')

  useFrame(()=>{
    cur.current+=(h-cur.current)*0.11
    if(g.current)g.current.scale.y=cur.current
  })

  return <group position={[x,0.06,z]}>
    {isCrit&&(!sel||on)&&<UrgentRing color={c}/>}
    {spotlightUrgent&&isCrit&&<mesh position={[0,h/2+1.1,0]}>
      <cylinderGeometry args={[0.06,0.48,h+2.2,16,1,true]}/>
      <meshBasicMaterial color={c} transparent opacity={0.14} depthWrite={false}/>
    </mesh>}
    <group ref={g} scale={[1,0.02,1]}>
      {/* Corps architectural sobre */}
      <RoundedBox position={[0,0.5,0]} args={[0.84,1,0.84]} radius={0.07} smoothness={4} castShadow receiveShadow
        onClick={e=>{e.stopPropagation();onSel(on?null:m)}}
        onPointerOver={e=>{e.stopPropagation();setHov(true);document.body.style.cursor='pointer'}}
        onPointerOut={()=>{setHov(false);document.body.style.cursor=''}}>
        <meshStandardMaterial color={bodyColor} roughness={0.32} metalness={0.35}
          emissive={on||hov?c:'#000000'} emissiveIntensity={on?0.35:hov?0.22:0}
          transparent opacity={dim?0.14:0.96}/>
      </RoundedBox>
      {/* Bande lumineuse latérale d'état */}
      <mesh position={[0,0.5,0.425]}>
        <boxGeometry args={[0.14,0.92,0.02]}/>
        <meshStandardMaterial color={c} emissive={c} emissiveIntensity={isCrit||on||hov?0.9:0.45} transparent opacity={dim?0.15:1}/>
      </mesh>
    </group>
    {/* Couronne lumineuse au sommet */}
    <mesh position={[0,h+0.025,0]}>
      <boxGeometry args={[0.72,0.05,0.72]}/>
      <meshStandardMaterial color={c} emissive={c} emissiveIntensity={on||hov||(spotlightUrgent&&isCrit)?1.1:0.55} transparent opacity={dim?0.15:0.95}/>
    </mesh>
    {showLabel&&<Html position={[0,h+0.38,0]} center distanceFactor={13} zIndexRange={[5,0]} style={{pointerEvents:'none',opacity:dim?0.2:1}}>
      <div className={'lab'+(on||hov?' on':'')+(isCrit&&!on&&!hov?' crit':'')}>
        {short(m.reference)}
        {hov&&!on&&<span className="lab-sub"> · {urgenceLabel(m.jours_j120)}</span>}
      </div>
    </Html>}
  </group>
}

function Rig({view,focusZone,resetKey,ctl}){
  const {camera}=useThree()
  const camTarget=useRef(null)
  const lookTarget=useRef(null)

  useEffect(()=>{
    if(focusZone){
      camTarget.current=new Vector3(focusZone.x+3.5,6.2,Math.max(8,focusZone.d+4.5))
      lookTarget.current=new Vector3(focusZone.x,1.0,0)
    }else{
      camTarget.current=new Vector3(...VIEWS[view])
      lookTarget.current=new Vector3(0,1.1,0)
    }
  },[view,focusZone,resetKey])

  useFrame(()=>{
    if(!camTarget.current)return
    camera.position.lerp(camTarget.current,0.09)
    if(ctl.current&&lookTarget.current){
      ctl.current.target.lerp(lookTarget.current,0.09)
      ctl.current.update()
    }
    if(camera.position.distanceTo(camTarget.current)<0.05)camTarget.current=null
  })
  return null
}

export default function City3D({marches,onPick,onAskDalila,dark=false}){
  const [mode,setMode]=useState('urgence')
  const [view,setView]=useState('vue')
  const [rot,setRot]=useState(false)
  const [showAllLabels,setShowAllLabels]=useState(false)
  const [spotlightUrgent,setSpotlightUrgent]=useState(false)
  const [focusZone,setFocusZone]=useState(null)
  const [expanded,setExpanded]=useState(false)
  const [resetKey,setResetKey]=useState(0)
  const [sel,setSel]=useState(null)
  const ctl=useRef()

  const {items,zones}=useMemo(()=>layout(marches,mode),[marches,mode])
  const critCount=useMemo(()=>marches.filter(m=>m.jours_j120!=null&&m.jours_j120<=15).length,[marches])
  const bg=dark?'#090d16':'#eef2f8'
  const padColor=dark?'#111827':'#f8fafc'
  const gridColor=dark?'#1e293b':'#d8e1ef'

  const Seg=({v,cur,set,l})=><button type="button" className={'seg'+(cur===v?' on':'')} onClick={()=>{setFocusZone(null);set(v)}}>{l}</button>

  return <div className={expanded?'c3-expanded':''}>
    <div className="c3-bar">
      <div className="c3-grp">
        <span className="mut">Caméra</span>
        <Seg v="vue" cur={view} set={setView} l="Isométrique"/>
        <Seg v="dessus" cur={view} set={setView} l="Aérienne"/>
        <Seg v="face" cur={view} set={setView} l="Face"/>
        <button type="button" className="seg" onClick={()=>{setFocusZone(null);setView('vue');setResetKey(k=>k+1)}} title="Recentrer">⟲</button>
      </div>
      <div className="c3-grp">
        <span className="mut">Hauteur</span>
        <Seg v="urgence" cur={mode} set={setMode} l="Urgence J120"/>
        <Seg v="duree" cur={mode} set={setMode} l="Durée"/>
      </div>
      <div className="c3-grp">
        <button type="button" className={'seg'+(spotlightUrgent?' on':'')} onClick={()=>setSpotlightUrgent(v=>!v)}>
          🔦 Projecteur ({critCount})
        </button>
        <button type="button" className={'seg'+(showAllLabels?' on':'')} onClick={()=>setShowAllLabels(v=>!v)}>
          {showAllLabels?'Étiquettes : Toutes':'Essentielles'}
        </button>
        <label className="c3-chk"><input type="checkbox" checked={rot} onChange={e=>setRot(e.target.checked)}/> Rotation</label>
        <button type="button" className="seg" onClick={()=>setExpanded(e=>!e)}>{expanded?'Réduire ✕':'Plein écran ⛶'}</button>
      </div>
    </div>

    <div className="city" style={{height:expanded?'76vh':'540px'}}>
      <Canvas shadows camera={{position:VIEWS.vue,fov:38}} dpr={[1,2]} onPointerMissed={()=>setSel(null)}>
        <color attach="background" args={[bg]}/>
        <fog attach="fog" args={[bg,22,48]}/>
        <ambientLight intensity={spotlightUrgent?0.2:(dark?0.5:0.75)}/>
        <hemisphereLight intensity={spotlightUrgent?0.3:(dark?0.55:0.85)} groundColor={dark?'#0f172a':'#cbd5e1'}/>
        <directionalLight position={[12,18,10]} intensity={spotlightUrgent?0.75:(dark?1.4:1.2)} castShadow shadow-mapSize={[1024,1024]}/>
        <directionalLight position={[-10,8,-10]} intensity={0.45} color="#6366f1"/>

        <Grid position={[0,-0.01,0]} args={[52,52]} cellSize={1.38} cellThickness={0.5} cellColor={gridColor}
          sectionSize={5.52} sectionThickness={1} sectionColor={dark?'#334155':'#cbd5e1'} fadeDistance={38} infiniteGrid/>

        {zones.map(z=>{
          const isFocused=focusZone?.name===z.name
          return <group key={z.name} position={[z.x,0,0]}>
            <RoundedBox position={[0,0.025,0]} args={[z.w,0.06,z.d]} radius={0.03} receiveShadow
              onClick={e=>{e.stopPropagation();setFocusZone(isFocused?null:z)}}>
              <meshStandardMaterial color={padColor} roughness={0.5} metalness={0.15} emissive={isFocused?'#4f46e5':'#000000'} emissiveIntensity={isFocused?0.2:0}/>
            </RoundedBox>
            <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.06,z.d/2-0.04]}>
              <planeGeometry args={[z.w-0.2,0.06]}/>
              <meshBasicMaterial color={isFocused?'#7c4dff':'#3b82f6'} transparent opacity={isFocused?0.95:0.65}/>
            </mesh>
            <Html position={[0,0.08,z.D/2+0.88]} center distanceFactor={14} style={{pointerEvents:'auto'}}>
              <button type="button" className={'zl-btn'+(isFocused?' on':'')} onClick={()=>setFocusZone(isFocused?null:z)} title="Zoomer sur cette zone">
                {z.name} · <span>{z.n}</span>
              </button>
            </Html>
          </group>
        })}

        {items.map(it=><Tower key={it.m.reference+it.m.date_ouverture} it={it} sel={sel} onSel={setSel} showAllLabels={showAllLabels} spotlightUrgent={spotlightUrgent} dark={dark}/>)}

        <ContactShadows position={[0,0.005,0]} opacity={dark?0.55:0.25} scale={42} blur={2.4} far={8}/>
        <OrbitControls ref={ctl} target={[0,1.1,0]} enablePan={false} autoRotate={rot&&view==='vue'&&!focusZone} autoRotateSpeed={0.45}
          maxPolarAngle={Math.PI/2.08} minDistance={4.5} maxDistance={32}/>
        <Rig view={view} focusZone={focusZone} resetKey={resetKey} ctl={ctl}/>
      </Canvas>

      {/* HUD flottant moderne */}
      <div className="c3-hud-tl">
        <b>{marches.length}</b> marchés en 3D · <span className="txt-crit"><b>{critCount}</b> critiques</span>
      </div>

      {!sel&&<div className="c3-hint">
        {focusZone?`Focus : ${focusZone.name} · ⟲ pour vue globale`:'Clic sur une tour pour inspecter · Clic sur une zone pour zoomer'}
      </div>}

      {sel&&<aside className="c3-panel">
        <button type="button" className="x" onClick={()=>setSel(null)}>✕</button>
        <span className="c3-badge" style={{background:color(sel.jours_j120)}}>{urgenceLabel(sel.jours_j120)}</span>
        <h3>{sel.reference}</h3>
        <p dir="auto">{sel.objet}</p>
        <dl>
          <dt>Statut</dt><dd>{sel.statut}</dd>
          <dt>Société</dt><dd>{sel.societe||'—'}</dd>
          <dt>Ouverture</dt><dd>{sel.date_ouverture||'—'}</dd>
          <dt>Validité (J120)</dt>
          <dd style={{color:color(sel.jours_j120),fontWeight:700}}>
            {sel.jours_j120==null?'—':sel.jours_j120<0?`dépassé de ${-sel.jours_j120} j`:`dans ${sel.jours_j120} j`}
          </dd>
          <dt>Durée contractuelle</dt><dd>{sel.delai_contractuel_jours||'—'} j</dd>
        </dl>
        <div style={{display:'grid',gap:8}}>
          <button type="button" className="btn" style={{padding:'9px 14px'}} onClick={()=>{onPick(sel);setExpanded(false)}}>Voir dans le registre</button>
          {onAskDalila&&<button type="button" className="chip" style={{width:'100%',textAlign:'center'}} onClick={()=>{onAskDalila(sel);setExpanded(false)}}>✨ Analyser avec Dalila IA</button>}
        </div>
      </aside>}
    </div>

    <div className="legend">
      <span><i style={{background:'#be123c'}}/>Dépassé</span>
      <span><i style={{background:'#ef4444'}}/>Critique ≤ 15 j</span>
      <span><i style={{background:'#f59e0b'}}/>Vigilance ≤ 45 j</span>
      <span><i style={{background:'#10b981'}}/>Confortable &gt; 45 j</span>
      <span><i style={{background:'#8b95a8'}}/>Sans J120</span>
    </div>
  </div>
}
