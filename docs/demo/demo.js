// 示範版資料層：資料存在這支手機的瀏覽器，不會上傳，也不會傳給別人。
{const KEY='dispatch-demo-v1',L=[],URLS={'demo-before':'demo/before.jpg','demo-after':'demo/after.jpg'};
const p2=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
const plus=n=>{const d=new Date();return iso(new Date(d.getFullYear(),d.getMonth(),d.getDate()+n))};
// 到場時間用「現在」推算，demo 任何時候打開都看得到紅、黃、綠燈
const clock=h=>{const d=new Date(),m=Math.max(0,Math.min(1430,Math.floor((d.getHours()*60+d.getMinutes()+h*60)/10)*10));return p2(m/60|0)+':'+p2(m%60)};
const LEAD=[['wzm','王志明','模板'],['cjj','陳俊傑','水電'],['lgh','林國華','鋼筋'],['hjs','黃金水','泥作'],['gjm','郭家銘','防水'],['wzh','吳宗翰','油漆'],['ccy','蔡財源','管線']];
const SITE=[['a','A 工地','住宅大樓',-60,120],['b','B 工地','室內裝修',-20,40],['c','C 工地','廠房',-90,-3],['d','D 工地','透天厝',-30,60],['e','E 工地','店面',-5,25],['f','F 工地','辦公室',-10,20],['g','G 工地','道路管線',-15,75]];
const ORD=[ // 工地, 工種, 領班, 需要, 實到, 狀態, 幾小時後到場, 項目[位置,內容,施工前,完工後]
['a','模板','wzm',4,4,'ack',-2,[['東側牆','牆模組立',1,0],['柱區','柱模拆除',1,0]]],
['b','水電','cjj',2,2,'ack',-3,[['浴室','給排水配管',1,1],['廚房','插座迴路配線',1,0]]],
['c','鋼筋','lgh',5,3,'ack',-2,[['作業區','樓板鋼筋綁紮',1,0]]],
['d','泥作','hjs',3,3,'ack',-4,[['後牆','外牆打底粉光',1,1]]],
['e','防水','gjm',3,null,'ack',1.5,[['廚房','地坪防水塗布',0,0]]],
['f','油漆','wzh',4,null,'sent',-1,[['會議室','牆面批土',0,0],['辦公區','天花板面漆',0,0]]],
['g','管線','ccy',4,null,'sent',2,[['中段','排水管埋設',0,0]]]];
const orders=(M,date,fresh)=>{for(const[s,t,l,need,got,st,h,it]of ORD){const o={date,time:fresh?'07:30':clock(h),siteId:s,trade:t,need,leadId:l,note:s==='b'?'請帶安全帶':'',status:fresh?'sent':st,createdAt:Date.now(),items:{}};
if(!fresh&&got!=null)Object.assign(o,{got,names:'',attAt:Date.now()});
it.forEach(([area,text,b,a],i)=>{const x=o.items['i'+i]={o:i,area,text,photo:''};if(!fresh&&b)Object.assign(x,{before:'demo-before',beforeAt:Date.now()-60*6e4});if(!fresh&&a)Object.assign(x,{after:'demo-after',afterAt:Date.now()-20*6e4,state:'done'})});M[`orders/demo-${date}-${s}`]??=o}};
const seed=()=>{const M={_day:plus(0)};for(const[i,name,kind,a,b]of SITE)M['sites/'+i]={name,kind,addr:'',builder:'',start:plus(a),end:plus(b),team:'',intro:'示範資料',off:false};for(const[i,name,trade]of LEAD)M['workers/'+i]={name,trade,phone:'',lead:true,off:false};orders(M,plus(0));orders(M,plus(1),true);return M};
let M=null;const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(M))}catch{}};
try{M=JSON.parse(localStorage.getItem(KEY))}catch{}
if(!M)M=seed();else if(M._day!==plus(0)){M._day=plus(0);orders(M,plus(0));orders(M,plus(1),true)}
store();
const snap=k=>({docs:Object.keys(M).filter(p=>p.startsWith(k+'/')).map(p=>({id:p.slice(k.length+1),data:()=>M[p]})),metadata:{fromCache:false}});
const fire=()=>L.forEach(([k,f])=>f(snap(k)));
const load=()=>{try{M=JSON.parse(localStorage.getItem(KEY))||M}catch{}};
addEventListener('storage',async e=>{if(e.key===KEY){load();await photos();fire()}});
const merge=(a,b)=>{const o={...a};for(const k in b)o[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])?merge(o[k]||{},b[k]):b[k];return o};
const put=f=>{load();f();store();fire()};
const col=k=>({orderBy(){return this},limit(){return this},onSnapshot(f){L.push([k,f]);ready.then(()=>f(snap(k)))}});
// 照片存 IndexedDB
const idb=new Promise((ok,no)=>{const r=indexedDB.open(KEY,1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}).catch(()=>null);
const tx=async(mode,fn)=>{const d=await idb;if(!d)return;return new Promise((ok,no)=>{const t=d.transaction('p',mode),r=fn(t.objectStore('p'));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error)})};
const photos=async()=>{try{for(const k of await tx('readonly',s=>s.getAllKeys())||[])if(!URLS[k]){const b=await tx('readonly',s=>s.get(k));if(b)URLS[k]=URL.createObjectURL(b)}}catch{}};
const ready=photos();
const upload=async b=>{const id='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);URLS[id]=URL.createObjectURL(b);await tx('readwrite',s=>s.put(b,id));return{id}};
const X=window.dispatchExtra,dictation=X.dictation,names=k=>Object.keys(M).filter(p=>p.startsWith(k)&&!M[p].off).map(p=>M[p].name);
const sample={json:async p=>X.parse(X.said(p),names('sites/'),names('workers/'))};
const N={db:{collection:col,doc:p=>({set:async d=>put(()=>M[p]=d),update:async d=>put(()=>M[p]=merge(M[p],d)),delete:async()=>put(()=>delete M[p])})},assets:{upload},sample,dictation};
window.DISPATCH={img:i=>URLS[i]||'',aiNote:'示範版用關鍵字規則整理，正式版才用 AI。'};
window.claude={use:async n=>N[n]||null};
addEventListener('DOMContentLoaded',()=>{const one=new URLSearchParams(location.search).has('lead'),d=document.createElement('div');d.id='demobar';
d.innerHTML=`<b>示範版</b><span>資料只存在這支手機，不會傳給別人。</span><a href="./" ${one?'':'aria-current="page"'}>老闆畫面</a><a href="?lead=cjj" ${one?'aria-current="page"':''}>領班畫面</a><button type="button">重置資料</button>`;
document.body.prepend(d);let armed=false;d.querySelector('button').onclick=async e=>{if(!armed){armed=true;e.target.textContent='確定重置？再按一次';return}try{localStorage.removeItem(KEY);await tx('readwrite',s=>s.clear())}catch{}location.href='./'}})}
