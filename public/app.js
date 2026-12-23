'use strict';{
const $=i=>document.getElementById(i),h=(t,p={},...k)=>{const e=document.createElement(t);for(const a in p)a in e?e[a]=p[a]:e.setAttribute(a,p[a]);e.append(...k.filter(x=>x!=null));return e};
const cv=(w,g)=>Object.assign(document.createElement('canvas'),{width:w,height:g}),clock=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0');
let mt;const say=(t,hold)=>{$('toast').textContent=t;$('toast').hidden=!t;clearTimeout(mt);if(!hold)mt=setTimeout(()=>$('toast').hidden=true,5000)};
let st={accounts:[]},cur='',list=[],next='',done=false,seen='',turn=0;
const mem={get(k){try{return localStorage[k]||''}catch{return''}},set(k,v){try{localStorage[k]=v}catch{}}};
async function api(m,u,b){let r;try{r=await fetch(u,{method:m,headers:{'x-app':'1',...(b?{'content-type':'application/json'}:{})},body:b?JSON.stringify(b):undefined})}catch{throw Error('The site cannot be reached. Check your connection.')}
 const j=await r.json().catch(()=>({}));if(r.status===401&&u!=='/api/login'&&u!=='/api/first'){gate();throw Error('Please log in again.')}if(!r.ok)throw Error(j.error||'Something went wrong.');return j}

/* site password */
const gate=async()=>{$('gate').hidden=false;$('app').hidden=true;const f=await fetch('/api/first').then(r=>r.json()).then(x=>x.first).catch(()=>false);$('login').hidden=f;$('first').hidden=!f;if(f)$('pwmsg').textContent='';$('gatep').textContent=f?'First time here. Enter the setup code from your server log and choose a username and password for this site.':'Enter your username and password for this site. They are not your Instagram login.'};
$('first').onsubmit=async e=>{e.preventDefault();try{await api('POST','/api/first',{code:$('f-code').value,username:$('f-un').value,password:$('f-pw').value});$('f-code').value=$('f-pw').value='';$('pwmsg').textContent='';await load();view(true)}catch(x){$('pwmsg').textContent=x.message}};
/* setup page */
const view=s=>{$('setv').hidden=!s;$('postv').hidden=s;$('t-set').setAttribute('aria-pressed',String(s));$('t-post').setAttribute('aria-pressed',String(!s));scrollTo(0,0);$('acc2msg').textContent=$('s-msg').textContent='';if(s)setup().catch(e=>$('s-msg').textContent=e.message)};
$('t-set').onclick=()=>view(true);$('t-post').onclick=()=>view(false);
const cb=()=>{let o='';try{o=new URL($('s-url').value.trim()).origin}catch{}$('s-cb').textContent=o&&o!=='null'?o+'/callback':'Fill in the address first'};
async function setup(){const c=await api('GET','/api/settings'),L=k=>c.locked.includes(k);$('s-url').value=c.publicUrl||location.origin;$('s-id').value=c.appId;$('s-sec').value=$('s-old').value=$('s-new').value='';$('s-sec').placeholder=c.hasSecret?'Saved. Leave empty to keep it.':'';cb();
 $('s-url').disabled=L('publicUrl');$('s-id').disabled=L('appId');$('s-sec').disabled=L('appSecret');$('s-pw').hidden=L('password');$('s-seclab').textContent='Stored encrypted on your server and never shown again.';
 $('k-url').classList.toggle('ok',!!c.publicUrl);$('k-id').classList.toggle('ok',!!c.appId);$('k-sec').classList.toggle('ok',c.hasSecret);
 $('setst').textContent=(!c.ready?'Follow these steps from top to bottom, once only.':st.accounts.length?'All set. You can add more accounts at the bottom any time.':'Your Meta app is saved. The last step is adding your Instagram accounts below.')+(c.locked.length?' Greyed-out fields are set in the server environment.':'')}
$('s-url').oninput=cb;$('s-copy').onclick=()=>navigator.clipboard.writeText($('s-cb').textContent).then(()=>$('s-msg').textContent='Redirect address copied.',()=>$('s-msg').textContent='Copy was blocked. Select the address and copy it.');
$('setf').onsubmit=async e=>{e.preventDefault();const b={},v=(i,k)=>{if(!$(i).disabled)b[k]=$(i).value};v('s-url','publicUrl');v('s-id','appId');v('s-sec','appSecret');b.password=$('s-old').value;b.newPassword=$('s-new').value;$('s-save').disabled=true;
 try{const x=await api('POST','/api/settings',b);await setup();seen='';await load();$('s-msg').textContent=x.ready?'Saved. Now add your Instagram accounts below.':'Saved. The App Secret is still missing.'}catch(x){$('s-msg').textContent=x.message}$('s-save').disabled=false};
$('login').onsubmit=async e=>{e.preventDefault();try{await api('POST','/api/login',{username:$('un').value,password:$('pw').value});$('pw').value='';$('pwmsg').textContent='';await load();if(!st.ready)view(true)}catch(x){$('pwmsg').textContent=x.message}};
$('out').onclick=()=>api('POST','/api/logout').then(gate,e=>say(e.message));

/* accounts */
const user=i=>st.accounts.find(a=>a.id===i)?.username;
async function load(){st=await api('GET','/api/state');$('gate').hidden=true;$('app').hidden=false;const k=JSON.stringify(st);if(k===seen)return;seen=k;
 const old=cur;if(!user(cur))cur=user(mem.get('acc'))?mem.get('acc'):st.accounts[0]?.id||'';accs();if(cur!==old||!cur)fetchReels()}
function accs(){for(const box of ['accs','accs2'])$(box).replaceChildren(...st.accounts.map(a=>h('span',{className:'acc'},h('button',{'aria-pressed':String(a.id===cur),onclick:()=>{pick(a.id);if(box==='accs2')view(false)}},'@'+a.username+(a.login?' (add again)':'')),
  h('button',{className:'x','aria-label':'Remove @'+a.username,onclick:()=>confirmBox('Remove @'+a.username+'?','This only disconnects it from this site. Nothing changes on Instagram.','Remove',()=>api('DELETE','/api/accounts/'+a.id).then(load).catch(e=>say(e.message)))},'×'))));
 $('k-acc').classList.toggle('ok',!!st.accounts.length);$('s-go').hidden=!(st.ready&&st.accounts.length);$('connect2').className='btn'+(st.ready?' main':'');$('connect2').textContent=st.accounts.length?'Add another account':'Log in with Instagram';$('connect').textContent=st.accounts.length?'Add account':'Log in with Instagram'}
const pick=i=>{if(i===cur)return;cur=i;mem.set('acc',i);accs();fetchReels()};
$('s-go').onclick=()=>view(false);$('connect').onclick=()=>{if(st.ready)location.href='/connect';else view(true)};
$('connect2').onclick=e=>{if(!st.ready){e.preventDefault();$('acc2msg').textContent='Fill in the steps above and press Save setup first.'}else try{sessionStorage.fromSetup=1}catch{}};
let onYes,onNo;function confirmBox(t,p,y,f,n){$('askh').textContent=t;$('askp').textContent=p;$('yes').textContent=y;$('no').textContent=n?'Not yet':'Go back';onYes=f;$('ask').showModal()}
$('yes').onclick=()=>{$('ask').close();onYes()};$('no').onclick=()=>$('ask').close();

/* one shared video follows the slider */
const V=document.createElement('video');V.muted=V.playsInline=true;V.preload='auto';V.style.cssText='position:fixed;width:2px;height:2px;opacity:0;pointer-events:none';document.body.append(V);let vr=null,vu='',lock=Promise.resolve(),want=null,going=false;
const ev=(n,ms=30000)=>new Promise((y,q)=>{const end=f=>()=>{clearTimeout(T);V.removeEventListener(n,ok);V.removeEventListener('error',no);f()},ok=end(y),no=end(()=>q(Error('video'))),T=setTimeout(no,ms);V.addEventListener(n,ok);V.addEventListener('error',no)});
const at=(r,t)=>{const p=lock.then(async()=>{if(vr!==r){vr=null;const p=ev('loadeddata'),o=vu;V.src=vu=r.file?URL.createObjectURL(r.file):`/api/video/${r.acc}/${r.id}`;V.load();V.play().then(()=>V.pause()).catch(()=>{});if(o?.startsWith('blob:'))URL.revokeObjectURL(o);await p;V.pause();if(!V.videoWidth)throw Error('video');vr=r;r.dur=V.duration}
 t=Math.min(Math.max(0,t),Math.max(0,r.dur-.05));if(Math.abs(V.currentTime-t)>.001){const p=ev('seeked',8000);V.currentTime=t;await p}});lock=p.catch(()=>{});return p};
const live=c=>{const x=c.getContext('2d'),w=V.videoWidth,g=V.videoHeight,k=w/g<.85?Math.max(c.width/w,c.height/g):c.width/w;x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);x.drawImage(V,(c.width-w*k)/2,(c.height-g*k)/2,w*k,g*k)};
async function show(r,t){want={r,t};if(going)return;going=true;while(want){const q=want;want=null;try{await at(q.r,q.t);if(vr===q.r){live(q.r.cvs);q.r.shown=q.t}}catch{q.r.fail()}}going=false}
function score(c){const t=cv(54,96),x=t.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0,54,96);const d=x.getImageData(0,0,54,96).data,g=[];let m=0,s=0,e=0;for(let i=0;i<d.length;i+=4){const l=.3*d[i]+.59*d[i+1]+.11*d[i+2];g.push(l);m+=l;s+=Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])}m/=5184;s/=5184;
 for(let y=1;y<95;y++)for(let i=1;i<53;i++){const p=y*54+i;e+=Math.abs(4*g[p]-g[p-1]-g[p+1]-g[p-54]-g[p+54])}return(Math.min(e/4900,60)+s*.25)*Math.max(.05,1-Math.abs(m-125)/130)}


