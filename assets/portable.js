// Browser-local library. Only static assets are requested from GitHub.
const audioURLs=new Map(), artURLs=new Map(),dbName='MeetCue-v1'
let db,model,base,personal,XY,libraryKey,originalFiles=[]
function runDB(mode,fn){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('library',mode),req=fn(tx.objectStore('library'))
 tx.oncomplete=()=>resolve(req?.result)
 tx.onabort=()=>reject(tx.error||Error('Storage unavailable'))
 })
}
const readDB=k=>runDB('readonly',s=>s.get(k))
async function database(){
 db=await new Promise((resolve,reject)=>{
 const r=indexedDB.open(dbName,1)
 r.onupgradeneeded=()=>r.result.createObjectStore('library')
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
 })
}
async function unpack(file){
 if((await file.slice(0,4).text())!=='MCQ1')throw Error('Choose a MeetCue library file.')
 const n=new DataView(await file.slice(-4).arrayBuffer()).getUint32(0,true)
 if(n>20000000||n>file.size-8)throw Error('Incomplete library file.')
 const x=JSON.parse(await file.slice(-4-n,-4).text())
 if(!Array.isArray(x.tracks)||!x.tracks.length||!x.tracks.every(t=>typeof t.id==='string'&&/^[0-9a-z]+$/.test(t.id)&&t.traits.length===8&&t.traits.every(Number.isFinite)&&typeof t.title==='string'&&typeof t.artist==='string'&&typeof t.album==='string'&&t.offset.length===3&&t.offset.every(Number.isSafeInteger)&&t.wave.length===120&&t.wave.every(Number.isFinite)&&Number.isFinite(t.seconds)&&atob(t.features).length===2560))throw Error('Invalid MeetCue file.')
 const ids=new Set(x.tracks.map(t=>t.id))
 const valid=e=>ids.has(e.a)&&(!e.b||ids.has(e.b))&&['a','b','tie','skip','like','pass','neither'].includes(e.out)
 if(!x.priorVotes.every(valid)||!x.events.every(valid))throw Error('Invalid vote data.')
 return x
}
function norm(x){
 const mag=Math.sqrt(dot(x,x))||1
 return x.map(v=>v/mag)
}
function dot(x,y){let a=0;for(let i=0;i<x.length;i++)a+=x[i]*y[i];return a}
function average(rows){
 const m=new Float64Array(rows[0].length)
 for(const x of rows)for(let j=0;j<m.length;j++)m[j]+=x[j]/rows.length
 return m
}
function setup(rows){
 const traits=rows.map(t=>t.traits),mean=average(traits)
 const sd=average(traits.map(x=>x.map((v,j)=>(v-mean[j])**2))).map(x=>Math.sqrt(x)||1)
 const emb=rows.map(t=>personal?Float64Array.from(atob(t.features),c=>c.charCodeAt(0)<<24>>24):Float64Array.from(t.signature))
 const avg=average(emb)
 return emb.map((x,i)=>{
  let centered=x.map((v,k)=>v-avg[k])
  const a=norm(centered.slice(0,x.length/2)),b=norm(centered.slice(x.length/2))
  return Float64Array.from([...traits[i].map((v,k)=>.32*Math.min(3,Math.max(-3,(v-mean[k])/sd[k]))),...a.map(v=>1.6*v),...b.map(v=>.8*v),1])
 })
}
let discoveryVotes=[]
function retrain(events,revision){
 if(!discoveryVotes.length)return trainCore(events,revision)
 const count=base.tracks.length
 const r=trainCore([...events,...discoveryVotes],revision)
 r.events=events
 r.discovery=discoveryVotes
 r.tracks=r.tracks.slice(0,count-discoveryVotes.length)
 const valid=new Set(r.tracks.map(t=>t.id))
 for(const c of r.clusters){c.examples=c.examples.filter(i=>valid.has(i));c.matches=c.matches.filter(i=>valid.has(i))}
 r.clusters=r.clusters.filter(c=>c.examples.length)
 return r
}
function trainCore(events,revision){
 const tracks=base.tracks,idx=new Map(tracks.map((t,i)=>[t.id,i])),singles=new Map(),duels=new Map(),skips=new Set()
 for(const e of [...base.priorVotes,...events]){
  if(!idx.has(e.a)||e.b&&!idx.has(e.b))continue
  if(e.out==='skip'){if(!e.b)skips.add(e.a);continue}
  if(e.b)duels.set([e.a,e.b].sort().join('/'),e)
  else singles.set(e.a,e.out)
 }
 const obs=[]
 for(const [id,out] of singles)obs.push([XY[idx.get(id)],+(out==='like'),2])
 for(const e of duels.values()){
  const a=XY[idx.get(e.a)],b=XY[idx.get(e.b)]
  if(e.out==='neither')obs.push([a,0,.65],[b,0,.65])
  else obs.push([a.map((v,k)=>v-b[k]),{a:1,b:0,tie:.5}[e.out],(e.out==='tie'?.35:1)*(e.pool?.75:1)])
 }
 // Full-batch regularized logistic regression, including pair differences.
 const w=new Float64Array(XY[0].length)
 const step=1/(2+obs.reduce((n,[x,y,q])=>n+q*dot(x,x)/4,0))
 for(let it=0;it<65;it++){
  const g=w.map(v=>2*v)
  for(const [x,y,q] of obs){
   let r=q*(1/(1+Math.exp(-dot(x,w)))-y)
   for(let j=0;j<w.length;j++)g[j]+=r*x[j]
  }
  for(let j=0;j<w.length;j++)w[j]-=g[j]*step
 }
 const scores=XY.map(x=>dot(x,w)),clusters=[]
 const mid=8+(w.length-9)/2
 const unit=XY.map(x=>norm(x.slice(8,mid)))
 for(const kind of ['like','pass']){
  const js=tracks.map((t,i)=>i).filter(i=>singles.get(tracks[i].id)===kind)
  if(js.length<3)continue
  let centers=[unit[js[0]]]
  while(centers.length<Math.min(4,1+Math.floor(js.length/6))){
   let best=Infinity,pick
   for(let i of js){const sim=Math.max(...centers.map(c=>dot(unit[i],c)));if(sim<best){best=sim;pick=i}}
   if(best>.99999)break
   centers.push(unit[pick])
  }
  let groups
  for(let k=0;k<8;k++){
   groups=centers.map(()=>[])
   for(const i of js){let sim=centers.map(c=>dot(unit[i],c));groups[sim.indexOf(Math.max(...sim))].push(i)}
   centers=groups.map((g,j)=>g.length?norm(average(g.map(i=>unit[i]))):centers[j])
  }
  groups.forEach((g,j)=>{
   if(!g.length)return
   const traits=Array.from(average(g.map(i=>XY[i].slice(0,8))),(v,k)=>[base.names[k],v]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,2)
   const matches=unit.map((u,i)=>[tracks[i].id,dot(u,centers[j])]).filter(x=>!singles.has(x[0])).sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0])
   clusters.push({kind,traits,matches,examples:g.map(i=>tracks[i].id)})
  })
 }
 const view=tracks.map((t,i)=>{
  let evidence=Array(10).fill(0)
  w.forEach((v,k)=>{if(k<w.length-1)evidence[k<8?k:k<mid?8:9]+=v*XY[i][k]})
  const rank=Math.round(100*scores.reduce((n,s)=>n+(s<scores[i]?1:s===scores[i]?.5:0),0)/scores.length)
  return {...t,label:singles.get(t.id),skip:skips.has(t.id),rank,evidence}
 })
 return {tracks:view,events,revision,clusters,duels:[...duels.values()],weights:Array.from(w.slice(0,8)),names:[...base.names,'Overall sound','Sound variation']}
}
async function browserRequest(path,d){
 if(path==='state')return model
 const events=model.events.slice()
 if(d.undo)events.pop()
 else events.push({...d,time:Math.floor(Date.now()/1000)})
 const fresh=retrain(events,model.revision+1)
 await new Promise((resolve,reject)=>{
  const tx=db.transaction('library','readwrite'),s=tx.objectStore('library'),read=s.get(libraryKey)
  read.onsuccess=()=>{
   if((read.result?.revision||0)!==d.revision){tx.abort();return}
   s.put({events,revision:fresh.revision},libraryKey)
  }
  tx.oncomplete=resolve;tx.onabort=()=>reject(Error('Could not save. Reload to check for votes from another tab.'))
 })
 model=fresh;return fresh
}
async function audioRow(file){
 const c=new AudioContext({sampleRate:22050})
 try{
 const buf=await c.decodeAudioData(await file.arrayBuffer()),y=buf.getChannelData(0)
 if(buf.duration<3)throw Error('Choose recordings longer than 3 seconds.')
 const frames=[]
 for(let j=0;j<120;j++){
  let sum=0,low=0,bright=0,zero=0,smooth=0,peak=0
  const a=Math.floor(j*y.length/120),b=Math.floor((j+1)*y.length/120)
  for(let k=a;k<b;k++){
   const x=y[k],prev=y[k-1]||0
   smooth+=.042*(x-smooth);low+=smooth*smooth;sum+=x*x;bright+=(x-prev)**2
   zero+=+(x*prev<0);peak=Math.max(peak,Math.abs(x))
  }
  frames.push([Math.sqrt(sum/(b-a)),low/(sum+1e-8),bright/(sum+1e-8),zero/(b-a),peak])
 }
 const means=average(frames),levels=frames.map(f=>f[0]),peak=Math.max(...levels)||1
 const db=levels.map(v=>20*Math.log10(v+1e-6)),sorted=[...db].sort((a,b)=>a-b)
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
 const signature=Array.from({length:12},(_,j)=>Array.from(average(frames.slice(j*10,j*10+10)))).flat()
 const traits=[means[3],means[2],means[1],sorted[108]-sorted[12],mean(db.slice(80,110))-mean(db.slice(10,40)),mean(db.slice(1).map((n,j)=>Math.abs(n-db[j]))),means[0],means[4]]
 const parts=file.name.replace(/\.[^.]+$/,'').split(' - ')
 return {id:crypto.randomUUID().replaceAll('-',''),title:parts.pop(),artist:parts.join(' - ')||'On this device',album:'Local audio',art:false,seconds:buf.duration,wave:levels.map(x=>Math.round(100*Math.sqrt(x/peak))),traits,signature,file}
 }finally{await c.close()}
}
async function openLocal(){
 const active=await readDB('active')
 if(!active)return false
 personal=active==='pack'
 if(personal){
  const file=await readDB('pack')
  base=await unpack(file)
  for(const t of base.tracks){
   const [pos,n,m]=t.offset
   audioURLs.set(t.id,URL.createObjectURL(file.slice(pos,pos+n,'audio/mpeg')))
   t.art=m>0
   if(m)artURLs.set(t.id,URL.createObjectURL(file.slice(pos+n,pos+n+m,'image/jpeg')))
  }
  base.names=['Tempo','Brightness','Bass share','Dynamic range','Late lift','Texture changes','Opening reprise','Minor mode']
  libraryKey='votes-pack-'+base.tracks.map(t=>t.id).join('-')
 }else{
  originalFiles=await readDB('songs')
  base={tracks:originalFiles,events:[],priorVotes:[],names:['Zero crossings','Brightness','Bass energy','Dynamic range','Late lift','Volume changes','Average level','Peak level']}
  for(let t of originalFiles)audioURLs.set(t.id,URL.createObjectURL(t.file))
  libraryKey='votes-files'
 }
 if(personal){
  const revealed=(await readDB('blind-v1'))?.events||[]
  const known=new Map(discoveryTracks.map(t=>[t.id,t]))
  discoveryVotes=revealed.filter(e=>['like','pass'].includes(e.out)&&known.has(e.a))
  base.tracks.push(...discoveryVotes.map(e=>known.get(e.a)))
 }
 const saved=await readDB(libraryKey)
 XY=setup(base.tracks)
 model=retrain(saved?.events||base.events,saved?.revision||0)
 return true
}
