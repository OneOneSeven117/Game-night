'use strict';
const $=id=>document.getElementById(id);
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const store={get(k,d){try{return JSON.parse(localStorage.getItem('r2r-'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('r2r-'+k,JSON.stringify(v))}catch{}}};

/* ---------- data: films and actors as a two-sided graph ---------- */
let FILMS=[],ACTORS=[],HITS=[],GENRES=[];          // FILMS[i]={t,y,g,c}; ACTORS[i]={n,f}
const ROMAN={ii:'2',iii:'3',iv:'4',vi:'6',vii:'7',viii:'8'};
const words=s=>s.normalize('NFD').toLowerCase().replace(/&/g,' and ').replace(/ø/g,'o').replace(/ł/g,'l').replace(/æ/g,'ae').replace(/[\u0300-\u036f'’.`]/g,'').replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean).map(w=>ROMAN[w]||w);
const bare=w=>w.filter((x,i)=>i||!['the','a','an'].includes(x)).join('');
let filmIndex=[],actorIndex=[];
const ready=fetch('data.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{
  GENRES=d.genres;HITS=d.hits;
  ACTORS=d.actors.map(n=>({n,f:[]}));
  FILMS=d.films.map(([t,y,g,c],i)=>{let x=0;c=c.map((v,j)=>x=j?x+v:v);c.forEach(a=>ACTORS[a].f.push(i));return{t,y,g,c,s:new Set(c)}});
  d.films.forEach((f,i)=>[f[0],...(f[4]||[])].forEach(t=>{const w=words(t);filmIndex.push({id:i,w,j:w.join(''),b:bare(w)})}));
  actorIndex=ACTORS.map((a,i)=>{const w=words(a.n);return{id:i,w,j:w.join(''),b:w.join('')}});
  $('dbinfo').textContent=FILMS.length.toLocaleString()+' movies and '+ACTORS.length.toLocaleString()+' actors, mostly English-language and up to 2023.';
}).catch(()=>toast('Could not load the movies. Check your connection and reload.'));

function near(a,b,max){                              // is b's start within max typos of a?
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const r=[i];for(let j=1;j<=b.length;j++)r[j]=Math.min(row[j]+1,r[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));if(Math.min(...r)>max)return false;row=r}
  return Math.min(...row.slice(Math.max(0,a.length-max)))<=max;
}
function find(text,type){
  const t=words(text),j=t.join('');if(j.length<2)return[];
  const list=type==='film'?filmIndex:actorIndex,exact=[],out=[],seen=new Set();
  const scan=(match,limit)=>{for(const e of list){if(seen.has(e.id))continue;let from=0,ok=true;
    for(const p of t){let k=from;while(k<e.w.length&&!match(p,e.w[k]))k++;if(k===e.w.length){ok=false;break}from=k+1}
    if(!ok&&match===starts&&j.length>3)ok=e.j.startsWith(j)||e.b.startsWith(j);
    if(!ok)continue;
    if(e.b===bare(t)){exact.push(e.id);seen.add(e.id)}else if(out.length<limit){out.push(e.id);seen.add(e.id)}else if(match!==starts)break}};
  const starts=(p,w)=>w.startsWith(p);
  scan(starts,4);
  if(!exact.length&&!out.length&&j.length>3)scan((p,w)=>w.startsWith(p)||p.length>3&&near(p,w,p.length>6?2:1),4);
  return[...exact,...out].slice(0,4);
}

/* ---------- rules (run on the host) ---------- */
const REEL=6,REELS=5;
const CLOCK={off:null,easy:{cap:100,gain:17},normal:{cap:70,gain:12},hard:{cap:45,gain:8}};
const TOOLS={spot:['Spotlight','Shows four names. One of them works.'],cut:['Recut','Removes the last link so you can try another.'],time:['Extra film','Adds 20 seconds.']};
const gi=n=>GENRES.indexOf(n);
const decade=(name,a,b)=>['a movie from '+name,f=>f.y>=a&&f.y<=b];
const genre=(name,g)=>[name,f=>f.g.includes(gi(g))];
const NUM=/\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|hundred|thousand|million|first|second|third)\b/i;
const CARDS=[decade('the 1980s',1980,1989),decade('the 1990s',1990,1999),decade('the 2000s',2000,2009),decade('2015 or later',2015,2100),decade('before 1980',0,1979),
  genre('a horror movie','Horror'),genre('a sci-fi movie','Sci-Fi'),genre('an animated movie','Animation'),genre('a western','Western'),genre('a romance','Romance'),genre('a musical','Musical'),genre('a war movie','War'),genre('a superhero movie','Superhero'),genre('a comedy','Comedy'),
  ['a one-word title',f=>words(f.t).length===1],['a title with a number in it',f=>NUM.test(f.t)],['a title of five words or more',f=>words(f.t).length>4],
  ['two movies in a row at least 20 years apart',(f,p)=>p&&Math.abs(f.y-p.y)>=20],
  ['an actor whose names start with the same letter',null,a=>{const w=words(a.n);return w.length>1&&w[0][0]===w.at(-1)[0]}]];
let S=null;                                           // shared game state
const isFilm=i=>i%2===0;                              // chain[0] is a film, then actor, film…
const links=()=>S.chain.length-1;
const nextType=()=>isFilm(S.chain.length)?'film':'actor';
const node=(id,type)=>type==='film'?FILMS[id]:ACTORS[id];
const nextTo=(id,type)=>type==='film'?FILMS[id].c:ACTORS[id].f;
const used=(id,type)=>S.chain.some((x,i)=>x===id&&(isFilm(i)?'film':'actor')===type);
const other=t=>t==='film'?'actor':'film';
const open=(id,type,also)=>nextTo(id,type).filter(x=>!used(x,other(type))&&x!==also);
const linked=(film,actor)=>FILMS[film].s.has(actor);
function turn(){if(!S.duo)return 0;const k=links();return(k%2)^(Math.floor(k/REEL)%2)}
const nameOf=(id,type)=>type==='film'?FILMS[id].t:ACTORS[id].n;
const left=()=>S.left==null?null:Math.max(0,S.left-(S.run?Date.now()-S.at:0));
const rand=a=>a[Math.random()*a.length|0];

function distances(target){                           // film → fewest actors needed to reach target
  const d=new Int8Array(FILMS.length).fill(-1);d[target]=0;let q=[target];const seen=new Uint8Array(ACTORS.length);
  for(let n=1;q.length&&n<9;n++){const r=[];for(const f of q)for(const a of FILMS[f].c)if(!seen[a]){seen[a]=1;for(const g of ACTORS[a].f)if(d[g]<0){d[g]=n;r.push(g)}}q=r}
  return d;
}
let dist=null;
function newGame(o){
  const c=CLOCK[o.diff],roll=o.mode==='roll',pool=HITS.filter(i=>FILMS[i].y>=1975&&FILMS[i].c.length>7);
  const recent=store.get('recent',[]),fresh=pool.filter(i=>!recent.includes(i)),starts=fresh.length>30?fresh:pool;
  S={mode:o.mode,diff:o.diff,len:o.len,duo:o.duo,names:o.names,phase:'play',chain:[],marks:[],banned:[],misses:0,hints:0,house:2,card:null,cards:[],bonus:0,
     tools:{spot:1,cut:1,time:1},spot:null,doubt:null,picks:0,target:null,par:0,win:false,wins:0,left:roll&&c?c.cap*1000:null,run:false,at:Date.now(),ev:{n:0}};
  let a=rand(starts);
  if(roll)S.chain=[a];
  else{
    for(let tries=0;tries<60;tries++){const t=rand(starts);dist=distances(t);const ok=starts.filter(i=>dist[i]===+o.len);if(ok.length){S.target=t;a=rand(ok);break}}
    if(S.target==null){S.target=rand(starts.filter(i=>i!==a));dist=distances(S.target)}
    S.chain=[a];S.par=dist[a];
  }
  store.set('recent',recent.concat(a,S.target??[]).slice(-150));
  if(roll)dealCard();
  S.run=S.left!=null;note('start',roll?'Go! Name anyone in it.':'Find a path. Fewer actors is better.');
}
function dealCard(){const o=CARDS.map((_,i)=>i).filter(i=>!S.cards.includes(i));const id=rand(o.length?o:CARDS.map((_,i)=>i));S.cards.push(id);S.card={id,done:false}}
function note(k,t,by){S.ev={n:S.ev.n+1,k,t,by}}
function freeze(){S.left=left();S.at=Date.now()}
function addTime(ms){if(S.left==null)return;freeze();S.left=Math.min(CLOCK[S.diff].cap*1000,S.left+ms)}
function over(win){freeze();S.run=false;S.phase='over';S.win=win;S.spot=S.doubt=null;if(win)S.wins++;
  S.could=win?[]:best(S.chain.at(-1),other(nextType())).slice(0,3);note(win?'win':'end','')}
const best=(id,type)=>open(id,type).filter(x=>open(x,other(type),id).length).sort((a,b)=>a-b); // ids are in fame order
function place(id,type,forced){
  const prev=S.chain.length>1?S.chain.at(-2):null;
  S.chain.push(id);if(forced)S.marks.push(S.chain.length-1);
  S.spot=S.doubt=null;
  if(S.mode==='connect'){
    if(type==='actor'&&linked(S.target,id)){S.chain.push(S.target);return over(true)}
    if(id===S.target&&type==='film')return over(true);
    return note('good',nameOf(id,type)+(forced?' counts.':' works!'));
  }
  const c=CLOCK[S.diff],reel=Math.floor((links()-1)/REEL);
  if(c)addTime(Math.max(5,c.gain+(type==='film'?3:0)-Math.min(6,reel))*1000);
  let text=nameOf(id,type)+(forced?' counts.':' works!'),kind='good';
  const [,ft,at]=CARDS[S.card.id];
  if(!S.card.done&&(type==='film'?ft&&ft(FILMS[id],prev!=null?FILMS[S.chain.at(-3)]:null):at&&at(ACTORS[id]))){S.card.done=true;S.bonus++;addTime(10000);text=S.left==null?'Scene card done!':'Scene card done! +10 seconds';kind='card'}
  if(links()%REEL===0){
    freeze();S.run=false;
    if(links()===REEL*REELS&&!S.wins)return over(true);
    S.phase='pick';S.picks=1+(S.card.done?1:0);kind='reel';
  }
  note(kind,text);
}
function act(m,by){                                   // every move goes through here
  if(!S)return;
  if(S.phase==='play'&&S.left!=null&&S.run&&left()<=0)return over(false);
  const type=nextType(),cur=S.chain.at(-1),mine=by===turn();
  if(m.t==='link'&&S.phase==='play'&&mine&&m.k===S.chain.length){
    let id=m.id;const nm=nameOf(id,type);S.doubt=null;
    if(used(id,type))return note('dupe',nm+' is already in your chain.',by);
    if(S.banned.includes(type+id))return note('dupe','You just cut '+nm+'. Try someone else.',by);
    const ok=x=>type==='actor'?linked(cur,x):linked(x,cur);
    if(!ok(id)&&type==='film'){const twin=ACTORS[cur].f.find(x=>FILMS[x].t===FILMS[id].t&&FILMS[x].y===FILMS[id].y);if(twin!=null&&!used(twin,type))id=twin} // two films, same title and year
    if(!ok(id)){S.misses++;S.doubt=S.house&&S.mode==='roll'||S.mode==='connect'?id:null;addTime(-5000);
      if(S.left!=null&&S.left<=0)return over(false);
      return note('miss',type==='actor'?nm+' isn’t listed in '+nameOf(cur,'film')+'.':ACTORS[cur].n+' isn’t listed in '+nm+'.',by)}
    if(!(S.mode==='connect'&&type==='actor'&&linked(S.target,id))&&id!==S.target&&!open(id,type,cur).length)return note('dead',nm+' is a dead end here. Try another, no penalty.',by);
    return place(id,type);
  }
  if(m.t==='count'&&S.phase==='play'&&S.doubt!=null){
    if(!open(S.doubt,type,cur).length){S.doubt=null;return note('dead','That one is a dead end. Try another.')}
    if(S.mode==='roll'){S.house--;addTime(5000)}S.misses--;return place(S.doubt,type,true);
  }
  if(m.t==='tool'&&S.phase==='play'){
    const free=S.mode==='connect';if(!free&&!S.tools[m.k])return;
    if(m.k==='spot'&&!S.spot){
      let good=best(cur,other(type));if(!good.length)return;
      if(free){const v=x=>type==='film'?dist[x]:Math.min(...ACTORS[x].f.filter(f=>!used(f,'film')).map(f=>dist[f]).filter(n=>n>=0));const lo=Math.min(...good.map(v));good=good.filter(x=>v(x)===lo)}
      const pick=good[Math.random()*Math.min(4,good.length)|0],pool=type==='film'?FILMS.length:ACTORS.length,near=new Set([pick]);
      for(let i=0;i<900&&near.size<4;i++){const x=Math.min(pool-1,Math.random()*Math.max(400,pick*1.5)|0);
        const no=type==='actor'?linked(cur,x):linked(x,cur),yr=type==='film'?!ACTORS[cur].f.some(f=>Math.abs(FILMS[f].y-FILMS[x].y)<15):!ACTORS[x].f.some(f=>Math.abs(FILMS[f].y-FILMS[cur].y)<10);
        if(!no&&!yr&&!used(x,type))near.add(x)}
      S.spot=[...near].sort(()=>Math.random()-.5);S.hints++;S.doubt=null;note('tool','One of these four works.');
    }else if(m.k==='cut'){
      if(links()<1||!free&&links()%REEL===0)return note('tool','Nothing to cut in this reel yet.');
      const gone=S.chain.pop(),t=nextType();S.marks=S.marks.filter(i=>i<S.chain.length);S.spot=S.doubt=null;if(!free)S.banned.push(t+gone);note('tool',nameOf(gone,t)+' is out.');
    }else if(m.k==='time'&&S.left!=null){addTime(20000);note('tool','+20 seconds')}
    else return;
    if(!free)S.tools[m.k]--;return;
  }
  if(m.t==='pick'&&S.phase==='pick'){
    S.tools[m.k]++;S.picks--;
    if(!S.picks){S.phase='play';dealCard();S.at=Date.now();S.run=S.left!=null;note('swap',S.duo?'Swap jobs!':'Next reel')}else note('tool',TOOLS[m.k][0]+' added. Pick one more.');
    return;
  }
  if(m.t==='giveup'&&S.phase==='play')return over(false);
  if(m.t==='more'&&S.phase==='over'&&S.win&&S.mode==='roll'){S.phase='pick';S.win=false;S.picks=1+(S.card.done?1:0);return note('tool','')}
  if(m.t==='again'&&S.phase==='over')return newGame(S);
}
/* ---------- moves travel to the host; the host sends the whole state back ---------- */
const net={role:'solo',peer:null,conn:null,code:null,names:['','']};
const me=()=>net.role==='guest'?1:0;
function send(m){try{net.conn&&net.conn.open&&net.conn.send(m)}catch{}}
function push(){if(net.role==='host'&&S)send({t:'state',s:{...S,left:left(),at:0}});render()}
function move(m){if(net.role==='guest')send(m);else{const n=S&&S.ev.n;act(m,me());if(S&&S.ev.n!==n)push()}}
setInterval(()=>{if(net.role!=='guest'&&S&&S.phase==='play'&&S.run&&left()<=0){over(false);push()}},150);
function hold(on){                                    // stop the clock while someone is away
  if(net.role==='guest'||!S||S.phase!=='play'||S.left==null)return;
  if(on&&S.run){freeze();S.run=false}else if(!on&&!S.run&&!document.hidden&&(!S.duo||net.conn&&net.conn.open)){S.at=Date.now();S.run=true}else return;
  push();
}
document.addEventListener('visibilitychange',()=>{hold(document.hidden);if(!document.hidden&&net.peer&&net.peer.disconnected&&!net.peer.destroyed)try{net.peer.reconnect()}catch{}});
const PREFIX='reel2reel-v1-';
const ice={debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:['turn:eu-0.turn.peerjs.com:3478','turn:us-0.turn.peerjs.com:3478'],username:'peerjs',credential:'peerjsp'}]}};
const status=t=>$('l-status').textContent=t;
function keepAlive(p){p.on('disconnected',()=>{if(!p.destroyed)setTimeout(()=>{try{p.reconnect()}catch{}},1000)})}
function host(){
  net.role='host';net.names=[myName(),''];show('s-lobby');status('Connecting…');lobby();
  const tryOpen=n=>{net.code=Array.from({length:4},()=>rand([...'ABCDEFGHJKMNPQRSTUVWXYZ'])).join('');lobby();
    const p=net.peer=new Peer(PREFIX+net.code,ice);keepAlive(p);
    p.on('open',()=>status('Open this game on the other phone and enter the code.'));
    p.on('connection',c=>c.on('open',()=>{const old=net.conn;net.conn=c;if(old&&old!==c)try{old.close()}catch{};wire(c)}));
    p.on('error',e=>{if(e.type==='unavailable-id'&&n<5){p.destroy();tryOpen(n+1)}else if(net.conn==null)status('Trouble connecting. Retrying…')})};
  tryOpen(0);
}
function join(code){
  code=code.toUpperCase().replace(/[^A-Z]/g,'');if(code.length!==4)return toast('Enter the 4-letter room code');
  net.role='guest';net.code=code;net.names=['',myName()];show('s-lobby');status('Joining…');lobby();
  const p=net.peer=new Peer(ice);keepAlive(p);
  net.dial=()=>{if(net.role!=='guest'||net.peer!==p||net.conn&&net.conn.open)return;const c=p.connect(PREFIX+code,{reliable:true});
    if(c)c.on('open',()=>{net.conn=c;wire(c);send({t:'hello',name:net.names[1]});history.replaceState(null,'','?room='+code)});clearTimeout(net.timer);net.timer=setTimeout(net.dial,5000)};
  p.on('open',()=>net.dial());
  p.on('error',e=>{if(e.type==='peer-unavailable')status('No room '+code+' yet. Still trying…')});
}
function wire(c){
  c.on('data',m=>{if(net.conn===c)hear(m)});
  c.on('close',()=>{if(net.conn!==c)return;net.conn=null;if(net.role==='host'){hold(true);if(S)toast('Lost '+net.names[1]+'. The clock is stopped.');lobby()}else if(net.role==='guest'){toast('Reconnecting…');net.timer=setTimeout(net.dial,600)}});
}
function hear(m){
  if(m.t==='bye'){toast((net.names[1-me()]||'Your partner')+' left.');if(net.role==='guest')leave(true);else{net.conn=null;hold(true);lobby()}return}
  if(net.role==='host'){
    if(m.t==='hello'){net.names[1]=String(m.name).slice(0,12)||'Player 2';if(S)S.names=net.names;send({t:'names',names:net.names});lobby();if(S){push();hold(false)}}
    else{const n=S&&S.ev.n;act(m,1);if(S&&S.ev.n!==n)push()}
  }else if(m.t==='names'){net.names=m.names;status('You’re in. '+m.names[0]+' starts the game.');lobby()}
  else if(m.t==='state')ready.then(()=>{S=m.s;S.at=Date.now();render()});
}
function leave(quiet){if(!quiet)send({t:'bye'});clearTimeout(net.timer);const p=net.peer;net.peer=net.conn=net.dial=null;net.role='solo';S=null;shown=0;$('sheet').hidden=true;setTimeout(()=>{try{p&&p.destroy()}catch{}},400);history.replaceState(null,'',location.pathname);show('s-home')}
function lobby(){
  $('l-code').textContent=net.code||'····';$('b-share').hidden=net.role==='guest';$('l-seats').replaceChildren(...[0,1].map(i=>{const d=make('div','seat',net.names[i]||'Waiting…');d.append(make('span','dim',i===me()?'You':''));return d}));
  const ok=net.role==='host'&&net.conn&&net.conn.open&&net.names[1];$('b-start').disabled=!ok;$('b-start').textContent=net.role==='guest'?'Waiting for '+(net.names[0]||'the host'):ok?'Start':'Waiting for player 2';
}
/* ---------- sound ---------- */
let audio,sound=store.get('sound',true);
function beep(notes,type='triangle',vol=.09){if(!sound)return;try{audio??=new(window.AudioContext||webkitAudioContext)();if(audio.state!=='running')audio.resume();let t=audio.currentTime;for(const [f,d] of notes){const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+d);t+=d*.55}}catch{}}
const SOUND={good:()=>beep([[523,.12],[784,.2]]),card:()=>beep([[523,.1],[659,.1],[784,.1],[1047,.3]]),reel:()=>beep([[392,.12],[523,.12],[659,.12],[784,.3]]),win:()=>beep([[523,.15],[659,.15],[784,.15],[1047,.2],[1319,.5]]),miss:()=>beep([[196,.18],[147,.3]],'sawtooth',.05),dupe:()=>beep([[247,.15]],'square',.04),dead:()=>beep([[247,.15]],'square',.04),end:()=>beep([[392,.2],[330,.2],[262,.5]]),swap:()=>beep([[659,.1],[659,.15]]),tool:()=>beep([[880,.12]])};
/* ---------- screen ---------- */
let typed='',shown=0,lastLen=0,lastTick=0,hadSpot=false,toastT;
function show(id){document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('on',s.id===id));document.body.classList.toggle('playing',id==='s-play');scrollTo(0,0)}
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2400)}
const myTurn=()=>S&&S.phase==='play'&&turn()===me();
function frame(id,type,cls=''){const d=make('div','fr '+type+' '+cls);d.append(make('span','',nameOf(id,type)));return d}
function render(){
  if(!S)return;
  const fresh=S.ev.n!==shown;shown=S.ev.n;
  if(fresh){SOUND[S.ev.k]&&SOUND[S.ev.k]();if(S.chain.length!==lastLen||S.ev.k==='start'||S.spot&&!hadSpot)typed='';hadSpot=!!S.spot}
  if(S.phase==='over'){$('sheet').hidden=true;lastLen=0;return wrap(fresh)}
  show('s-play');
  const type=nextType(),cur=S.chain.at(-1),mine=myTurn(),k=links(),roll=S.mode==='roll';
  $('count').textContent=roll?k+(k===1?' link':' links'):Math.ceil(k/2)+' actors used';
  $('clock').hidden=S.left==null;
  const stage=$('stage');stage.textContent='';
  if(roll){const r=Math.floor(k/REEL)+(S.phase==='pick'?0:1);stage.append(make('b','',r<=REELS?'Reel '+r+' of '+REELS:'Encore '+(r-REELS)));const p=make('span','pips');for(let i=0;i<REEL;i++)p.append(make('i',i<(S.phase==='pick'?REEL:k%REEL)?'on':''));stage.append(p);
    $('card').textContent=(S.card.done?'✓ ':'Bonus: use ')+CARDS[S.card.id][0]}
  else{stage.append(make('b','','Get to '+FILMS[S.target].t+' ('+FILMS[S.target].y+')'));$('card').textContent='Best possible: '+S.par+(S.par===1?' actor':' actors')}
  $('card').className='card'+(roll&&S.card.done?' done':'');
  if(S.chain.length!==lastLen||fresh&&S.ev.k==='start'){
    const s=$('strip');s.replaceChildren(...S.chain.map((id,i)=>frame(id,isFilm(i)?'film':'actor',i===S.chain.length-1&&lastLen<S.chain.length?'new':'')));
    if(!roll){s.append(Object.assign(make('div','fr gap'),{innerHTML:'<span>…</span>'}),frame(S.target,'film','goal'))}
    requestAnimationFrame(()=>s.scrollTo({left:roll?s.scrollWidth:Math.max(0,s.children[S.chain.length-1].offsetLeft-60),behavior:'smooth'}));
    if(S.chain.length>lastLen&&lastLen){const c=$('clock');c.classList.remove('gain');void c.offsetWidth;c.classList.add('gain')}
    lastLen=S.chain.length;
  }
  $('who').textContent=!S.duo?'':mine?'Your turn':S.names[turn()]+'’s turn';
  $('q').textContent=type==='actor'?'Who’s in':'Another movie with';
  const n=$('node');n.textContent=nameOf(cur,other(type));if(type==='actor')n.append(' ',make('small','',FILMS[cur].y));
  const msg=$('msg');msg.className='msg '+S.ev.k;msg.textContent=S.ev.t||'';
  if(S.doubt!=null){const b=make('button','','Count it'+(roll?' ('+S.house+' left)':''));b.onclick=()=>move({t:'count'});msg.append(b)}
  if(fresh&&['miss','dupe','dead'].includes(S.ev.k)&&S.ev.by===me()){const b=$('box');b.classList.remove('shake');void b.offsetWidth;b.classList.add('shake');typed='';try{navigator.vibrate&&navigator.vibrate(50)}catch{}}
  $('box').hidden=$('kb').hidden=!mine;$('sug').hidden=!mine;$('help').hidden=mine||S.phase!=='play';
  if(!mine&&S.phase==='play')$('help').replaceChildren(make('b','','Help out loud'),make('div','',roll&&k%REEL===REEL-1?'Last link of this reel.':'You name the '+(type==='actor'?'movie':'actor')+' after this.'));
  tools();typing();
  $('sheet').hidden=S.phase!=='pick';if(S.phase==='pick')sheet();
  tick();
}
function tools(){
  const free=S.mode==='connect',list=free?[['spot','Hint'],['cut','Undo']]:[['spot'],['cut'],...(S.left==null?[]:[['time']])];
  $('tools').replaceChildren(...list.map(([k,l])=>{const b=make('button','',l||TOOLS[k][0]);if(!free)b.append(make('b','',S.tools[k]));b.disabled=!free&&!S.tools[k]||k==='spot'&&!!S.spot||k==='cut'&&(free?links()<1:links()%REEL===0);b.onclick=()=>move({t:'tool',k});return b}));
  if(free||S.left==null){const g=make('button','','Give up');arm(g,()=>move({t:'giveup'}));$('tools').append(g)}
}
function typing(){
  if(!myTurn())return;
  const type=nextType(),box=$('box');box.textContent='';
  if(typed)box.append(typed,make('i'));else box.append(make('i'),make('em','',type==='actor'?' Type an actor':' Type a movie'));
  const s=$('sug');s.textContent='';const spot=!typed&&S.spot;s.classList.toggle('spot',!!spot);
  const ids=spot||find(typed,type);
  if(!ids.length)return void s.append(make('p','',words(typed).join('').length<2?(type==='actor'?'Try “br pi” for Brad Pitt.':'Try “dark kn” for The Dark Knight.'):'Not in our records. Check the spelling or try another.'));
  ids.forEach((id,i)=>{const u=used(id,type),b=make('button',(i===0&&!spot?'first ':'')+(u?'used ':'')+type);const n=make('span','',nameOf(id,type));b.append(n);if(u)b.append(make('small','','Used'));else if(type==='film')n.append(make('small','',FILMS[id].y));b.disabled=u;b.onclick=()=>move({t:'link',id,k:S.chain.length});s.append(b)});
}
function press(k){
  if(!myTurn())return;
  if(k==='go'){const id=find(typed,nextType()).find(x=>!used(x,nextType()));if(id!=null)move({t:'link',id,k:S.chain.length});return}
  if(k==='del')typed=typed.slice(0,-1);else if(k===' '){if(typed&&!typed.endsWith(' '))typed+=' '}else if(typed.length<30)typed+=typed===''||typed.endsWith(' ')?k.toUpperCase():k;
  typing();
}
let digits=false;
function keys(){
  const rows=[[...(digits?'1234567890':'qwertyuiop')],[...'asdfghjkl'],['123',...'zxcvbnm','del'],[' ','go']];
  $('kb').replaceChildren(...rows.map(r=>{const d=make('div','kr');for(const k of r){const b=make('button',{123:'wide',del:'wide',' ':'space',go:'go'}[k]||'',{123:digits?'QWE':'123',del:'⌫',' ':'space',go:'Go'}[k]||k.toUpperCase());b.type='button';if(k==='del')b.setAttribute('aria-label','Delete');
    b.addEventListener('pointerdown',e=>{e.preventDefault();if(k==='123'){digits=!digits;keys()}else press(k)});d.append(b)}return d}));
}
document.addEventListener('keydown',e=>{if(!$('s-play').classList.contains('on')||e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key==='Enter'?'go':e.key==='Backspace'?'del':/^[a-z0-9 ]$/i.test(e.key)?e.key.toLowerCase():null;if(k){e.preventDefault();press(k)}});
function sheet(){
  const r=links()/REEL;$('p-title').textContent=r%1?'':r>=REELS?'Encore!':'Reel '+r+' done';
  $('p-sub').textContent=(S.picks>1?'Scene card bonus: pick two tools.':'Pick a tool to take with you.')+(S.duo?' You swap jobs next.':'');
  $('p-list').replaceChildren(...Object.entries(TOOLS).filter(([k])=>k!=='time'||S.left!=null).map(([k,[n,t]])=>{const b=make('button','pick',n+' ('+S.tools[k]+')');b.append(make('span','',t));b.onclick=()=>move({t:'pick',k});return b}));
}
function tick(){
  if(!S||S.left==null||S.phase==='over')return;
  const ms=left(),s=Math.ceil(ms/1000),c=CLOCK[S.diff];$('secs').textContent=s;
  document.querySelector('.ring').style.strokeDashoffset=226.2*(1-ms/(c.cap*1000));
  const low=s<=10&&S.phase==='play';$('clock').classList.toggle('low',low);
  document.querySelector('.clock .spin').style.animationPlayState=S.run?'running':'paused';
  if(low&&S.run&&s!==lastTick&&s>0){lastTick=s;beep([[1200,.04]],'square',.03)}
}
setInterval(tick,100);
function chainText(){return S.chain.map((id,i)=>nameOf(id,isFilm(i)?'film':'actor')).join(' → ')}
function wrap(fresh){
  show('s-over');const roll=S.mode==='roll',k=links(),actors=Math.floor(S.chain.length/2);
  let stars=0;
  if(roll){
    const key='best-'+S.diff,old=store.get(key,0);if(fresh&&k>old)store.set(key,k);
    $('o-title').textContent=S.win?'That’s a wrap!':S.left===0?'Out of film':'Cut!';
    $('o-sub').textContent=S.win?'Five reels, no repeats. You did it.':k>old&&k?'Your longest chain yet on this clock.':'Best on this clock: '+Math.max(old,k)+' links';
    facts([[k,'links'],[S.bonus,'scene cards'],[S.misses,'misses']]);
  }else{
    stars=S.win?Math.max(1,(actors<=S.par?3:actors===S.par+1?2:1)-(S.hints?1:0)):0;
    $('o-title').textContent=S.win?'Connected!':'Cut!';$('o-sub').textContent=S.win?'★'.repeat(stars)+'☆'.repeat(3-stars):'You were heading for '+FILMS[S.target].t+'.';
    facts([[actors,'actors used'],[S.par,'best possible'],[S.hints,'hints']]);
  }
  $('o-list').replaceChildren(...S.chain.map((id,i)=>make('span',isFilm(i)?'film':'actor',nameOf(id,isFilm(i)?'film':'actor')+(S.marks.includes(i)?' *':''))));
  const t=nextType();$('o-miss').textContent=S.win||!S.could.length?(S.marks.length?'* counted on your word':''):'You could have said '+S.could.map(x=>nameOf(x,t)).join(', ')+'.';
  $('b-more').hidden=!(roll&&S.win);$('b-again').className='btn'+(roll&&S.win?' alt':'');
}
function facts(l){$('o-facts').replaceChildren(...l.map(([n,t])=>{const d=make('div');d.append(make('b','',n),t);return d}))}
/* ---------- buttons ---------- */
function arm(b,fn){const l=b.textContent;let t;b.onclick=()=>{if(b.dataset.armed){clearTimeout(t);delete b.dataset.armed;b.textContent=l;fn()}else{b.dataset.armed=1;b.textContent='Tap again';t=setTimeout(()=>{delete b.dataset.armed;b.textContent=l},2500)}}}
const opt=store.get('opt',{mode:'roll',diff:'easy',len:'2'}),myName=()=>$('name').value.trim()||'Player '+(me()+1);
function options(){for(const k of['mode','diff','len'])$(k).querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.v===opt[k]);b.onclick=()=>{opt[k]=b.dataset.v;store.set('opt',opt);options()}});$('row-diff').hidden=opt.mode!=='roll';$('row-len').hidden=opt.mode==='roll'}
options();keys();
$('name').value=store.get('name','')||(()=>{try{return localStorage.getItem('cd-name')||''}catch{return''}})();$('name').oninput=()=>store.set('name',$('name').value.trim());
const begin=duo=>ready.then(()=>{if(!FILMS.length)return;newGame({...opt,duo,names:duo?net.names:[myName(),'']});push()});
$('b-one').onclick=()=>{net.role='solo';if(!FILMS.length)toast('Loading the movies…');begin(false)};
$('b-create').onclick=()=>host();$('b-join').onclick=()=>join($('joincode').value);
$('joincode').onkeydown=e=>{if(e.key==='Enter')$('b-join').click()};
$('b-start').onclick=()=>begin(true);$('b-leave').onclick=()=>leave();$('b-home').onclick=()=>leave();arm($('b-quit'),()=>leave());
$('b-again').onclick=()=>move({t:'again'});$('b-more').onclick=()=>move({t:'more'});
const label=()=>$('b-sound').textContent=sound?'Sound on':'Sound off';label();$('b-sound').onclick=()=>{sound=!sound;store.set('sound',sound);label();if(sound)SOUND.good()};
async function share(d){try{if(navigator.share)return await navigator.share(d)}catch{return}try{await navigator.clipboard.writeText([d.text,d.url].filter(Boolean).join('\n'));toast('Copied')}catch{toast(d.url||'Could not copy')}}
$('b-share').onclick=()=>share({title:'Reel to Reel',text:'Join my game. Code '+net.code,url:location.origin+location.pathname+'?room='+net.code});
$('b-sharechain').onclick=()=>share({text:'Reel to Reel: '+links()+' links\n'+chainText()});
const room=new URLSearchParams(location.search).get('room');if(room){$('joincode').value=room.slice(0,4).toUpperCase();join(room)}
window.R2R={get S(){return S},get FILMS(){return FILMS},get ACTORS(){return ACTORS},find,best,act,left};