/* posted reels */
const heads=()=>{const n=list.filter(r=>!r.done).length;$('gridh').textContent=!cur?'Your posted reels':`${n} to do, ${list.length-n} done`;$('f-todo').setAttribute('aria-pressed',String(!done));$('f-done').setAttribute('aria-pressed',String(done));let v=0;
 for(const r of list){const on=!!r.done===done;r.el.hidden=!on;v+=on}$('auto').hidden=done||!n;$('empty').textContent=v?'':!cur?'Log in with Instagram and your posted reels appear here.':busy?'Loading your reels...':done?'Nothing finished yet.':list.length?(next?'All loaded reels are done. Load more below.':'All done.'):'No reels found on this account.';$('more').hidden=!next};
let busy=false;
async function fetchReels(more){if(!more){list=[];next='';$('grid').replaceChildren()}const my=++turn;if(!cur)return heads();busy=true;heads();$('more').disabled=true;
 try{const j=await api('GET',`/api/reels/${cur}`+(more?'?after='+encodeURIComponent(next):''));if(my!==turn)return;next=j.next;for(const x of j.reels){if(list.some(r=>r.id===x.id))continue;const r={...x,acc:cur};list.push(r);$('grid').append(card(r))}}
 catch(e){if(my===turn)say(e.message,1)}if(my===turn){busy=false;$('more').disabled=false;heads()}}
