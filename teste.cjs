const assert=require('node:assert/strict'),{change,who,add,locked}=require('./rotina.js');
const anchor='2026-12-25',init={type:'init',anchor,same:false,version:0};
for(const same of [false,true]){
 const c={...require('./rotina.js').initial(),same};
 for(let i=-730;i<=730;i++){
 const s=add(anchor,i),w=who(c,s);
 assert.equal(w,who(c,add(s,14)));assert.notEqual(w,who(c,add(s,7)));
 const a={type:'edit',s,w:w==='P'?'M':'P',n:'Teste'};
 if(locked(s))assert.throws(()=>change(c,a));
 else {const d=change(c,a);assert.equal(who(d,s),a.w);assert.equal(who(d,add(s,1)),who(c,add(s,1)))}
 }
 assert.equal(Array.from({length:14},(_,i)=>who(c,add(anchor,i))).join(''),same?'PPPPPMMMMMMMPP':'PPPMMPPMMMPPMM')
}
console.log('Rotina OK')
const c=require('./rotina.js').initial()
assert.equal(Array.from({length:11},(_,i)=>who(c,add('2026-12-17',i))).join(''),'PMMMPPMMPPP')
const a=change(c,{type:'edit',s:'2026-12-21',w:'P',n:'17h'})
const b=change(a,{type:'batch',dates:['2026-12-21','2026-12-22','2027-01-05'],target:'M'})
assert.equal(b.edits['2026-12-21'].n,'17h')
assert.equal(who(b,'2026-12-22'),'M')
assert.throws(()=>change(a,{type:'batch',dates:['2026-12-21','2026-12-25'],target:'M'}))
assert.equal(who(a,'2026-12-21'),'P')
assert.deepEqual(change(b,{type:'batch',dates:['2026-12-21','2026-12-22','2027-01-05'],target:'base'}).edits,a.edits)
