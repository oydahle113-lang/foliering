import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/GLTFLoader.js';
const KEY='folieplan_v1', $=id=>document.getElementById(id);
let db;try{db=JSON.parse(localStorage.getItem(KEY))}catch{}if(!db||!Array.isArray(db.projects)||!Array.isArray(db.films))db={projects:[],films:[]};
let active=null,selected='Panser',azimuth=0.65,elevation=0.34,distance=10,drag=null;
let imported=null, selectedMesh=null, importedMeshes=[], meshMappings={};
const scene=new THREE.Scene();scene.background=new THREE.Color('#14263a');const camera=new THREE.PerspectiveCamera(40,1,.1,100);const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;$('stage').prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xdcefff,0x27374a,2.4));const sun=new THREE.DirectionalLight(0xffffff,2.3);sun.position.set(5,9,7);scene.add(sun);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:'#182a3e',roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.72;scene.add(ground);
const car=new THREE.Group();scene.add(car);const meshes=new Map(), clickable=[];
function box(name,w,h,d,x,y,z,color='#8795a6'){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,metalness:.12,roughness:.55}));m.position.set(x,y,z);m.userData.part=name;car.add(m);if(name){if(!meshes.has(name))meshes.set(name,[]);meshes.get(name).push(m);clickable.push(m)}return m}
// +X front, +Z left. Geometry is intentionally generic and not dimensionally accurate.
box(null,5.8,.45,2.15,0,-.12,0,'#64788c');box('Panser',1.48,.12,2.06,2.13,.23,0);box('Tak',1.95,.12,1.96,-.28,1.56,0);
box('Fordør venstre',1.02,.87,.10,.35,.49,1.06);box('Bakdør venstre',.91,.87,.10,-.65,.49,1.06);box('Fordør høyre',1.02,.87,.10,.35,.49,-1.06);box('Bakdør høyre',.91,.87,.10,-.65,.49,-1.06);
box('Forskjerm venstre',.78,.62,.13,1.65,-.02,1.05);box('Forskjerm høyre',.78,.62,.13,1.65,-.02,-1.05);
box('Bakskjerm venstre',1.46,.58,.13,-2.04,-.02,1.05);box('Bakskjerm høyre',1.46,.58,.13,-2.04,-.02,-1.05);
box('Bakluke',.11,.65,2.1,-2.91,-.04,0);box('Støtfanger foran',.16,.24,2.23,2.94,-.38,0);box('Støtfanger bak',.16,.24,2.23,-2.99,-.38,0);
for(const side of [-1,1]){box(null,1.9,.7,.09,-.28,1.12,side*.99,'#9bbacc');box(null,1.36,.12,.1,-2.06,.26,side*1.02,'#455a70');for(const x of [-1.85,1.85]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.22,32),new THREE.MeshStandardMaterial({color:'#111a25',roughness:.9}));wheel.rotation.x=Math.PI/2;wheel.position.set(x,-.36,side*1.13);car.add(wheel);const hub=new THREE.Mesh(new THREE.CylinderGeometry(.26,.26,.235,32),new THREE.MeshStandardMaterial({color:'#a3b2c0',metalness:.65,roughness:.3}));hub.rotation.x=Math.PI/2;hub.position.copy(wheel.position);car.add(hub)}}
box(null,.08,.85,1.92,.77,1.08,0,'#a4c3d2');
function project(){return db.projects.find(p=>p.id===active)}function saveDB(){try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch{$('status').textContent='Lagring mislyktes';return false}}
async function pickProject(){const s=$('project');s.replaceChildren();if(!db.projects.length){s.add(new Option('Ingen prosjekter, opprett i hovedappen',''));return}for(const p of db.projects)s.add(new Option(`${p.name} · ${p.status}`,p.id));const requested=new URLSearchParams(location.search).get('project');active=db.projects.some(p=>p.id===requested)?requested:db.projects[0].id;s.value=active;await loadStoredModel();refresh()}
function pct(p){const a=Object.values(p.parts).filter(v=>v.film),b=a.filter(v=>v.length>0&&v.width>0);if(!a.length||a.length!==b.length)return null;const total=b.reduce((s,v)=>s+v.length*v.width,0);return total?Math.round(100*b.filter(v=>['Ferdig','Godkjent'].includes(v.status)).reduce((s,v)=>s+v.length*v.width,0)/total):null}
function refresh(){const p=project();if(!p)return;const partNames=Object.keys(p.parts);$('part').replaceChildren();for(const n of partNames)$('part').add(new Option(n,n));if(!p.parts[selected])selected=partNames[0];$('part').value=selected;const film=$('film');film.replaceChildren();film.add(new Option('Ingen folie',''));for(const f of db.films)film.add(new Option(`${f.maker} ${f.code} · ${f.name}`,f.id));$('film').value=p.parts[selected].film||'';$('partStatus').value=p.parts[selected].status;$('save').disabled=p.status==='Fullført';const n=pct(p);$('done').textContent=n===null?'–':n+' %';$('leftPct').textContent=n===null?'–':100-n+' %';$('fill').style.width=(n||0)+'%';$('hours').textContent=(p.hours||0).toLocaleString('nb-NO',{maximumFractionDigits:1})+' t';$('progressHint').textContent=n===null?'Legg inn kappemål og folievalg på alle planlagte deler for arealbasert fremdrift.':'Arealbasert fremdrift fra prosjektet.';
for(const [name,ms] of meshes){const v=p.parts[name];const f=db.films.find(f=>f.id===v?.film);const colored=$('mode').value==='planned'||['Ferdig','Godkjent'].includes(v?.status);for(const m of ms){m.material.color.set(f&&colored?f.color:'#8795a6');m.material.emissive.set(name===selected?'#203c45':'#000000')}}
if(imported)recolorImported(p);const host=$('parts');host.replaceChildren();for(const [name,v] of Object.entries(p.parts)){const row=document.createElement('div');row.className='partRow';const label=document.createElement('span');label.textContent=name+' · '+v.status;row.append(label);const btn=document.createElement('button');btn.textContent='Velg';btn.addEventListener('click',()=>{selected=name;refresh()});row.append(btn);host.append(row)}$('status').textContent=p.status==='Fullført'?'Prosjektet er fullført (lesemodus)':'Trykk på bilen for å velge del'}
$('project').addEventListener('change',e=>{active=e.target.value;selected='Panser';loadStoredModel().then(refresh)});$('part').addEventListener('change',e=>{selected=e.target.value;refresh()});$('mode').addEventListener('change',refresh);$('save').addEventListener('click',()=>{const p=project();if(!p||p.status==='Fullført')return;const v=p.parts[selected];v.film=$('film').value;v.status=$('partStatus').value;p.audit.push({date:new Date().toISOString(),text:`3D: ${selected} oppdatert`});if(saveDB()){refresh();$('status').textContent='Endring lagret'}});
const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();function hit(x,y){const r=renderer.domElement.getBoundingClientRect();pointer.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);const intersections=ray.intersectObjects(imported?importedMeshes:clickable);if(intersections.length){if(imported){selectedMesh=intersections[0].object;const mapped=meshMappings[selectedMesh.userData.meshKey];if(mapped)selected=mapped;$('modelInfo').textContent='Valgt flate: '+selectedMesh.userData.meshKey+(mapped?' → '+mapped:' (ikke koblet)')}else selected=intersections[0].object.userData.part;refresh()}}
function orient(){camera.position.set(distance*Math.sin(azimuth)*Math.cos(elevation),distance*Math.sin(elevation)+.6,distance*Math.cos(azimuth)*Math.cos(elevation));camera.lookAt(0,.3,0)}
renderer.domElement.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY};renderer.domElement.setPointerCapture(e.pointerId)});renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;azimuth-=dx*.009;elevation=Math.max(-.05,Math.min(1.2,elevation+dy*.007));drag.x=e.clientX;drag.y=e.clientY;orient()});renderer.domElement.addEventListener('pointerup',e=>{if(drag&&Math.hypot(e.clientX-drag.ox,e.clientY-drag.oy)<7)hit(e.clientX,e.clientY);drag=null});renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();distance=Math.max(5.5,Math.min(18,distance+e.deltaY*.012));orient()},{passive:false});
$('left').addEventListener('click',()=>{azimuth-=Math.PI/4;orient()});$('right').addEventListener('click',()=>{azimuth+=Math.PI/4;orient()});$('reset').addEventListener('click',()=>{azimuth=.65;elevation=.34;distance=10;orient()});
function resize(){const el=$('stage');const w=el.clientWidth,h=el.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()}new ResizeObserver(resize).observe($('stage'));orient();resize();renderer.setAnimationLoop(()=>renderer.render(scene,camera));pickProject();

