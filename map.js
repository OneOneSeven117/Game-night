// Same room + round gives the same island on both phones.
const LAND=[['🟩','forest'],['🟨','sand'],['🟦','water'],['⬜','snow']];
const MARK=[['🌴','palm'],['🪨','rock'],['🛖','hut'],['⚓','anchor']];
function rng(a){return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
const near=(i,j)=>Math.abs((i/5|0)-(j/5|0))+Math.abs(i%5-j%5)===1;
function allClues(m){
  const out=[];
  // kind 'land' clues go to the player who CANNOT see land, and likewise for marks.
  for(const [kind,list] of [['land',LAND],['mark',MARK]])list.forEach(([,n],v)=>{
    const has=i=>m[kind][i]===v, by=i=>m[kind].some((x,j)=>x===v&&near(i,j));
    const what=kind==='land'?n:(n==='anchor'?'an anchor':'a '+n);
    out.push({kind,text:`It is on ${what}.`,ok:has},{kind,text:`It is NOT on ${what}.`,ok:i=>!has(i)},
             {kind,text:`It is directly beside ${what}.`,ok:by},{kind,text:`It is NOT directly beside ${what}.`,ok:i=>!by(i)});
  });
  return out;
}
function puzzle(room,round){
  const r=rng(room*1000+round), pick=n=>r()*n|0;
  for(;;){
    const m={land:Array.from({length:25},()=>pick(4)),mark:Array.from({length:25},()=>pick(4))};
    const target=pick(25);
    const pool=allClues(m).filter(c=>c.ok(target)).map(c=>[r(),c]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
    let left=[...Array(25).keys()], chosen=[];
    while(left.length>1){
      // take the first clue that narrows things, alternating between players
      const want=chosen.length%2?'mark':'land';
      const c=pool.find(c=>c.kind===want&&!chosen.includes(c)&&left.some(i=>!c.ok(i))&&left.filter(c.ok).length>=Math.ceil(left.length/3));
      if(!c)break;
      chosen.push(c);left=left.filter(c.ok);
    }
    if(left.length!==1)continue;
    // drop any clue that isn't needed
    const solve=cs=>[...Array(25).keys()].filter(i=>cs.every(c=>c.ok(i)));
    for(const c of [...chosen]){const rest=chosen.filter(x=>x!==c);if(solve(rest).length===1)chosen=rest}
    const a=chosen.filter(c=>c.kind==='mark'), b=chosen.filter(c=>c.kind==='land');
    if(a.length<2||b.length<2||solve(a).length<3||solve(b).length<3)continue;
    return {m,target,clues:[a,b],solve};
  }
}
if(typeof module!=='undefined')module.exports={puzzle};
