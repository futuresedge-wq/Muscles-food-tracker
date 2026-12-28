'use strict';
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),R=Math.round,n=x=>R(x).toLocaleString('en-CA');
const M=['Breakfast','Lunch','Dinner','Snacks'],LS='muscles-1';
// off = products fetched from Open Food Facts, own = foods typed in by the user. Kept apart on purpose: Open Food Facts data is share-alike (ODbL).
let S={days:{},own:[],off:{},scans:{},t:null},BASE=[],SRC='',off=0,tab='food',cur=null,ed=-1,meal=0,back=null,pend='';
try{const x=JSON.parse(localStorage.getItem(LS));if(x)S={...S,...x}}catch{}
function save(){try{localStorage.setItem(LS,JSON.stringify(S))}catch{document.body.insertAdjacentHTML('afterbegin','<p class="warn" role="alert">This phone would not save that. Storage may be full, or private browsing may be on.</p>')}}
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const at=o=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+o);return d};
const items=()=>S.days[key(at(off))]||=[];
const tot=a=>(a||[]).reduce((t,i)=>{for(const x of'kpcf')t[x]+=i[x]*i.s;return t},{k:0,p:0,c:0,f:0});
const num=x=>x===''||x==null||!isFinite(+x)?null:+x;

// A Health Canada food holds values per 100 g (v) and its household measures (ms); this sets it to one of them.
const at100=(f,[u,g])=>({...f,u,g,k:f.v[0]*g/100,p:f.v[1]*g/100,c:f.v[2]*g/100,f:f.v[3]*g/100});

/* ---------- barcodes ---------- */
const check=c=>{const d=[...c].map(Number),k=d.pop();return(10-d.reverse().reduce((s,x,i)=>s+x*(i%2?1:3),0)%10)%10===k};
function upce(c){const[n0,a,b,d,e,f,g,k]=c;const m='012'.includes(g)?a+b+g+'0000'+d+e+f:g==='3'?a+b+d+'00000'+e+f:g==='4'?a+b+d+e+'00000'+f:a+b+d+e+f+'0000'+g;return n0+m+k}
// Everything is stored as 13 digits (EAN-13), or 8 for a true EAN-8.
function norm(code,fmt=''){let c=String(code).replace(/\D/g,'');if(c.length===8&&!/EAN/i.test(fmt)&&'01'.includes(c[0])){const x=upce(c);if(check(x))c=x}if(c.length===14&&c[0]==='0')c=c.slice(1);if(c.length===12)c='0'+c;return(c.length===13||c.length===8)&&check(c)?c:null}
let ready=null;
function engine(){return ready||=ZXingWASM.prepareZXingModule({overrides:{locateFile:p=>p.endsWith('.wasm')?'zxing_reader.wasm':p},fireImmediately:true})}
async function read(img){await engine();const r=await ZXingWASM.readBarcodes(img,{formats:['EAN-13','EAN-8','UPC-A','UPC-E'],tryHarder:true,maxNumberOfSymbols:1});for(const x of r){const c=x.isValid!==false&&norm(x.text,x.format);if(c)return c}return null}
let stream=null,run=0;
function stopCam(){run++;stream?.getTracks().forEach(t=>t.stop());stream=null;$('vid').srcObject=null}
async function startCam(){stopCam();const me=run;$('sm').textContent='Starting the camera...';
 try{const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
  if(me!==run){s.getTracks().forEach(t=>t.stop());return}stream=s;$('vid').srcObject=s;await $('vid').play();await engine();
 }catch(e){if(me===run)$('sm').textContent=e?.name==='NotAllowedError'?'Camera access is blocked. Allow it in your browser settings, or use a photo or the number below.':'The scanner could not start. Use a photo or the number below.';return}
 if(me!==run)return;$('sm').textContent='Hold the barcode inside the box.';
 const cv=document.createElement('canvas'),x=cv.getContext('2d',{willReadFrequently:true});let last='';
 while(me===run){const v=$('vid');if(v.videoWidth){cv.width=v.videoWidth;cv.height=v.videoHeight;x.drawImage(v,0,0);let c=null;try{c=await read(x.getImageData(0,0,cv.width,cv.height))}catch{}
   if(me!==run)return;if(c&&c===last){navigator.vibrate?.(60);lookup(c);return}last=c||''}   // two matching reads in a row
  await new Promise(r=>setTimeout(r,120))}}