// GLB files are stored in IndexedDB, separate from the small project metadata in localStorage.
const STORE='models', LIBRARY='library';
function openModelDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('folieplan_3d',2);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE);if(!d.objectStoreNames.contains(LIBRARY))d.createObjectStore(LIBRARY)};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function modelStorage(action,value){const db=await openModelDB();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,action==='get'?'readonly':'readwrite');const req=action==='get'?tx.objectStore(STORE).get(active):action==='put'?tx.objectStore(STORE).put(value,active):tx.objectStore(STORE).delete(active);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close()})}
function clearImported(){if(imported){scene.remove(imported);imported.traverse(o=>{if(o.isMesh){o.geometry?.dispose();const materials=Array.isArray(o.material)?o.material:[o.material];materials.forEach(m=>m?.dispose())}})}imported=null;importedMeshes=[];selectedMesh=null;meshMappings={};car.visible=true}
function recolorImported(p){for(const m of importedMeshes){const key=m.userData.meshKey,name=meshMappings[key],v=p.parts[name],f=db.films.find(f=>f.id===v?.film);const colored=$('mode').value==='planned'||['Ferdig','Godkjent'].includes(v?.status);const mat=m.material;if(mat?.color)mat.color.set(f&&colored?f.color:'#8795a6');if(mat?.emissive)mat.emissive.set(name===selected?'#203c45':'#000000')}}
async function displayGLB(blob,mappings={}){const url=URL.createObjectURL(blob);try{const gltf=await new GLTFLoader().loadAsync(url);clearImported();imported=gltf.scene;const bounds=new THREE.Box3().setFromObject(imported),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());if(!Number.isFinite(size.length())||size.length()===0)throw Error('Modellen har ingen synlig geometri');const scale=5.7/Math.max(size.x,size.y,size.z);imported.position.sub(center);const wrapper=new THREE.Group();wrapper.add(imported);wrapper.scale.setScalar(scale);imported=wrapper;scene.add(imported);car.visible=false;meshMappings={...mappings};let i=0;imported.traverse(o=>{if(o.isMesh){o.userData.meshKey=o.name||'Mesh '+(++i);if(importedMeshes.some(m=>m.userData.meshKey===o.userData.meshKey))o.userData.meshKey+=' #'+(++i);o.material=(Array.isArray(o.material)?o.material[0]:o.material).clone();importedMeshes.push(o)}});$('modelInfo').textContent='GLB lastet: '+importedMeshes.length+' flater. Trykk på Gjenkjenn deler automatisk.';refresh();showMappingReport()}finally{URL.revokeObjectURL(url)}}
async function loadStoredModel(){clearImported();try{const saved=await modelStorage('get');if(saved?.blob)await displayGLB(saved.blob,saved.mappings||{});else $('modelInfo').textContent='Standardbil vises. Ingen GLB lagret for dette prosjektet.'}catch(e){$('modelInfo').textContent='Kunne ikke laste GLB: '+e.message}}
$('glbFile').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;if(!file.name.toLowerCase().endsWith('.glb'))return $('modelInfo').textContent='Velg en .glb-fil';if(file.size>30000000)return $('modelInfo').textContent='Maks 30 MB per GLB i denne prototypen';try{await displayGLB(file);await modelStorage('put',{blob:file,mappings:{}});$('modelInfo').textContent='GLB importert og lagret lokalt: '+file.name}catch(err){$('modelInfo').textContent='Importfeil: '+err.message}e.target.value=''});
$('mapMesh').addEventListener('click',async()=>{if(!imported||!selectedMesh)return $('modelInfo').textContent='Trykk først på en flate i GLB-modellen';if(project()?.status==='Fullført')return $('modelInfo').textContent='Gjenåpne prosjektet før endringer';meshMappings[selectedMesh.userData.meshKey]=selected;const saved=await modelStorage('get');if(saved){saved.mappings={...meshMappings};await modelStorage('put',saved)}refresh();showMappingReport();$('modelInfo').textContent=selectedMesh.userData.meshKey+' koblet til '+selected});
$('clearMapping').addEventListener('click',async()=>{if(!imported||!confirm('Fjerne alle koblinger mellom GLB-flater og bildeler?'))return;meshMappings={};const saved=await modelStorage('get');if(saved){saved.mappings={};await modelStorage('put',saved)}refresh();showMappingReport()});
$('genericModel').addEventListener('click',()=>{clearImported();$('modelInfo').textContent='Standardbil vises. Lagret GLB beholdes.';refresh()});
$('removeModel').addEventListener('click',async()=>{if(!confirm('Slette lagret GLB for dette prosjektet?'))return;await modelStorage('delete');clearImported();$('modelInfo').textContent='Lagret GLB fjernet';refresh()});

