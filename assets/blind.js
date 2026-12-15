const el=id=>document.getElementById(id),panel=el('panel'),player=el('preview')
const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const lookup=new Map(discoveryTracks.map(t=>[t.id,t]))
const labels={like:'Liked',pass:'Passed',known:'Already knew it',skip:'Skipped'}
let votes=[],original=[],order=[],current,guess,queueKey='blind-order-v1',lock=false,view='listen',ready=false
function shuffled(){
 let pool=discoveryTracks.slice(),out=[]
 while(pool.length){
  const groups=new Set()
  for(let k=0;k<6&&pool.length;k++){
   let opts=pool.filter(t=>!groups.has(t.group));if(!opts.length){groups.clear();opts=pool}
   const t=opts[Math.floor(Math.random()*opts.length)]
   groups.add(t.group);pool.splice(pool.indexOf(t),1);out.push(t.id)
  }
 }
 return out
}
function link(t){return '<a rel="noopener noreferrer" target="_blank" href="'+escapeHTML(t.link)+'">'+escapeHTML(t.title)+' · '+escapeHTML(t.artist)+'</a>'}
function modelVotes(){return votes.filter(e=>e.out==='pass'||e.out==='like')}
async function init(){
 await database()
 let saved=await readDB('blind-v1')
 votes=saved?.events||[]
 order=(await readDB(queueKey))||shuffled()
 if(!saved)await runDB('readwrite',s=>s.put(order,queueKey))
 personal=true
 const file=await readDB('pack')
 base=file?await unpack(file):{tracks:[],priorVotes:[],events:[]}
 const packKey='votes-pack-'+base.tracks.map(t=>t.id).join('-')
 original=(await readDB(packKey))?.events||base.events
 base.tracks=[...base.tracks,...discoveryTracks]
 base.names=['Tempo','Brightness','Bass share','Dynamic range','Late lift','Texture changes','Opening reprise','Minor mode']
 XY=setup(base.tracks)
 el('note').textContent=file?'Discovery ratings train the model alongside your imported library. “Know it” and skips are excluded.':'You can start without a library. New ratings will also inform a .meetcue library opened in this browser. “Know it” and skips are excluded.'
 if(votes.length&&votes.length%6===0)summary();else draw()
}
function stop(){player.pause();player.removeAttribute('src');player.load()}
function draw(){
 stop();view='listen'
 const n=votes.length
 if(n===order.length)return summary()
 current=lookup.get(order[n]);ready=false
 el('undo').disabled=!n
 const m=retrain([...original,...modelVotes()],0)
 guess=m.tracks.find(t=>t.id===current.id).rank
 panel.innerHTML='<div class="between"><h3>Round '+(1+Math.floor(n/6))+'</h3><small>Clip '+(1+n%6)+' of 6</small></div><div class="progress">'+Array.from({length:6},(_,j)=>'<span class="'+(j<n%6?'done':j===n%6?'now':'')+'"></span>').join('')+'</div><div class="stage"><button aria-label="Play preview" id="play"><i data-lucide="play"></i></button><small id="timer">Play preview</small></div><input id="scrub" aria-label="Seek preview" type="range" value="0" min="0" step=".1" max="30"><div class="decide"><button data-v="pass" disabled>Pass</button><button class="like" data-v="like" disabled>Like</button></div><div class="row2"><button data-v="known">Know it</button><button data-v="skip">Skip</button></div><p class="sub center" style="margin-top:12px" id="tip">Use Pass for a song you wouldn’t play again. Skip if unsure.</p>'
 lucide.createIcons()
 el('play').onclick=toggle;el('scrub').oninput=e=>{if(player.duration)player.currentTime=Number(e.target.value)}
}
function toggle(){
 if(!player.paused)return player.pause()
 if(!player.getAttribute('src'))player.src=current.url
 el('timer').textContent='Loading…'
 player.play().catch(e=>{if(e.name!=='AbortError'&&view==='listen'){el('timer').textContent='Preview unavailable';el('tip').textContent='Try again or skip. Playback errors do not count as passes.'}})
}
player.onplaying=()=>{if(!el('play'))return;ready=true;el('play').innerHTML='<i data-lucide="pause"></i>';lucide.createIcons();el('play').setAttribute('aria-label','Pause preview');panel.querySelectorAll('[data-v]').forEach(b=>b.disabled=false)}
player.onpause=()=>{if(el('play')){el('play').innerHTML='<i data-lucide="play"></i>';lucide.createIcons();el('play').setAttribute('aria-label','Play preview')}}
player.ontimeupdate=()=>{if(!el('scrub')||!Number.isFinite(player.duration))return;el('scrub').max=player.duration;el('scrub').value=player.currentTime;el('timer').textContent=Math.floor(player.currentTime)+' / '+Math.round(player.duration)+' seconds'}
function reveal(e){
 view='reveal';el('undo').disabled=false
 panel.innerHTML='<small>'+labels[e.out]+' · '+votes.length+' of '+order.length+'</small><div class="details"><h2>'+escapeHTML(current.title)+'</h2><p>'+escapeHTML(current.artist)+'</p><br><a href="'+escapeHTML(current.link)+'" target="_blank" rel="noopener noreferrer">Listen on Apple Music ↗</a></div><button class="solid wide" id="next">'+(votes.length%6?'Next clip →':'Round results →')+'</button>'
 el('next').onclick=()=>votes.length%6?draw():summary()
}
function summary(){
 view='summary';stop();el('undo').disabled=!votes.length
 const last=votes.slice(-6),choices=modelVotes()
 panel.innerHTML='<h2>Round '+Math.ceil(votes.length/6)+' complete</h2><p>'+choices.filter(e=>e.out==='like').length+' liked · '+choices.filter(e=>e.out==='pass').length+' passed · '+(votes.length-choices.length)+' excluded so far</p><hr class="rule">'+last.map(e=>'<div class="line">'+link(lookup.get(e.a))+'<small>'+labels[e.out]+'</small></div>').join('')+'<hr class="rule">'+(votes.length<order.length?'<button id="next" class="solid wide">Start next six →</button>':'<p>All rounds complete. Export votes to keep your results.</p>')
 if(el('next'))el('next').onclick=draw
}
async function save(out){
 if(lock||(!out&&!votes.length)||out&&view!=='listen')return
 if(out&&['pass','like'].includes(out)&&!ready)return
 lock=true
 const fresh=out?[...votes,{a:current.id,out,time:Date.now(),rankBefore:guess}]:votes.slice(0,-1)
 try{
 await new Promise((resolve,reject)=>{
 const tx=db.transaction('library','readwrite'),s=tx.objectStore('library'),r=s.get('blind-v1')
 r.onsuccess=()=>{if((r.result?.events.length||0)!==votes.length){tx.abort();return}s.put({events:fresh},'blind-v1')}
 tx.oncomplete=resolve;tx.onabort=reject
 })
 votes=fresh;stop();if(out)reveal(votes.at(-1));else draw()
 }catch{alert('Your votes changed or could not be saved. Reload this page.')}finally{lock=false}
}
panel.onclick=e=>{if(e.target.dataset.v)save(e.target.dataset.v)}
el('undo').onclick=()=>save(null)
el('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(votes.map(e=>({...e,title:lookup.get(e.a).title,artist:lookup.get(e.a).artist})),null,2)],{type:'application/json'}));a.download='meetcue-discovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
init().catch(e=>{panel.textContent='Could not load this session. Check browser storage permissions and reload.';console.error(e)})
