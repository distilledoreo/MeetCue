const $=id=>document.getElementById(id), main=$('main'),player=$('player'),modal=$('modal')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const ic=name=>'<i data-lucide="'+name+'"></i>', icons=()=>lucide.createIcons(),time=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0')
const tabs={rate:['headphones','Rate'],duels:['swords','Duels'],library:['library','Library'],profile:['chart-no-axes-column','Taste profile']}
let S,T,tab,queue=[],focusID,duel=[],busy=false,playing=null,full=false,query='',sort='rank',filter='all',page=0,alertTimer,history=[],clipStart=0,clipEnd=0
function say(m,stay=false){clearTimeout(alertTimer);$('toast').textContent=m;if(!stay)alertTimer=setTimeout(()=>$('toast').textContent='',3500)}
const request=browserRequest
function update(x){S=x;T=Object.fromEntries(S.tracks.map(t=>[t.id,t]))}
function cover(t){return t.art?'<img class="cover" draggable="false" alt="" loading="lazy" src="'+artURLs.get(t.id)+'">':'<span class="cover">'+ic('music-2')+'</span>'}
function heading(title,sub,extra=''){return '<div class="between heading"><div><h1>'+title+'</h1><p>'+sub+'</p></div>'+extra+'</div>'}
function btn(action,text,cls='plain',extra=''){return '<button class="'+cls+'" data-act="'+action+'" '+extra+'>'+text+'</button>'}
function track(t,action,end='',selected=false){return btn(action,cover(t)+'<span class="txt"><strong>'+esc(t.title)+'</strong><small>'+esc(t.artist)+'</small></span>'+end,'song'+(selected?' selected':''))}
function played(i){return !!T[i].label||T[i].skip}
function stash(){localStorage.setItem('mc.queue',JSON.stringify(queue))}
function newQueue(first=false){
 let list=S.tracks.filter(t=>!played(t.id)).sort((a,b)=>Number(b.art)-Number(a.art)||Math.abs(a.rank-50)-Math.abs(b.rank-50))
 let picks=[]
 for(let t of list)if(picks.length<6&&!picks.includes(t.id)&&!picks.some(i=>T[i].artist===t.artist))picks.push(t.id)
 queue=[...new Set([...picks,...list.map(t=>t.id)])].slice(0,6);focusID=queue[0];stash()
}
function panel(t,side=''){
 const bars=t.wave.map((v,i)=>'<b style="height:'+Math.max(6,Math.min(99,Math.pow(v/92,3)*95))+'%"></b>').join('')
 return '<article class="card"><div class="artstage"><div class="wash" style="'+(t.art?'background-image:url('+artURLs.get(t.id)+')':'background:#855444')+'"></div>'+cover(t)+'<span class="tag">'+ic(side?'swords':'audio-lines')+(side?'Track '+side:t.clip?'30 sec':'Local audio')+'</span>'+btn('info:'+t.id,ic('info'),'detail','aria-label="Recording details"')+'</div><div class="deck"><h2>'+esc(t.title)+'</h2><p>'+esc(t.artist)+'</p><div class="wave" data-track="'+t.id+'"><span>0:00</span><div class="bars">'+bars+'<input type="range" aria-label="Seek recording" min="0" step=".01" max="'+t.seconds+'" value="0" data-seek="'+t.id+'"></div><span>'+time(t.seconds)+'</span></div><div class="transport"><div class="seg">'+(t.clip?'30 sec':btn('clip','30 sec',!full?'on':'')+btn('full','Full',full?'on':''))+'</div><div class="inline">'+btn('back:'+t.id,ic('rotate-ccw'),'','aria-label="Back 10 seconds"')+btn('play:'+t.id,ic('play'),'play','aria-label="Play or pause '+esc(t.title)+'" data-play="'+t.id+'"')+btn('forward:'+t.id,ic('rotate-cw'),'','aria-label="Forward 10 seconds"')+'</div><div class="volume">'+btn('mute',ic(player.muted?'volume-x':'volume-2'),'','aria-label="Mute or unmute"')+'<input type="range" aria-label="Volume" min="0" max="1" step=".01" value="'+player.volume+'" id="vol"></div></div>'+
 (side?btn('duel:'+side.toLowerCase(),'Choose '+side+' <kbd>'+side+'</kbd>','solid'):'<div class="decide">'+btn('rate:pass',ic('x')+'Pass <kbd>←</kbd>','')+btn('rate:skip',ic('skip-forward')+'Skip <kbd>↓</kbd>','')+btn('rate:like',ic('heart')+'Like <kbd>→</kbd>','like')+'</div>')+'</div></article>'
}
function counts(){return ['like','pass'].map(o=>S.tracks.filter(t=>t.label===o).length+(S.discovery||[]).filter(e=>e.out===o).length)}
function summary(){
 let [l,p]=counts()
 return '<div class="card pad"><div class="between"><div class="inline"><div class="square">'+ic('fingerprint')+'</div><div><h3>Your taste model</h3><small>'+S.tracks.length+' tracks analyzed</small></div></div><a href="#profile" aria-label="View taste profile">'+ic('arrow-up-right')+'</a></div><div class="stats">'+[[l,'Likes'],[p,'Passes'],[S.duels.length,'Duels']].map(([n,v])=>'<div><strong>'+n+'</strong><small>'+v+'</small></div>').join('')+'</div></div>'
}
function undo(){return btn('undo',ic('undo-2')+'Undo','','aria-label="Undo last action" '+(!S.events.length?'disabled':''))}
function rate(){
 const n=queue.filter(played).length,done=!focusID
 main.innerHTML=heading('Rate your music','Would you play this again? Skip if you’re unsure.','<span class="status"><span class="dot"></span> Saved on this device</span>')+
 '<div class="layout">'+(done?'<div class="card empty"><h2>Session complete</h2><p>Each decision updates your taste model.</p>'+btn('more','Start next session','solid')+'</div>':panel(T[focusID]))+
 '<aside class="side"><div class="card session"><div class="between"><h2>Session queue</h2><span class="number">'+n+' of '+queue.length+'</span></div><div class="progress">'+queue.map(i=>'<span class="'+(played(i)?'done':i===focusID?'now':'')+'"></span>').join('')+'</div>'+
 queue.map(i=>track(T[i],'focus:'+i,played(i)?ic({like:'heart',skip:'skip-forward',pass:'x'}[T[i].label||'skip']):i===focusID?ic('audio-lines'):'<small>'+time(T[i].seconds)+'</small>',i===focusID)).join('')+
 '<div class="between">'+undo()+btn('shuffle',ic('shuffle')+'New queue','')+'</div></div>'+summary()+'</aside></div>'
}
function nextDuel(){
 let used=new Set([...S.events,...S.duels].filter(e=>e.b).map(e=>[e.a,e.b].sort().join(':'))),pool=queue.filter(i=>T[i])
 if(pool.length<2)pool=S.tracks.slice(0,6).map(t=>t.id)
 let possible=[]
 for(let a of pool)for(let b of pool)if(a<b&&!used.has([a,b].join(':')))possible.push([a,b])
 possible.sort(([a,b],[c,d])=>Math.abs(T[a].rank-T[b].rank)-Math.abs(T[c].rank-T[d].rank))
 duel=possible[0]||[];if(Math.random()<.5)duel.reverse()
}
function duels(){if(S.tracks.length<2){main.innerHTML=heading('Duels','Add another song to compare a pair.');return}
 if(duel.length!==2)nextDuel()
 main.innerHTML=heading('Which would you replay?','Compare close matches in your session. Each pair appears once.',undo())+
 (duel.length?'<div class="duo">'+duel.map((i,j)=>panel(T[i],j?'B':'A')).join('')+'</div><div class="actions">'+btn('duel:tie','Equal')+btn('duel:neither','Neither')+btn('duel:skip','Skip pair')+btn('swap','New pool')+btn('traits',ic('sliders-horizontal')+'Compare traits')+'</div><p class="sub center">1 / 2 to listen · A / B to pick · '+(full?'Full recordings':'30-second previews')+'</p>':'<div class="card empty"><h2>All pairs complete</h2><p>Choose another six songs to compare.</p>'+btn('swap','New pool','solid')+'</div>')
}
function library(){
 main.innerHTML=heading('Music library','Match is a percentile among your local tracks. Higher means a better predicted fit.',btn('upload',ic('folder-open')+'My music'))+
 '<div class="tools"><input class="search" id="search" placeholder="Search songs, artists or albums" aria-label="Search library" value="'+esc(query)+'"><select id="filter" aria-label="Filter recordings">'+Object.entries({all:'All tracks',new:'Unrated',like:'Liked',pass:'Passed'}).map(([k,v])=>'<option value="'+k+'" '+(filter===k?'selected':'')+'>'+v+'</option>').join('')+'</select><select id="sort" aria-label="Sort">'+Object.entries({rank:'Best match',low:'Lowest match',title:'Song title',plays:'Most played'}).map(([k,v])=>'<option value="'+k+'" '+(sort===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div><div id="rows"></div>'
 renderRows()
}
function renderRows(){
 let tracks=S.tracks.filter(t=>[t.title,t.artist,t.album].join(' ').toLowerCase().includes(query.toLowerCase())&&({all:true,new:!t.label,like:t.label==='like',pass:t.label==='pass',upload:t.plays===null&&!t.clip,charts:t.clip})[filter])
 tracks.sort((a,b)=>sort==='title'?a.title.localeCompare(b.title):sort==='low'?a.rank-b.rank:sort==='plays'?b.plays-a.plays:b.rank-a.rank)
 let start=page*20
 $('rows').innerHTML='<div class="between" style="margin:0 10px 10px"><small>'+tracks.length+' tracks</small><small>Match</small></div><div class="card list">'+(tracks.slice(start,start+20).map(t=>track(t,'info:'+t.id,'<span class="vote">'+(t.label==='like'?'Liked':t.label==='pass'?'Passed':t.clip?'30 sec':'')+'</span><small class="duration">'+time(t.seconds)+'</small><span class="rank">'+t.rank+'</span>')).join('')||'<p class="empty">No matching tracks</p>')+'</div><div class="between">'+btn('prev','Previous','plain',!page?'disabled':'')+'<small>Page '+(page+1)+' of '+Math.max(1,Math.ceil(tracks.length/20))+'</small>'+btn('next','Next','plain',start+20>=tracks.length?'disabled':'')+'</div>'
}
function bars(values){
 return values.map((v,j)=>[v,j]).sort((a,b)=>Math.abs(b[0])-Math.abs(a[0])).slice(0,6).map(([v,j])=>'<div class="line sub"><span>'+S.names[j]+'</span><span class="bar"><b class="'+(v<0?'neg':'')+'" style="width:'+Math.abs(v)*100/Math.max(...values.map(Math.abs),.01)+'%"></b></span><strong>'+(v>0?'+':'')+v.toFixed(2)+'</strong></div>').join('')
}
function profile(){
 main.innerHTML=heading('Taste profile','Your feedback is saved in this browser.',btn('export',ic('download')+'Export data'))+
 '<div class="card pad between"><div><h2>Blind listening</h2><small>'+(personal?(S.discovery||[]).length+' additional first-impression ratings in this model.':'Device files and discovery have separate models.')+'</small></div><a class="plain" href="./discover.html">Discover</a></div><div class="grid">'+summary()+'<div class="card pad"><h2>On-device learning</h2><p>A regularized logistic model combines individual ratings with pairwise choices. A skip gives no signal. Scores are ranks within this library, not probabilities.</p></div></div>'+
 '<div class="grid"><div class="card pad"><h2>Sound preferences</h2><p class="sub">Orange raises the score. Blue lowers it. These associations can change as you vote.</p>'+bars(S.weights)+'</div><div class="card pad"><h2>About this library</h2><p>'+(personal?'This library uses precomputed Discogs-EffNet features from the desktop app. The audio player uses portable clips.':'Audio files are analyzed in your browser using energy, dynamics, frequency and temporal measurements.')+'</p><p>Groups summarize similar sounds. The browser model can rank differently from the desktop model.</p></div></div>'+
 '<h2>Sound groups</h2><p class="sub">Groups form after three likes or three passes. They describe similar recordings, with unrated neighbors shown below.</p><div class="grid">'+(S.clusters.map(c=>'<div class="card pad"><h3>'+(c.kind==='like'?'Liked':'Passed')+' · '+c.examples.length+' tracks</h3><p class="sub">'+c.traits.map(([a,b])=>a==='Minor mode'?(b>0?'More minor keys':'More major keys'):(b>0?'Higher ':'Lower ')+a.toLowerCase()).join(' · ')+'</p><p class="sub">Includes '+c.examples.slice(0,3).map(i=>esc(T[i].title)).join(', ')+'</p><hr class="rule"><small>Similar sound</small>'+c.matches.map(i=>track(T[i],'info:'+i,'<span class="rank">'+T[i].rank+'</span>')).join('')+'</div>').join('')||'<div class="card pad"><h3>Rate a few more songs</h3><p>Start with three songs you like to see your first group.</p><br><a href="#rate">Return to rating →</a></div>')+'</div><p class="sub">Discogs-EffNet by MTG, Universitat Pompeu Fabra · Personal, noncommercial use</p>'
}
function popup(title,content){
 modal.innerHTML='<div class="between"><h2>'+title+'</h2>'+btn('close',ic('x'),'close','aria-label="Close"')+'</div>'+content
 if(!modal.open)modal.showModal();icons()
}
function info(t){
 popup('Recording details','<div class="inline" style="margin-top:16px">'+cover(t)+'<div class="txt"><h3>'+esc(t.title)+'</h3><small>'+esc(t.artist)+' · '+esc(t.album)+'</small></div></div><p>'+(t.key?t.traits[0]+' BPM':'Device file')+' · '+esc(t.key||'Local')+' · '+time(t.seconds)+(t.clip?' · Library clip':'')+'</p>'+btn('open:'+t.id,ic('headphones')+'Listen and rate','solid wide')+'<hr class="rule"><h3>Match percentile · '+t.rank+'</h3><p class="sub">Estimated fit against your library. Your own votes can influence this track. The strongest contributions to its raw model score appear below.</p>'+bars(t.evidence)+'<hr class="rule"><small>Brightness '+(t.key?Math.round(t.traits[1])+' Hz':t.traits[1].toFixed(3))+' · Bass share '+Math.round(t.traits[2]*100)+'% · Dynamic range '+t.traits[3].toFixed(1)+' dB</small>')
}
function draw(){
 $('nav').innerHTML=Object.entries(tabs).map(([k,[i,n]])=>'<a href="#'+k+'" class="'+(k===tab?'active':'')+'">'+ic(i)+n+'</a>').join('')
 ;({rate,duels,library,profile})[tab]();icons()
 if(tab==='rate'&&focusID)loadSong(focusID)
 if(tab==='duels')for(let i of duel)meter(i,start(T[i]))
}
function start(t){return full||t.clip||t.seconds<=30?0:Math.floor((t.seconds-30)*.42)}
function meter(i,now){
 let w=document.querySelector('[data-track="'+i+'"]');if(!w)return
 let t=T[i],a=start(t),b=full||t.clip?t.seconds:Math.min(t.seconds,a+30),s=w.querySelector('input')
 s.min=a;s.max=b;s.value=now;w.firstChild.textContent=time(Math.max(0,now-a));w.lastChild.textContent=time(b-a)
 w.querySelectorAll('b').forEach((el,j)=>{
  let src=Math.min(119,Math.floor((a+(b-a)*j/120)*120/t.seconds))
  if(el.dataset.src!==String(src)){el.style.height=Math.max(6,Math.min(99,Math.pow(t.wave[src]/92,3)*95))+'%';el.dataset.src=src}
  el.classList.toggle('lit',j/120<(now-a)/(b-a))
 })
}
function sync(){
 document.querySelectorAll('[data-play]').forEach(b=>{let flag=b.dataset.play===playing&&!player.paused;b.innerHTML=ic(flag?'pause':'play')});icons()
}
function stop(){player.pause();playing=null;player.removeAttribute('src');player.load()}
function loadSong(i){
 if(playing===i)return
 if(playing&&T[playing])meter(playing,start(T[playing]))
 player.pause();playing=i;let t=T[i];clipStart=start(t);clipEnd=full||t.clip?t.seconds:Math.min(t.seconds,clipStart+30)
 player.src=audioURLs.get(i);player.currentTime=clipStart;meter(i,clipStart)
}
function play(i){
 loadSong(i)
 if(player.paused){if(player.currentTime>=clipEnd-.1)player.currentTime=clipStart;player.play().catch(e=>{if(e.name!=='AbortError')say('Playback unavailable. Check that your music drive is connected.')})}
 else player.pause()
}
player.ontimeupdate=()=>{if(playing){if(player.currentTime>=clipEnd)player.pause();meter(playing,player.currentTime)}}
player.onpause=player.onplay=sync
function navigate(){
 tab=Object.hasOwn(tabs,location.hash.slice(1))?location.hash.slice(1):'rate';modal.close();stop();draw();window.scrollTo(0,0)
}
async function feedback(d){
 if(busy)return
 busy=true
 const resume=!player.paused&&tab==='rate'&&!d.undo
 stop()
 try{
 let before={queue:[...queue],duel:[...duel],focusID,tab}
 update(await request('event',{...d,revision:S.revision}))
 if(d.undo){
 let prev=history.pop()
 if(prev&&prev.tab===tab){queue=prev.queue;duel=prev.duel;focusID=prev.focusID;stash()}
 else {duel=[];focusID=queue.find(i=>!played(i))}
 }else{
 history.push(before)
 if(d.b){duel=[];nextDuel()}
 else focusID=queue.find(i=>!played(i))
 }
 draw()
 if(resume&&focusID&&tab==='rate')play(focusID)
 if(!d.undo&&d.out==='skip')say('Skipped · no preference recorded')
 }catch(e){say(e.message);draw()}finally{busy=false}
}
function showTracks(ids){
 if(!ids.length)return
 queue=[...new Set([...ids,...queue])].slice(0,6);stash();duel=[];focusID=queue[0];modal.close()
 if(tab!=='rate')location.hash='rate';else{stop();draw()}
}
function action(a){
 if(busy)return
 let [op,v]=a.split(':')
 switch(op){
 case 'localMusic':$('file').click();break
 case 'pack':$('pack').click();break
 case 'switch':runDB('readwrite',s=>s.put(personal?'songs':'pack','active')).then(()=>{localStorage.removeItem('mc.queue');location.reload()});break
 case 'play':play(v);break
 case 'back':case 'forward':loadSong(v);player.currentTime=Math.min(clipEnd,Math.max(clipStart,player.currentTime+(op==='back'?-10:10)));break
 case 'mute':player.muted=!player.muted;document.querySelectorAll('[data-act=mute]').forEach(b=>b.innerHTML=ic(player.muted?'volume-x':'volume-2'));icons();break
 case 'clip':case 'full':full=op==='full';stop();draw();break
 case 'rate':if(focusID)feedback({a:focusID,out:v});break
 case 'duel':if(duel.length===2)feedback({a:duel[0],b:duel[1],out:v});break
 case 'undo':if(S.events.length)feedback({undo:true});break
 case 'info':info(T[v]);break
 case 'close':modal.close();break
 case 'focus':stop();focusID=v;draw();break
 case 'open':showTracks([v]);break
 case 'more':case 'swap':case 'shuffle':{
  stop()
  let list=S.tracks.filter(t=>!played(t.id)&&!queue.includes(t.id)).map(t=>[t.id,Math.random()+Math.abs(t.rank-50)/180]).sort((a,b)=>a[1]-b[1])
  if(list.length<6)list=S.tracks.map(t=>[t.id,Math.random()]).sort((a,b)=>a[1]-b[1])
  queue=list.slice(0,6).map(x=>x[0]);stash();duel=[];focusID=queue[0];draw();break}
 case 'prev':case 'next':page+=op==='prev'?-1:1;renderRows();window.scrollTo(0,0);break
 case 'traits':{
  const [a,b]=duel.map(i=>T[i])
  if(!a||!b)return
  function show(t){
   const [bpm,bright,bass,dyn,lift,change,repeat]=t.traits
   return [t.key,bpm?bpm+' BPM':'—',Math.round(bright)+' Hz',Math.round(100*bass)+'%',dyn.toFixed(1)+' dB',(lift>0?'+':'')+lift.toFixed(1)+' dB',change.toFixed(2),repeat.toFixed(2)]
  }
  const A=show(a),B=show(b);if(!personal){popup('Compare traits','<p>A · '+esc(a.title)+'<br>B · '+esc(b.title)+'</p><table><tr><th>Estimate</th><th>A</th><th>B</th></tr>'+base.names.map((v,j)=>'<tr><td>'+v+'</td><td>'+a.traits[j].toFixed(3)+'</td><td>'+b.traits[j].toFixed(3)+'</td></tr>').join('')+'</table>');break}
  popup('Compare traits','<p>A · '+esc(a.title)+'<br>B · '+esc(b.title)+'</p><table><thead><tr><th>Estimate</th><th>A</th><th>B</th></tr></thead><tbody>'+['Key','Tempo','Brightness','Bass share','Dynamic range','Late lift','Texture changes','Opening reprise'].map((x,j)=>'<tr><td>'+x+'</td><td>'+A[j]+'</td><td>'+B[j]+'</td></tr>').join('')+'</tbody></table><p class="sub">Late lift compares loudness early and late in the recording. Texture changes measure differences between successive sound samples. Opening reprise measures how similar the end sounds to the start.</p>')
  break}
 case 'upload':picker();break
 case 'export':{
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify({...S,tracks:S.tracks.map(({wave,file,features,signature,offset,...rest})=>rest)},null,2)],{type:'application/json'}))
 link.download='meetcue-profile.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);break}
 }
}
document.onclick=e=>{let b=e.target.closest('[data-act]');if(b)action(b.dataset.act)}
function picker(){
 popup('Your music','<p>Audio and votes stay in this browser. Use the desktop library or your own files. Each has separate ratings.</p>'+btn('localMusic',ic('music')+'Choose audio files','solid wide')+btn('pack',ic('folder-open')+'Open .meetcue library','plain wide')+'<div id="switch"></div>')
 readDB('active').then(async active=>{
  const other=active==='pack'?'songs':'pack'
  if(active&&await readDB(other))$('switch').innerHTML=btn('switch',other==='pack'?'Switch to desktop library':'Switch to device files','plain wide')
 })
}
$('import').onclick=picker
async function importLocal(files,pack){
 if(!files.length||busy)return
 modal.close();busy=true;stop()
 try{
 if(pack){
 say('Opening your private library…',true);await unpack(files[0])
 await runDB('readwrite',s=>{s.put(files[0],'pack');s.put('pack','active')})
 }else{
 const rows=await readDB('songs')||[]
 let added=0
 for(let f of files){
 say('Analyzing '+f.name+'…',true)
 if(rows.some(t=>t.file.name===f.name&&t.file.size===f.size))continue
 try{rows.push(await audioRow(f));added++}catch{}
 }
 if(!rows.length)throw Error('Choose supported audio files longer than 3 seconds.')
 await runDB('readwrite',s=>{s.put(rows,'songs');s.put('songs','active')})
 }
 localStorage.removeItem('mc.queue');location.hash='rate';location.reload()
 }catch(e){say('Could not open files. '+e.message);busy=false}
}
$('file').onchange=e=>{importLocal([...e.target.files],false);e.target.value=''}
$('pack').onchange=e=>{importLocal([...e.target.files],true);e.target.value=''}
document.oninput=e=>{
 const t=e.target
 if(t.dataset.seek){let pos=+t.value;loadSong(t.dataset.seek);player.currentTime=pos;meter(playing,pos)}
 if(t.id==='vol'){player.volume=+t.value;if(player.muted)action('mute')}
 if(t.id==='search'){query=t.value;page=0;renderRows()}
}
document.onchange=e=>{
 let t=e.target;if(t.id==='sort'||t.id==='filter'){if(t.id==='sort')sort=t.value;else filter=t.value;page=0;renderRows()}
}
document.onkeydown=e=>{
 if(!S||busy||e.repeat||modal.open||e.ctrlKey||e.altKey||e.metaKey||['INPUT','SELECT'].includes(e.target.tagName))return
 let k=e.key.toLowerCase(),a=tab==='rate'?{arrowleft:'rate:pass',arrowright:'rate:like',arrowdown:'rate:skip',' ':focusID?'play:'+focusID:null,u:'undo'}[k]:tab==='duels'&&duel.length?{a:'duel:a',b:'duel:b',1:'play:'+duel[0],2:'play:'+duel[1],u:'undo'}[k]:null
 if(a){e.preventDefault();action(a)}
}
async function boot(){
 try{
 await database()
 if(!await openLocal()){
 main.innerHTML='<section class="welcome card"><div class="intro"><div class="inline"><span class="dot"></span> Private by design</div><h1>Find your sound.</h1><p>Rate songs, compare pairs and discover what you keep coming back to. MeetCue learns in your browser.</p><div class="tools">'+btn('localMusic',ic('music-2')+'Choose audio files','solid')+btn('pack',ic('folder-open')+'Open .meetcue library')+'</div><small>Start with six songs or open a library from MeetCue on your PC. Nothing you import is sent to GitHub.</small></div><div class="record"><div class="disc"></div></div></section>';icons();return}
 update(await request('state'));queue=JSON.parse(localStorage.getItem('mc.queue')||'[]').filter(i=>T[i]);if(!queue.length)newQueue(true)
 focusID=queue.find(i=>!played(i));window.onhashchange=navigate;navigate()
 }catch(e){main.textContent='Unable to open the local library. '+e.message;console.error(e)}
}
let gesture=null
main.addEventListener('pointerdown',e=>{
 if(tab==='rate'&&e.target.closest('.artstage')&&!e.target.closest('button')){
  gesture={x:e.clientX,y:e.clientY,id:e.pointerId}
  main.setPointerCapture(e.pointerId)
 }
})
main.addEventListener('pointerup',e=>{
 if(!gesture||e.pointerId!==gesture.id)return
 let dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;gesture=null
 if(Math.abs(dx)>70&&Math.abs(dx)>2*Math.abs(dy))action(dx>0?'rate:like':'rate:pass')
})
main.addEventListener('pointercancel',()=>gesture=null)
boot()