$('more').onclick=()=>fetchReels(true);$('f-todo').onclick=()=>{done=false;heads()};$('f-done').onclick=()=>{done=true;heads()};
const store=(r,o)=>api('POST','/api/cover',{account:r.acc,media:r.id,...o}).catch(e=>say(e.message));
const okLink=l=>/^https:\/\/(www\.)?instagram\.com\//.test(l||'');
function fit(){const c=cv(1080,1920);live(c);return new Promise((y,n)=>c.toBlob(b=>b?y(b):n(Error('image')),'image/jpeg',.93))}
function card(r){r.cvs=cv(405,720);r.cvs.setAttribute('role','img');r.cvs.setAttribute('aria-label','Cover');const im=new Image();im.onload=()=>{if(r.shown==null){const x=r.cvs.getContext('2d'),k=Math.max(405/im.width,720/im.height);x.drawImage(im,(405-im.width*k)/2,(720-im.height*k)/2,im.width*k,im.height*k)}};im.src=`/api/thumb/${r.acc}/${r.id}`;
 const tm=h('span'),note=h('p',{className:'soft sm',hidden:true}),sl=h('input',{type:'range',min:0,max:1000,step:1,value:0,'aria-label':'Slide to choose the cover'}),lab=()=>tm.textContent=r.t==null?'Current cover':clock(r.t);
 r.fail=()=>{note.hidden=false;note.textContent='The video did not load. Try again, or choose the video file from this device.';own.hidden=false};
 r.put=async(t,keep)=>{if(!r.dur){tm.textContent='Loading video...';await at(r,0)}r.t=Math.min(Math.max(0,t),Math.max(0,r.dur-.05));sl.value=1000*r.t/r.dur;lab();r.blob=null;await show(r,r.t);if(keep)store(r,{t:r.t})};
 const go=(f,keep)=>r.put(f(),keep).catch(()=>{lab();r.fail()});let first;
 sl.oninput=()=>{const v=+sl.value;if(r.dur)go(()=>r.dur*v/1000);else{first=v;if(!r.wait)r.wait=at(r,0).then(()=>go(()=>r.dur*first/1000,true),()=>{lab();r.fail()}).finally(()=>r.wait=null);tm.textContent='Loading video...'}};
 sl.onchange=()=>{if(r.dur&&r.t!=null)store(r,{t:r.t})};
 const nud=d=>h('button',{type:'button','aria-label':d<0?'Back a little':'Forward a little',onclick:()=>go(()=>(r.t??0)+d,true)},d<0?'−':'+');
 const inp=h('input',{type:'file',accept:'video/*',className:'vh',onchange(){const f=this.files[0];if(!f)return;r.file=f;r.dur=0;if(vr===r)vr=null;note.hidden=true;go(()=>r.t??0,true)}}),own=h('label',{className:'btn',hidden:true},inp,'Choose the video file');
 if(!r.video){note.hidden=false;note.textContent='Instagram does not share this video with other sites, often because of its music. Choose the file, or pick the frame inside Instagram.';own.hidden=false;sl.disabled=true;inp.addEventListener('change',()=>sl.disabled=false)}
 const get=async()=>{if(r.t==null)throw Error('Slide to a cover first.');await at(r,r.t);return new File([await fit()],`cover-${r.id}.jpg`,{type:'image/jpeg'})};
 const sv=h('button',{type:'button',onclick:async()=>{try{if(r.blob){const f=r.blob;r.blob=null;sv.textContent='Save cover';await navigator.share({files:[f]});return}
   sv.disabled=true;const f=await get();if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name==='NotAllowedError'){r.blob=f;sv.textContent='Tap to save'}}}
   else{const a=h('a',{href:URL.createObjectURL(f),download:f.name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000);say('Cover saved.')}}catch(e){if(e.name!=='AbortError')say(e.message==='video'?'The video did not load. Try again.':e.message)}finally{sv.disabled=false}}},'Save cover');
 const fin=h('button',{type:'button',onclick:()=>mark(r,!r.done)},r.done?'Move back to do':'Mark done');r.fin=fin;
 const op=okLink(r.link)?h('a',{className:'btn main',href:r.link,target:'_blank',rel:'noopener',onclick:()=>{if(!r.done)opened=r}},'Open reel'):null;
 if(r.t!=null&&!r.done&&r.video)late(r);
 lab();r.el=h('article',{className:'card'+(r.done?' fin':'')},h('span',{className:'name'},r.caption||(r.date?new Date(r.date).toLocaleDateString():'Reel')),r.cvs,h('div',{className:'at'},h('span',{className:'soft'},'Cover'),tm),h('div',{className:'step2'},nud(-.1),sl,nud(.1)),note,own,h('div',{className:'two'},sv,op),fin);return r.el}
