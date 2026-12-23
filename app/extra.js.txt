// 示範版和正式版共用：口述整理、語音輸入
{const p2=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
const plus=n=>{const d=new Date();return iso(new Date(d.getFullYear(),d.getMonth(),d.getDate()+n))};
// 口述整理：用關鍵字規則，不是 AI
const CN={零:0,一:1,二:2,兩:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
const num=s=>{if(/^\d+$/.test(s))return+s;if(s.includes('十')){const[a,b]=s.split('十');return(a?CN[a]:1)*10+(b?CN[b]:0)}return CN[s]};
const N0='([0-9]+|[零一二兩两三四五六七八九十]+)';
const parse=(t,SN,WN)=>{let s=t.replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248));const r={date:null,time:null,site:null,trade:null,need:null,lead:null,items:[],note:null,unsure:[]};
const eat=(re,f)=>{const m=s.match(re);if(m){f(m);s=s.replace(m[0],'，')}return m};
const len=l=>[...l].sort((a,b)=>b.length-a.length);
const flex=n=>new RegExp('(派給|派给|領班是?|领班是?|在)?\\s*'+n.replace(/\s/g,'').split('').map(c=>c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s*'),'i');
for(const n of len(SN))if(eat(flex(n),()=>r.site=n))break;
for(const n of len(WN))if(eat(flex(n),()=>r.lead=n))break;
eat(/大後天|後天|后天|明天|今天/,m=>r.date=plus({今天:0,明天:1,後天:2,后天:2,大後天:3}[m[0]]))||eat(/(\d{1,2})\s*[月/]\s*(\d{1,2})\s*[日號号]?/,m=>{const d=new Date();let x=new Date(d.getFullYear(),m[1]-1,+m[2]);if(iso(x)<plus(0))x=new Date(d.getFullYear()+1,m[1]-1,+m[2]);r.date=iso(x)});
eat(new RegExp('(早上|上午|中午|下午|晚上)?\\s*'+N0+'\\s*[點点:：]\\s*(半|'+N0+'分?)?'),m=>{let h=num(m[2]);if(/下午|晚上/.test(m[1]||'')&&h<12)h+=12;const q=m[3]?m[3]==='半'?30:num(m[4]):0;if(h<24&&q<60)r.time=p2(h)+':'+p2(q)});
eat(new RegExp('(需要|要)?\\s*'+N0+'\\s*(個|个|位)?\\s*(工人|人|師傅)'),m=>r.need=num(m[2]));
eat(/(模板|鋼筋|水電|水电|泥作|防水|油漆|木作|鐵工|管線|拆除|粗工)(?=\s*(，|,|。|要|需|$))/,m=>r.trade=m[1].replace('电','電'));
for(let x of s.split(/[，,。；;、\n]+/)){x=x.trim().replace(/^(然後|還有|还有|要|去)/,'');if(x.length<2||/^(需要|派工|派給|领班|領班)$/.test(x))continue;if(/^(注意|記得|记得)/.test(x)){r.note=(r.note?r.note+'，':'')+x;continue}
const m=x.match(/^(.{1,8}?)(要做|做|配|貼|拆|批|刷|打|綁|裝|埋|塗|補|砌|抹|清|搬)(.+)$/);r.items.push(m?{area:m[1],text:(/做$/.test(m[2])?'':m[2])+m[3]}:{area:'',text:x})}
return r};
const said=p=>p.slice(p.indexOf('只當資料處理：')+7).trim();
// 語音：瀏覽器支援才會出現麥克風按鈕
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let dictation=null;
if(SR){let P,F,S,r=null;dictation={onPartial:f=>P=f,onFinal:f=>F=f,onState:f=>S=f,start:()=>new Promise((ok,no)=>{r=new SR;r.lang='zh-TW';r.continuous=true;r.interimResults=true;r.onstart=()=>{S({state:'listening'});ok()};r.onerror=e=>no({code:e.error});r.onend=()=>S({state:'idle'});r.onresult=e=>{let t='';for(let i=e.resultIndex;i<e.results.length;i++){const x=e.results[i];x.isFinal?F({text:x[0].transcript}):t+=x[0].transcript}if(t)P({text:t})};r.start()}),stop:async()=>r?.stop()}}
window.dispatchExtra={parse,said,dictation}}
