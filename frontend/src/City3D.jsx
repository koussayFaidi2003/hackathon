import {useEffect,useMemo,useRef,useState} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {ContactShadows,Html,OrbitControls,RoundedBox} from '@react-three/drei'
import {Vector3} from 'three'

const SP=1.3
const VIEWS={vue:[10,8,13],dessus:[0,20,.01],face:[0,3.2,15]}
const color=j=>j==null?'#8b95a8':j<0?'#8e1b2c':j<=15?'#e5383b':j<=45?'#f0a000':'#18b25a'
const short=r=>(String(r).match(/\d+\/\d{4}/)||[r])[0]
const height=(m,mode,maxD)=>mode==='duree'?.7+3.3*Math.pow((m.delai_contractuel_jours||30)/maxD,.6)
  :(m.jours_j120==null?.5:m.jours_j120<0?4.2:4.2-Math.min(m.jours_j120,120)/120*3.7)

function layout(ms,mode){
  const g={};ms.forEach(m=>(g[m.statut]??=[]).push(m))
  const maxD=Math.max(1,...ms.map(m=>m.delai_contractuel_jours||0));let off=0;const items=[],zones=[]
  Object.entries(g).sort((a,b)=>b[1].length-a[1].length).forEach(([name,l])=>{
    l.sort((a,b)=>(a.jours_j120??1e9)-(b.jours_j120??1e9))   // les plus urgents devant
    const c=Math.ceil(Math.sqrt(l.length)),r=Math.ceil(l.length/c),W=c*SP,D=r*SP
    l.forEach((m,i)=>items.push({m,x:off+(i%c+.5)*SP,z:(Math.floor(i/c)+.5)*SP-D/2,h:height(m,mode,maxD)}))
    zones.push({name,n:l.length,x:off+W/2,w:W+.5,d:D+.5,D});off+=W+1.5})
  const s=(off-1.5)/2
  return {items:items.map(i=>({...i,x:i.x-s})),zones:zones.map(z=>({...z,x:z.x-s}))}
}

function Tower({it,sel,onSel}){
  const g=useRef(),[hov,setHov]=useState(false),cur=useRef(.01),{m,x,z,h}=it,c=color(m.jours_j120),on=sel?.reference===m.reference
  useFrame(()=>{cur.current+=(h-cur.current)*.09;if(g.current)g.current.scale.y=cur.current})
  const dim=sel&&!on
  return <group position={[x,0,z]}>
    <group ref={g} scale={[1,.01,1]}><RoundedBox position={[0,.5,0]} args={[.9,1,.9]} radius={.07} smoothness={3}
      onClick={e=>{e.stopPropagation();onSel(on?null:m)}} onPointerOver={e=>{e.stopPropagation();setHov(true);document.body.style.cursor='pointer'}} onPointerOut={()=>{setHov(false);document.body.style.cursor=''}}>
      <meshStandardMaterial color={c} roughness={.35} metalness={.1} emissive={c} emissiveIntensity={hov||on?.55:.08} transparent opacity={dim?.3:1}/></RoundedBox></group>
    <Html position={[0,h+.3,0]} center distanceFactor={13} zIndexRange={[5,0]} style={{pointerEvents:'none',opacity:dim?.3:1}}><div className={'lab'+(on||hov?' on':'')}>{short(m.reference)}</div></Html>
  </group>
}

function Rig({view,ctl}){
  const {camera}=useThree(),t=useRef(null)
  useEffect(()=>{t.current=new Vector3(...VIEWS[view])},[view])
  useFrame(()=>{if(!t.current)return;camera.position.lerp(t.current,.08);if(camera.position.distanceTo(t.current)<.05)t.current=null;ctl.current?.update()})
  return null
}

export default function City3D({marches,onPick}){
  const [mode,setMode]=useState('urgence'),[view,setView]=useState('vue'),[rot,setRot]=useState(true),[sel,setSel]=useState(null),ctl=useRef()
  const {items,zones}=useMemo(()=>layout(marches,mode),[marches,mode])
  const Seg=({v,cur,set,l})=><button className={'seg'+(cur===v?' on':'')} onClick={()=>set(v)}>{l}</button>
  return <div>
    <div className="c3-bar"><span className="mut">Vue</span><Seg v="vue" cur={view} set={setView} l="Ensemble"/><Seg v="dessus" cur={view} set={setView} l="Dessus"/><Seg v="face" cur={view} set={setView} l="Face"/>
      <span className="mut" style={{marginLeft:14}}>Hauteur</span><Seg v="urgence" cur={mode} set={setMode} l="Urgence J120"/><Seg v="duree" cur={mode} set={setMode} l="Durée du marché"/>
      <label style={{marginLeft:14}}><input type="checkbox" checked={rot} onChange={e=>setRot(e.target.checked)}/> Rotation</label></div>
    <div className="city"><Canvas camera={{position:VIEWS.vue,fov:42}} dpr={[1,2]} onPointerMissed={()=>setSel(null)}>
      <hemisphereLight intensity={.9} groundColor="#9aa7c0"/><directionalLight position={[8,14,8]} intensity={1.2}/>
      {zones.map(z=><group key={z.name} position={[z.x,0,0]}>
        <mesh rotation={[-Math.PI/2,0,0]} position={[0,.01,0]}><planeGeometry args={[z.w,z.d]}/><meshBasicMaterial color="#2f5bea" transparent opacity={.08}/></mesh>
        <Html position={[0,.02,z.D/2+.9]} center distanceFactor={13} style={{pointerEvents:'none'}}><div className="zl">{z.name} · {z.n}</div></Html></group>)}
      {items.map(it=><Tower key={it.m.reference+it.m.date_ouverture} it={it} sel={sel} onSel={setSel}/>)}
      <ContactShadows position={[0,0,0]} opacity={.35} scale={40} blur={2.4} far={6}/>
      <OrbitControls ref={ctl} target={[0,1.2,0]} enablePan={false} autoRotate={rot&&view==='vue'} autoRotateSpeed={.5} maxPolarAngle={Math.PI/2.05} minDistance={5} maxDistance={30}/>
      <Rig view={view} ctl={ctl}/>
    </Canvas>
    {sel&&<aside className="c3-panel"><button className="x" onClick={()=>setSel(null)}>✕</button><h3>{sel.reference}</h3><p dir="auto">{sel.objet}</p>
      <dl><dt>Statut</dt><dd>{sel.statut}</dd><dt>Société</dt><dd>{sel.societe||'—'}</dd><dt>Ouverture</dt><dd>{sel.date_ouverture||'—'}</dd>
        <dt>Fin validité (J120)</dt><dd style={{color:color(sel.jours_j120),fontWeight:700}}>{sel.jours_j120==null?'—':sel.jours_j120<0?`dépassé de ${-sel.jours_j120} j`:`dans ${sel.jours_j120} j`}</dd>
        <dt>Durée contractuelle</dt><dd>{sel.delai_contractuel_jours||'—'} j</dd></dl>
      <button className="btn" onClick={()=>onPick(sel)}>Voir dans le tableau</button></aside>}
    </div>
    <div className="legend"><span><i style={{background:'#e5383b'}}/>J120 ≤ 15 j</span><span><i style={{background:'#f0a000'}}/>≤ 45 j</span><span><i style={{background:'#18b25a'}}/>&gt; 45 j</span><span><i style={{background:'#8e1b2c'}}/>dépassé</span><span><i style={{background:'#8b95a8'}}/>sans J120</span>
      <span className="mut">· les plus urgents sont devant · clic = fiche · les filtres du tableau agissent sur la ville</span></div>
  </div>
}