// Conservative name-based recognition. Never infer exact body panels from geometry alone.
function recognize(key){
 const n=key.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_\-.]/g,' ').replace(/([a-z])(\d)/g,'$1 $2');
 const has=re=>re.test(n);
 const left=has(/\b(left|lhs|lh|venstre|links|izquierda|gauche|fl|rl)\b/);
 const right=has(/\b(right|rhs|rh|hoyre|høyre|rechts|derecha|droite|fr|rr)\b/);
 const front=has(/\b(front|fore|fremre|foran|vorne|avant|delantera|fl|fr)\b/);
 const rear=has(/\b(rear|back|bakre|bak|hinten|arriere|trasera|rl|rr)\b/);
 if(has(/\b(hood|bonnet|panser|motorhaube|capot|cofre)\b/))return 'Panser';
 if(has(/\b(roof|tak|dach|toit|techo)\b/)&&!has(/rack|rail|window|glass|sunroof/))return 'Tak';
 if(has(/\b(tailgate|tail gate|bakluke|heckklappe|hayon|porton|boot lid|trunk lid)\b/))return 'Bakluke';
 if(has(/\b(bumper|stotfanger|stoßfanger|parachoques|pare chocs)\b/))return front&&!rear?'Støtfanger foran':rear&&!front?'Støtfanger bak':null;
 if(has(/\b(door|doors|dor|dør|tuer|tur|tür|porte|puerta)\b/)&&!has(/handle|hinge|glass|window|trim|mirror/)){
  if(left===right||front===rear)return null;
  return (front?'Fordør ':'Bakdør ')+(left?'venstre':'høyre');
 }
 if(has(/\b(fender|wing|quarter panel|skjerm|kotflugel|kotflügel|aile|aleta|mudguard)\b/)&&!has(/liner|trim|flare/)){
  if(left===right||front===rear)return null;
  return (front?'Forskjerm ':'Bakskjerm ')+(left?'venstre':'høyre');
 }
 return null;
}
async function storeMappings(){const saved=await modelStorage('get');if(saved){saved.mappings={...meshMappings};await modelStorage('put',saved)}}
function showMappingReport(){const report=$('mappingReport');report.replaceChildren();const total=importedMeshes.length,mapped=importedMeshes.filter(m=>meshMappings[m.userData.meshKey]).length;const title=document.createElement('p');title.textContent=`${mapped} av ${total} flater koblet. Ukjente flater beholdes uten deltilknytning.`;report.append(title);for(const m of importedMeshes.slice(0,60)){const line=document.createElement('div');line.className='partRow';const name=document.createElement('span');name.textContent=m.userData.meshKey+' → '+(meshMappings[m.userData.meshKey]||'Ikke koblet');line.append(name);const b=document.createElement('button');b.textContent='Velg';b.addEventListener('click',()=>{selectedMesh=m;selected=meshMappings[m.userData.meshKey]||selected;refresh();$('modelInfo').textContent='Valgt flate: '+m.userData.meshKey});line.append(b);report.append(line)}}
$('autoMap').addEventListener('click',async()=>{
 if(!imported)return $('modelInfo').textContent='Importer en GLB-modell først';
 if(project()?.status==='Fullført')return $('modelInfo').textContent='Gjenåpne prosjektet før endringer';
 let added=0;for(const m of importedMeshes){const key=m.userData.meshKey;if(meshMappings[key])continue;const parentName=m.parent?.name||'';const found=recognize(key)||recognize(parentName);if(found&&project().parts[found]){meshMappings[key]=found;added++}}
 await storeMappings();refresh();showMappingReport();$('modelInfo').textContent=`${added} nye flater gjenkjent ut fra navn. Kontroller koblingene før bruk.`;
});