// reels chosen earlier show their frame again once they scroll into view
const eye=new IntersectionObserver(E=>E.forEach(e=>{if(e.isIntersecting){eye.unobserve(e.target);const r=list.find(r=>r.el===e.target);if(r&&!r.dur)r.put(r.t).catch(()=>{})}})),late=r=>queueMicrotask(()=>eye.observe(r.el));
async function mark(r,v){r.done=v;await store(r,{done:v});r.el.classList.toggle('fin',v);r.fin.textContent=v?'Move back to do':'Mark done';heads()}
/* back from Instagram: one tap to finish and move on */
let opened=null;document.addEventListener('visibilitychange',()=>{if(document.hidden||!opened)return;const r=opened;opened=null;if(!$('ask').open)confirmBox('Did you change the cover?','In Instagram: ⋯, Edit, Edit cover'+(r.t!=null?', then go to '+clock(r.t)+' or choose the saved picture':'')+'.','Yes, next reel',async()=>{const i=list.indexOf(r);await mark(r,true);const n=list.slice(i).find(x=>!x.done)||list.find(x=>!x.done);n?.el.scrollIntoView({block:'center',behavior:'smooth'})},1)});

/* best frame for everything on screen */
let halt=false;$('stop').onclick=()=>halt=true;
$('auto').onclick=async()=>{const L=list.filter(r=>!r.done&&r.t==null&&(r.video||r.file));if(!L.length)return say('Every reel shown already has a chosen frame.');halt=false;$('auto').disabled=true;$('stop').hidden=false;let i=0,miss=0;const my=turn;
 for(const r of L){if(halt||my!==turn)break;say(`Choosing cover ${++i} of ${L.length}`,1);try{await at(r,0);let b=-1,bt=0;for(let k=0;k<7;k++){const t=r.dur*(.05+.88*k/6);await at(r,t);const c=cv(108,192);live(c);const s=score(c);if(s>b){b=s;bt=t}}if(r.t==null)await r.put(bt,true)}catch{miss++;r.fail()}}
 $('auto').disabled=false;$('stop').hidden=true;say(miss?`Done. ${miss} could not be loaded.`:halt?'Stopped.':'Covers chosen. Slide any you want to change.')};

/* caption */
$('caption').value=mem.get('cap');$('caption').oninput=e=>mem.set('cap',e.target.value);$('copycap').onclick=()=>navigator.clipboard.writeText($('caption').value).then(()=>say('Caption copied.'),()=>say('Copy was blocked. Select the text and copy it.'));

const q=new URLSearchParams(location.search).get('msg');if(q)history.replaceState(null,'','/');
load().then(()=>{let f='';try{f=sessionStorage.fromSetup;sessionStorage.removeItem('fromSetup')}catch{}if(!st.ready||(q&&f)){view(true);if(q){$('acc2msg').textContent=q;$('k-acc').scrollIntoView({block:'center'})}}else if(q)say(q)}).catch(()=>{if($('gate').hidden)gate()});
}