/* ---------- Open Food Facts ---------- */
function fromOFF(code,p){const u=p.nutriments||{};const g100=k=>num(u[k+'_100g']);
 let k=g100('energy-kcal');if(k==null&&num(u['energy_100g'])!=null)k=u['energy_100g']/4.184;
 const pr=g100('proteins'),c=g100('carbohydrates'),f=g100('fat');if([k,pr,c,f].some(x=>x==null||x<0))return null;
 const g=num(p.serving_quantity)>0?num(p.serving_quantity):100,m=g/100,ml=/ml/i.test(p.serving_quantity_unit||p.product_quantity_unit||'');
 return{n:p.product_name||p.generic_name||'Unnamed product',b:(p.brands||'').split(',')[0].trim(),u:num(p.serving_quantity)>0?(p.serving_size||g+(ml?' ml':' g')):'100 '+(ml?'ml':'g'),g,ml,k:k*m,p:pr*m,c:c*m,f:f*m,code,src:'off'}}
const odd=f=>{const s=4*f.p+4*f.c+9*f.f;return f.src==='off'&&Math.abs(s-f.k)>Math.max(25,f.k*.25)};
async function lookup(code){stopCam();const own=S.own.find(f=>f.code===code),hit=own||S.off[code];
 if(hit){if(!S.scans[code])S.scans[code]='ok';save();return amount(hit)}
 stage('scan');$('sm').textContent='Looking up '+code+'...';const me=run,ac=new AbortController(),tm=setTimeout(()=>ac.abort(),12000);
 try{const r=await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,generic_name,brands,serving_size,serving_quantity,serving_quantity_unit,product_quantity_unit,nutriments&app_name=MusclesFoodTracker&app_version=1`,{signal:ac.signal});
  if(me!==run)return;
  if(r.status!==404&&!r.ok)throw Error(r.status);
  const j=await r.json().catch(()=>{if(r.status===404)return{};throw Error('bad reply')});if(me!==run)return;
  const raw=r.status===404||!j.product||j.status===0?null:j.product,f=raw&&fromOFF(code,raw);
  if(f){S.off[code]=f;S.scans[code]='ok';save();amount(f)}
  else{S.scans[code]='missing';save();own_(raw?'Found it, but the nutrition numbers are incomplete. Copy them from the label once and this barcode will work next time.':'This one is not in the database yet. Copy the numbers from the label once and it will work next time.',{code,n:raw?.product_name||''})}
 }catch(e){if(me!==run)return;pend=code;$('sm').innerHTML='Could not reach the food database. Check your connection. <button type="button" id="again">Try again</button>'}finally{clearTimeout(tm)}}

/* ---------- add / edit sheet ---------- */
function stage(s){for(const x of['pick','scan','own','amt'])$('s-'+x).hidden=x!==s;if(!$('add').open)$('add').showModal()}
function pick(m){meal=m;$('at').textContent='Add to '+M[m];$('q').value='';results();stage('pick')}
function scan(){$('at').textContent='Scan a barcode';$('ci').value='';stage('scan');startCam()}
function own_(msg,f={}){back=f;$('at').textContent='Add a food';$('om').textContent=msg;$('om').hidden=!msg;$('on').value=f.n||'';$('ou').value=f.u||'';$('og').value=f.g||'';for(const x of'kpcf')$('o'+x).value=f[x]==null?'':R(f[x]*10)/10;stage('own')}
const all=()=>[...S.own,...Object.values(S.off).filter(f=>!S.own.some(o=>o.code===f.code)),...BASE];
let shown=[];
// Loose word matching: ignores plurals, and "cooked" also finds roasted, boiled and so on.
const COOK='cooked|roasted|baked|boiled|broiled|grilled|fried|braised|stewed|poached|scrambled|toasted';
const stem=w=>w.length>4&&/(ies|y)$/.test(w)?w.replace(/(ies|y)$/,''):w.length>3?w.replace(/(oes|s)$/,x=>x==='oes'?'o':''):w;
function results(){const w=$('q').value.toLowerCase().replace(/yoghurt|yogourt/g,'yogurt').split(/[^a-z0-9%.]+/).filter(Boolean).map(x=>{const t=stem(x).replace(/[.%]/g,'\\$&');return new RegExp('(^|[^a-z0-9])'+(/^cook(ed)?$/.test(x)?'('+COOK+')':t))});
 shown=w.length?all().map(f=>{const nm=f.n.toLowerCase(),t=nm+' '+(f.b||'').toLowerCase();if(!w.every(r=>r.test(t)))return null;return{f,s:(f.top||!f.id?0:1000)+(f.baby?2000:0)+(w[0].test(nm.slice(0,14))&&nm.search(w[0])===0?0:300)+(nm.search(w[0])<0?200:0)+nm.length}}).filter(Boolean).sort((a,b)=>a.s-b.s).slice(0,50).map(o=>o.f):all().filter(f=>f.top||!f.id).slice(0,60);
 $('res').innerHTML=shown.map((f,i)=>`<button type="button" class="item" data-f="${i}"><span>${esc(f.n)}<small>${esc([f.id?'':f.b,f.u].filter(Boolean).join(', '))}, ${R(f.p)} g protein</small></span><b>${n(f.k)}</b></button>`).join('')||'<p>No match. Try fewer words, scan the package, or add it below.</p>'}
function amount(f,e=-1){const b=f.id&&BASE.find(x=>x.id===f.id);cur=b?{...f,ms:b.ms,v:b.v}:f;ed=e;f=cur;$('at').textContent=e<0?'Add food':'Edit food';$('an').textContent=f.n;$('ab').textContent=[f.b,f.ms?'':'1 serving is '+f.u,f.src==='off'?'from Open Food Facts':f.id?'Health Canada':''].filter(Boolean).join(' | ');
 $('aw').hidden=!odd(f);$('aw').textContent='These calories and macros do not add up. Check them against the label.';
 $('au').innerHTML=(f.ms?f.ms.map((m,i)=>`<option value="${i}">${esc(m[0])}</option>`).join(''):'<option value="s">servings</option>')+(f.g?`<option value="g">${f.ml?'ml':'grams'}</option>`:'');{const i=f.ms?f.ms.findIndex(m=>m[0]===f.u):-1;$('au').value=f.ms?(i<0?'g':i):'s'}$('as').value=e<0?1:$('au').value==='g'?R(f.s*f.g*10)/10:R(f.s*100)/100;unit=$('au').value;$('am').innerHTML=M.map((m,i)=>`<option value="${i}">${m}</option>`).join('');$('am').value=e<0?meal:f.m;
 $('asave').textContent=e<0?'Add':'Save';$('adel').hidden=e<0;$('fix').hidden=!(e<0&&f.code);calc();stage('amt')}
let unit='s';const grams=u=>u==='g'?1:u==='s'?cur.g:cur.ms[u][1];
const serv=()=>{const v=+$('as').value||0,u=$('au').value;return u==='s'?v:v*grams(u)/cur.g};
function calc(){const s=serv();$('ai').textContent=`${n(cur.k*s)} calories, ${R(cur.p*s)} g protein, ${R(cur.c*s)} g carbs, ${R(cur.f*s)} g fat`}

/* ---------- screens ---------- */
const bar=(l,v,t)=>`<div><div class="row sp"><span>${l}</span><span>${R(v)}${t?' / '+t:''} g</span></div>${t?`<div class="bar"><i style="width:${Math.min(100,v/t*100)}%"></i></div>`:''}</div>`;
function food(){const d=items(),t=tot(d),g=S.t,c=2*Math.PI*44,left=g?g.k-R(t.k):0;
 $('day').textContent=off===0?'Today':off===-1?'Yesterday':at(off).toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric'});$('next').disabled=off>=0;$('next').style.opacity=off>=0?.3:1;
 $('sum').innerHTML=(g?`<div class="ring"><svg viewBox="0 0 102 102" aria-hidden="true"><circle cx="51" cy="51" r="44" stroke="#3a3a3a"/><circle cx="51" cy="51" r="44" stroke="#ff0080" stroke-dasharray="${Math.min(1,t.k/g.k)*c} ${c}"/></svg><div><b>${n(Math.abs(left))}</b><span>${left>=0?'calories left':'over target'}</span></div></div><p class="g" style="text-align:center;margin-bottom:14px">${n(t.k)} eaten of ${n(g.k)}</p>`:`<div style="text-align:center;margin-bottom:14px"><div class="big">${n(t.k)}</div><p>calories today</p><button data-v="targets" style="margin-top:10px">Set daily targets</button></div>`)+`<div class="stack">${bar('Protein',t.p,g?.p)+bar('Carbs',t.c,g?.c)+bar('Fat',t.f,g?.f)}</div>`;
 $('meals').innerHTML=M.map((m,i)=>{const a=d.map((x,j)=>({x,j})).filter(o=>o.x.m===i);return`<div class="card"><div class="row sp" style="margin-bottom:10px"><div><h3>${m}</h3><span class="g">${a.length?n(tot(a.map(o=>o.x)).k)+' calories':'Nothing logged yet'}</span></div><button class="go" data-add="${i}" aria-label="Add food to ${m}">Add</button></div>${a.map(({x,j})=>`<button class="item" data-ed="${j}"><span>${esc(x.n)}<small>${x.u==='g'?R(x.s*10)/10+' g':R(x.s*100)/100+' x '+esc(x.u)}</small></span><b>${n(x.k*x.s)}</b></button>`).join('')}</div>`}).join('')}
function week(){const w=[-6,-5,-4,-3,-2,-1,0].map(o=>({o,t:tot(S.days[key(at(o))])})),L=w.filter(x=>x.t.k>0),mx=Math.max(S.t?.k||1,...w.map(x=>x.t.k)),av=x=>L.length?L.reduce((a,b)=>a+b.t[x],0)/L.length:0;
 $('wkt').textContent=S.t?'Target '+n(S.t.k):'No target set yet';
 $('days').innerHTML=w.map(x=>`<div>${x.t.k?n(x.t.k):'–'}<i style="height:${x.t.k/mx*75}%"></i>${at(x.o).toLocaleDateString('en-CA',{weekday:'short'})}</div>`).join('');
 $('wks').innerHTML=[[L.length+'/7','days logged'],[n(av('k')),'average calories'],[R(av('p'))+' g','average protein']].map(a=>`<div><div class="big" style="font-size:clamp(24px,6vw,38px)">${a[0]}</div><span class="g">${a[1]}</span></div>`).join('')}
function foods(){const v=Object.values(S.scans),c=x=>v.filter(y=>y===x).length;
 $('tally').textContent=v.length?`${v.length} different products scanned: ${c('ok')} found, ${c('missing')} missing, ${c('wrong')} with wrong numbers.`:'Scan about 30 things from your kitchen. This keeps count of how many are found. Tap "Numbers don\'t match the label" on any that are wrong.';
 $('mine').innerHTML=S.own.map((f,i)=>`<div class="item"><span>${esc(f.n)}<small>${esc(f.u)}, ${n(f.k)} calories</small></span><span class="row"><button data-of="${i}">Edit</button><button data-od="${i}">Delete</button></span></div>`).join('')||'<p class="g">Nothing yet.</p>';
 $('src').innerHTML=(SRC==='cnf'?`${n(BASE.length)} foods from the Canadian Nutrient File, Health Canada. Contains information licensed under the Open Government Licence - Canada. `:`${BASE.length} starter foods with approximate values. `)+'Barcode data from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, available under the Open Database License. What you log stays on this phone.'}
const macro=()=>{const s=4*$('tp').value+4*$('tc').value+9*$('tq').value;$('tm').textContent=s?'These macros add up to '+n(s)+' calories.':''};
function targets(){if(S.t){$('tk').value=S.t.k;$('tp').value=S.t.p;$('tc').value=S.t.c;$('tq').value=S.t.f}$('tmsg').textContent='';macro()}
const V={food,week,foods,targets};
function show(){for(const v in V)$('v-'+v).hidden=v!==tab;document.querySelectorAll('nav button').forEach(b=>{b.className=b.dataset.v===tab?'on':'';b.setAttribute('aria-current',b.dataset.v===tab?'page':'false')});V[tab]()}
function done(){$('add').close();save();show()}

document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.v){tab=d.v;show();scrollTo(0,0)}else if('x'in d)b.closest('dialog').close();else if(d.add)pick(+d.add);else if(d.ed)amount(items()[d.ed],+d.ed);else if(d.f)amount(shown[d.f]);
 else if(d.of)own_('',{...S.own[d.of],edit:+d.of});else if(d.od){if(b.dataset.sure){S.own.splice(d.od,1);save();foods()}else{b.dataset.sure=1;b.textContent='Tap again'}}
 else if(b.id==='again')lookup(pend)});
$('add').addEventListener('close',stopCam);document.addEventListener('visibilitychange',()=>{if(document.hidden){if(stream){stopCam();$('add').close()}}else if(!$('add').open&&tab!=='targets')show()});
$('prev').onclick=()=>{off--;show()};$('next').onclick=()=>{if(off<0){off++;show()}};
$('scan1').onclick=()=>{const h=new Date().getHours();meal=h<11?0:h<15?1:h<21?2:3;scan()};$('scan2').onclick=scan;
$('q').oninput=results;$('as').oninput=calc;$('au').onchange=()=>{const u=$('au').value,v=+$('as').value||1;if(u==='g')$('as').value=R(v*grams(unit)*10)/10;else if(unit==='g')$('as').value=u==='s'?R(v/cur.g*100)/100:1;unit=u;calc()};
$('ownb').onclick=()=>own_('',{n:$('q').value});$('newf').onclick=()=>own_('',{only:1});
$('fix').onclick=()=>{S.scans[cur.code]='wrong';save();own_('Copy the numbers from the label. Yours will be used from now on.',{...cur,src:undefined,edit:S.own.indexOf(cur)})};
$('cf').onsubmit=e=>{e.preventDefault();const c=norm($('ci').value);if(c)lookup(c);else $('sm').textContent='That number does not look right. Check every digit, including the small ones at the ends.'};
$('ph').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;stopCam();const me=run;$('sm').textContent='Reading the photo...';let c=null;try{c=await read(f)}catch{}if(me!==run)return;if(c)lookup(c);else $('sm').textContent='No barcode found in that photo. Get closer, with good light, and try again.'};
$('s-own').onsubmit=e=>{e.preventDefault();const f={n:$('on').value.trim(),u:$('ou').value.trim(),g:num($('og').value),k:+$('ok').value,p:+$('op').value,c:+$('oc').value,f:+$('of').value,ml:back.ml,src:'own'};if(back.code)f.code=back.code;
 if(back.edit>=0)S.own[back.edit]=f;else S.own.push(f);save();if(back.only||(tab==='foods'))done();else amount(f)};
$('s-amt').onsubmit=e=>{e.preventDefault();const s=serv(),a=items();if(!(s>0))return;let x={...cur,s,m:+$('am').value};if(cur.ms){const u=$('au').value;if(u!=='g'){x=at100(x,cur.ms[u]);x.s=+$('as').value}else{x=at100(x,['g',1]);x.s=+$('as').value}delete x.ms;delete x.v;delete x.top;delete x.baby}ed<0?a.push(x):a[ed]=x;tab='food';done()};
$('adel').onclick=()=>{items().splice(ed,1);done()};
$('tf').oninput=macro;$('tf').onsubmit=e=>{e.preventDefault();S.t={k:+$('tk').value,p:+$('tp').value,c:+$('tc').value,f:+$('tq').value};save();$('tmsg').textContent='Saved.'};
$('tclear').onclick=()=>{S.scans={};save();foods()};
fetch('foods.json').then(r=>r.json()).then(j=>{SRC=j.source;BASE=j.foods.map(([id,nick,full,grp,k,p,c,f,ms])=>{const m=ms.length?ms:[['100 g',100]];return at100({id,n:nick||full,b:nick?full:'',top:!!nick,baby:grp===3,v:[k,p,c,f],ms:m},m[0])});if(tab==='foods')foods();if($('add').open&&!$('s-pick').hidden)results()}).catch(()=>{});
show();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