// Shared library is local to this browser/origin. Each project gets its own model copy.
async function libraryStore(action,key,value){const d=await openModelDB();return new Promise((resolve,reject)=>{const tx=d.transaction(LIBRARY,action==='get'||action==='all'?'readonly':'readwrite');const store=tx.objectStore(LIBRARY);const req=action==='all'?store.getAll():action==='get'?store.get(key):action==='put'?store.put(value,key):store.delete(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.oncomplete=()=>d.close()})}
async function refreshLibrary(){
 const rows=await libraryStore('all');
 const makeFilter=$('libraryMakeFilter'),yearFilter=$('libraryYearFilter');
 const prevMake=makeFilter.value,prevYear=yearFilter.value;
 makeFilter.replaceChildren(new Option('Alle merker',''));yearFilter.replaceChildren(new Option('Alle år',''));
 for(const make of [...new Set(rows.map(x=>x.make).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nb')))makeFilter.add(new Option(make,make));
 for(const year of [...new Set(rows.map(x=>x.year).filter(Boolean))].sort((a,b)=>Number(b)-Number(a)))yearFilter.add(new Option(year,year));
 makeFilter.value=[...makeFilter.options].some(x=>x.value===prevMake)?prevMake:'';
 yearFilter.value=[...yearFilter.options].some(x=>x.value===prevYear)?prevYear:'';
 const q=$('librarySearch').value.trim().toLocaleLowerCase('nb');
 const from=Number($('libraryYearFrom').value)||0,to=Number($('libraryYearTo').value)||9999;
 const visible=rows.filter(x=>{
  const year=Number(x.year);
  return (!makeFilter.value||x.make===makeFilter.value)&&(!yearFilter.value||x.year===yearFilter.value)&&(!($('libraryYearFrom').value||$('libraryYearTo').value)||(Number.isFinite(year)&&year>=from&&year<=to))&&[x.make,x.model,x.year,x.variant].join(' ').toLocaleLowerCase('nb').includes(q);
 });
 const sort=$('librarySort').value;
 visible.sort((a,b)=>sort==='year'?(Number(b.year)||0)-(Number(a.year)||0):sort==='updated'?String(b.updated||'').localeCompare(String(a.updated||'')):[a.make,a.model,a.year,a.variant].join(' ').localeCompare([b.make,b.model,b.year,b.variant].join(' '),'nb'));
 const select=$('libraryChoice'),old=select.value;select.replaceChildren();select.add(new Option(visible.length?'Velg bilmodell':'Ingen treff',''));
 for(const item of visible)select.add(new Option([item.make,item.model,item.year,item.variant].filter(Boolean).join(' · '),item.id));
 select.value=visible.some(x=>x.id===old)?old:'';
 const cards=$('libraryCards');cards.replaceChildren();
 for(const item of visible){
  const card=document.createElement('button');card.type='button';card.className='libraryCard';card.setAttribute('aria-pressed',String(item.id===select.value));
  if(item.thumbnail){const img=document.createElement('img');img.src=item.thumbnail;img.alt='3D-forhåndsvisning av '+item.make+' '+item.model;img.loading='lazy';card.append(img)}
  else{const empty=document.createElement('div');empty.className='thumbEmpty';empty.textContent='Ingen miniatyr';card.append(empty)}
  const caption=document.createElement('span');caption.className='caption';caption.textContent=[item.make,item.model].filter(Boolean).join(' ');
  const detail=document.createElement('small');detail.textContent=[item.year,item.variant].filter(Boolean).join(' · ');caption.append(detail);card.append(caption);
  card.addEventListener('click',()=>{select.value=item.id;cards.querySelectorAll('.libraryCard').forEach(b=>b.setAttribute('aria-pressed',String(b===card)));$('libraryInfo').textContent='Valgt: '+[item.make,item.model,item.year,item.variant].filter(Boolean).join(' · ')});
  cards.append(card);
 }
 $('libraryCount').textContent=`Viser ${visible.length} av ${rows.length} lagrede modeller.`;
 $('libraryInfo').textContent=rows.length?'Velg en modell for å bruke den i prosjektet.':'Biblioteket er tomt. Importer en GLB og lagre den her.';
}
for(const id of ['librarySearch','libraryMakeFilter','libraryYearFilter','libraryYearFrom','libraryYearTo','librarySort'])$(id).addEventListener(['librarySearch','libraryYearFrom','libraryYearTo'].includes(id)?'input':'change',()=>refreshLibrary().catch(e=>$('libraryInfo').textContent=e.message));
$('saveLibrary').addEventListener('click',async()=>{if(!imported||!active)return $('libraryInfo').textContent='Importer eller åpne en GLB-modell først.';const make=$('libMake').value.trim(),model=$('libModel').value.trim(),year=$('libYear').value.trim(),variant=$('libVariant').value.trim();if(!make||!model)return $('libraryInfo').textContent='Fyll inn bilmerke og modell.';const saved=await modelStorage('get');if(!saved?.blob)return $('libraryInfo').textContent='Denne modellen er ikke lagret på prosjektet. Importer GLB først.';const rows=await libraryStore('all');const duplicate=rows.find(x=>[x.make,x.model,x.year,x.variant].join('|').toLowerCase()===[make,model,year,variant].join('|').toLowerCase());if(duplicate&&!confirm('Bilvarianten finnes allerede. Erstatte biblioteksmodellen?'))return;const id=duplicate?.id||crypto.randomUUID();const thumbnail=captureThumbnail();await libraryStore('put',id,{id,make,model,year,variant,blob:saved.blob,mappings:{...meshMappings},thumbnail,updated:new Date().toISOString()});await refreshLibrary();$('libraryChoice').value=id;$('libraryInfo').textContent='Modellen er lagret i det felles biblioteket.'});
$('useLibrary').addEventListener('click',async()=>{const id=$('libraryChoice').value;if(!id||!active)return;const item=await libraryStore('get',id);if(!item)return;if(project()?.status==='Fullført')return $('libraryInfo').textContent='Gjenåpne prosjektet før du bytter bilmodell.';if(!confirm(`Bruke ${item.make} ${item.model} i prosjektet? Dette erstatter prosjektets gjeldende GLB, men ikke prosjektdata.`))return;try{await displayGLB(item.blob,item.mappings);await modelStorage('put',{blob:item.blob,mappings:{...item.mappings}});if(!item.thumbnail){item.thumbnail=captureThumbnail();await libraryStore('put',id,item);await refreshLibrary();$('libraryChoice').value=id;}$('libraryInfo').textContent='Biblioteksmodell koblet til prosjektet. Senere endringer i biblioteket endrer ikke denne kopien.'}catch(e){$('libraryInfo').textContent='Kunne ikke åpne modellen: '+e.message}});
$('deleteLibrary').addEventListener('click',async()=>{const id=$('libraryChoice').value;if(!id)return;if(!confirm('Slette modellen fra biblioteket? Prosjekter som allerede bruker modellen beholder sin kopi.'))return;await libraryStore('delete',id);await refreshLibrary()});
refreshLibrary().catch(e=>$('libraryInfo').textContent='Biblioteket kunne ikke åpnes: '+e.message);

// Capture a small preview of the currently visible 3D model, including the camera angle.
function captureThumbnail(){
 try{
  renderer.render(scene,camera);
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=200;
  const ctx=canvas.getContext('2d');ctx.drawImage(renderer.domElement,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',0.78);
 }catch(e){console.warn('Miniatyr kunne ikke opprettes',e);return null}
}
$('libraryChoice').addEventListener('change',()=>{
 const value=$('libraryChoice').value;
 $('libraryCards').querySelectorAll('.libraryCard').forEach((b,i)=>b.setAttribute('aria-pressed',String($('libraryChoice').options[i+1]?.value===value)));
});

$('clearYearFilters').addEventListener('click',()=>{$('libraryYearFilter').value='';$('libraryYearFrom').value='';$('libraryYearTo').value='';refreshLibrary()});


// Sketchfab search: vehicle category, relevant names, paging and preview.
(function(){
 const target=document.getElementById('libraryChoice');if(!target)return;
 const panel=document.createElement('section');panel.id='sketchfab-search';
 panel.style.cssText='padding:15px;margin:14px 0;border:1px solid #56718a;border-radius:12px;background:#1b324a';
 panel.innerHTML=`<h3>Finn gratis 3D-bilmodell (Sketchfab)</h3>
 <label for="sf-query">Bilmerke, modell og årsmodell</label><input id="sf-query" type="search" value="Toyota Hilux 2022" maxlength="100" style="width:100%;padding:9px">
 <label style="display:block;margin-top:8px"><input id="sf-exact" type="checkbox" checked> Vis bare treff som inneholder bilmerke og modell</label>
 <button type="button" id="sf-search" style="margin-top:9px">Søk etter bilmodeller</button>
 <p id="sf-status" role="status" aria-live="polite"></p><div id="sf-results"></div>
 <button type="button" id="sf-more" hidden>Hent flere treff</button>
 <iframe id="sf-preview" title="Sketchfab 3D-forhåndsvisning" hidden loading="lazy" allow="autoplay;fullscreen;xr-spatial-tracking" allowfullscreen style="width:100%;height:380px;border:0;margin-top:12px"></iframe>
 <p style="font-size:12px">Modellene vises fra Sketchfab. Kontroller lisensen før nedlasting. Forhåndsvisningen er ikke koblet til kappemål.</p>`;
 const parent=target.closest('.card')||target.parentElement;parent.insertAdjacentElement('afterend',panel);
 const el=id=>panel.querySelector('#'+id),button=el('sf-search'),more=el('sf-more');
 let next=null,terms=[],year='',query='',seen=new Set(),page=0,found=0;
 const normalize=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 function relevant(model){if(!el('sf-exact').checked)return true;
  const text=normalize([model.name,model.description,(model.tags||[]).map(t=>typeof t==='string'?t:t.name).join(' ')].join(' '));
  return terms.every(t=>text.includes(t));
 }
 function card(model){const row=document.createElement('div');row.style.cssText='padding:12px 0;border-bottom:1px solid #456078';
  const title=document.createElement('strong');title.textContent=model.name||'Uten navn';
  const info=document.createElement('p');info.style.fontSize='12px';info.textContent='Lisens: '+(model.license?.label||model.license?.slug||'Se Sketchfab')+' | Skaper: '+(model.user?.displayName||model.user?.username||'Ukjent');
  const thumbs=model.thumbnails?.images||[];const thumb=thumbs.find(t=>t.width>=200)||thumbs[0];
  if(thumb?.url?.startsWith('https://')){const image=document.createElement('img');image.src=thumb.url;image.alt='Bilde av '+(model.name||'3D-modell');image.loading='lazy';image.style.cssText='display:block;max-width:240px;width:100%;max-height:140px;object-fit:contain';row.append(image)}
  const preview=document.createElement('button');preview.type='button';preview.textContent='Vis 3D';preview.addEventListener('click',()=>{el('sf-preview').src='https://sketchfab.com/models/'+model.uid+'/embed';el('sf-preview').hidden=false;el('sf-preview').scrollIntoView({behavior:'smooth',block:'nearest'})});
  const link=document.createElement('a');link.href='https://sketchfab.com/models/'+model.uid;link.target='_blank';link.rel='noopener noreferrer';link.textContent=' Åpne / last ned';link.style.color='#8feaff';
  row.append(title,info,preview,link);el('sf-results').append(row);
 }
 async function load(reset){if(reset){query=el('sf-query').value.trim();const tokens=normalize(query).split(' ').filter(Boolean);year=tokens.find(t=>/^20\d{2}$/.test(t))||'';terms=tokens.filter(t=>t!==year);seen=new Set();found=0;page=0;next=null;el('sf-results').replaceChildren();el('sf-preview').hidden=true;el('sf-preview').removeAttribute('src')}
  if(query.length<2){el('sf-status').textContent='Skriv minst to tegn.';return}
  button.disabled=true;more.disabled=true;el('sf-status').textContent='Søker etter kjøretøy...';
  try{
   let url;if(next){url=new URL(next);if(url.origin!=='https://api.sketchfab.com')throw Error('Ugyldig sideadresse')}
   else{url=new URL('https://api.sketchfab.com/v3/search');url.searchParams.set('type','models');url.searchParams.set('q',query);url.searchParams.set('downloadable','true');url.searchParams.set('categories','cars-vehicles');url.searchParams.set('count','24')}
   const response=await fetch(url.toString(),{headers:{Accept:'application/json'}});if(!response.ok)throw Error('HTTP '+response.status);
   const data=await response.json();let models=Array.isArray(data.results)?data.results:Array.isArray(data.results?.models)?data.results.models:[];
   models=models.filter(m=>m&&/^[a-f0-9]{32}$/i.test(m.uid||'')&&!seen.has(m.uid));
   models.sort((a,b)=>{const score=m=>{const n=normalize(m.name),q=normalize(query);return (n.includes(q)?8:0)+terms.reduce((sum,t)=>sum+(n.includes(t)?3:0),0)+(year&&n.includes(year)?2:0)};return score(b)-score(a)});
   for(const m of models){seen.add(m.uid);if(relevant(m)){card(m);found++}}
   next=typeof data.next==='string'?data.next:null;page++;
   more.hidden=!next;el('sf-status').textContent=found+' relevante modeller vist etter '+page+' side(r).'+(next?' Hent flere for å se flere treff.':' Ingen flere sider.')+(found===0?' Prøv å fjerne avkrysningen for streng filtrering.':'');
  }catch(error){el('sf-status').textContent='Søket kunne ikke fullføres. Bruk Sketchfab direkte:';more.hidden=true;
   const link=document.createElement('a');link.href='https://sketchfab.com/search?type=models&features=downloadable&q='+encodeURIComponent(query);link.target='_blank';link.rel='noopener noreferrer';link.textContent='Søk på Sketchfab';link.style.color='#8feaff';el('sf-results').append(link);
  }finally{button.disabled=false;more.disabled=false}
 }
 button.addEventListener('click',()=>load(true));more.addEventListener('click',()=>load(false));el('sf-query').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();load(true)}});el('sf-exact').addEventListener('change',()=>{if(query)load(true)});
})();
