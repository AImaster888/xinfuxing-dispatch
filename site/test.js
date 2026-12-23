// 端對端測試：老闆（電腦）＋領班（手機）同時操作。node test.js <照片資料夾> <截圖資料夾>
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const [,,PH,OUT]=process.argv,DATA=fs.mkdtempSync(path.join(os.tmpdir(),'dispatch-')),U='http://127.0.0.1:8123/';
let srv;const up=async()=>{srv=spawn('python3',[path.join(__dirname,'server.py'),'8123',DATA],{stdio:'inherit'});for(let i=0;i<50;i++){try{await fetch(U);return}catch{await new Promise(r=>setTimeout(r,100))}}throw Error('server')};
const down=()=>new Promise(r=>{srv.on('exit',r);srv.kill()});
let ok=0,bad=0;const T=(n,c,x='')=>{c?ok++:bad++;console.log((c?'通過 ':'失敗 ')+n+(c?'':'  '+x))};
const day=n=>{const d=new Date(Date.now()+n*864e5);return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei'}).format(d)};
(async()=>{await up();const b=await chromium.launch();const errs=[];
const mk=async o=>{const c=await b.newContext({timezoneId:'Asia/Taipei',...o});const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errs.push(e.message));await p.goto(U);await p.waitForSelector('#nav a');return p};
const boss=await mk({viewport:{width:1100,height:900}}),lead=await mk({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const go=(p,h)=>p.click(`nav a[href="#${h}"]`),all=async()=>(await fetch(U+'api/all')).json(),w=ms=>new Promise(r=>setTimeout(r,ms));
const txt=p=>p.innerText('#v');
try{
T('空資料庫可正常開啟',(await txt(boss)).includes('還沒有派工'));
await go(boss,'setup');
for(const [n,a] of [['信義辦公室','台北市信義路五段7號'],['板橋老屋',''],['<img src=x onerror=alert(1)>','']]){await boss.fill('#s-name',n);await boss.fill('#s-addr',a);await boss.click('[data-a=saves]');await w(300)}
for(const [n,t,h] of [['測試領班甲','水電','0900-000-001'],['測試領班乙','泥作','']]){await boss.fill('#w-name',n);await boss.selectOption('#w-trade',t);await boss.fill('#w-phone',h);await boss.click('[data-a=savew]');await w(300)}
let d=await all();T('新增 3 個工地、2 位領班',Object.keys(d).length===5,JSON.stringify(d));T('特殊字元只當文字顯示',await boss.locator('#v img').count()===0);
const D8=n=>day(n);await boss.locator('[data-a=ed][data-k=sites]').filter({hasText:'修改'}).first().waitFor();
const one=async(n,f)=>{await boss.locator('.item',{hasText:n}).locator('[data-a=ed]').click();for(const k in f)await boss.fill('#s-'+k,f[k]);await boss.click('[data-a=saves]');await w(300)};
await one('板橋老屋',{start:D8(5),end:D8(1)});T('完工日早於開工日會擋下',!Object.values(await all()).some(v=>v.start===D8(5)));
await boss.fill('#s-start',D8(-30));await boss.fill('#s-end',D8(-2));await boss.click('[data-a=saves]');await w(300);
await one('信義辦公室',{start:D8(-9),end:D8(10),builder:'測試營造',team:'工地主任 測試員',intro:'測試簡介'});
{const v=Object.values(await all()).find(v=>v.name==='信義辦公室');T('營造廠可填寫並存檔',v.builder==='測試營造'&&v.addr.includes('信義路'),JSON.stringify(v))}
await boss.locator('.item',{hasText:'信義辦公室'}).locator('a').click();await boss.waitForSelector('.bar');const S1=await txt(boss);T('工地介紹頁顯示工期和簡介',['剩 10 天','共 20 天','50%','工地主任 測試員','測試簡介','測試營造'].every(t=>S1.includes(t)),S1);await boss.screenshot({path:OUT+'/site.png',fullPage:true});
await boss.click('[data-a=ed]');await w(200);T('介紹頁可直接修改',await boss.inputValue('#s-name')==='信義辦公室');await boss.screenshot({path:OUT+'/form.png'});await boss.click('[data-a=saves]');await w(300);
await boss.locator('.item',{hasText:'板橋老屋'}).locator('a').click();await w(200);T('超過工期會標示',(await txt(boss)).includes('超過工期 2 天'));
await go(boss,'new');await boss.click('[data-a=post]');T('沒填完不能發送',(await txt(boss)).includes('請補上')&&Object.keys(await all()).length===5);
const mkOrder=async(site,ld,date,items,need)=>{await go(boss,'new');await boss.fill('#f-date',date);await boss.fill('#f-time','07:30');await boss.selectOption('#f-site',{label:site});await boss.selectOption('#f-trade','水電');await boss.fill('#f-need',String(need));await boss.selectOption('#f-lead',{label:ld});for(let i=0;i<items.length;i++){if(i)await boss.click('[data-a=additem]');await boss.locator('[data-k=area]').nth(i).fill(items[i][0]);await boss.locator('[data-k=text]').nth(i).fill(items[i][1])}};
const tm=day(1),ye=day(-1);
await mkOrder('信義辦公室','測試領班甲',tm,[['浴室','給排水配管'],['廚房','插座配線']],3);
await boss.setInputFiles('[data-photo="0"]',PH+'/mark.jpg');await boss.waitForSelector('#dlg[open]');const bx=await boss.locator('#cv').boundingBox();await boss.mouse.move(bx.x+80,bx.y+80);await boss.mouse.down();for(let i=1;i<=24;i++)await boss.mouse.move(bx.x+140+60*Math.cos(Math.PI+i/3.8),bx.y+80+60*Math.sin(Math.PI+i/3.8));await boss.mouse.up();await boss.click('#mText');await boss.fill('#tx','管線走這裡');await boss.mouse.click(bx.x+90,bx.y+190);await boss.click('#phOk');await boss.waitForSelector('#dlg:not([open])',{state:'attached'});
T('派工照片可標註並上傳',await boss.locator('.ph img').count()===1);await boss.click('[data-a=post]');await boss.waitForSelector('pre');
const PRE=await boss.innerText('pre');T('LINE 訊息含工地、導航、人數、項目',['信義辦公室','google.com/maps','3 個工人','浴室：給排水配管','施工前照片'].every(x=>PRE.includes(x)));
await go(lead,'lead');await w(1200);await lead.click('text=測試領班甲');await lead.fill('#day',tm);await lead.locator('h1').click();await w(200);
T('領班手機看得到派工單',(await txt(lead)).includes('信義辦公室'));T('領班看得到標註照片',await lead.locator('.ph img').count()===1);
await go(boss,'map');await boss.fill('#day',tm);await boss.locator('h1').click();await w(200);T('未到時限顯示黃燈',await boss.locator('.card .lamp.y').count()===1);
await lead.screenshot({path:OUT+'/w1.png',fullPage:true});await lead.click('[data-a=no]');await lead.click('[data-a=can][data-n="2"]');await w(1500);T('按「人不夠」老闆看得到',(await txt(boss)).includes('只能到 2 人'));
await lead.click('text=修改已回報的資料');await lead.click('text=收到，人數夠');await w(1500);T('老闆畫面自動顯示已收到',(await txt(boss)).includes('領班已收到'));
await lead.fill('[id^="g-"]','2');await lead.fill('[id^="m-"]','工人一、工人二');await lead.click('[data-a=roll]');await w(1500);T('缺工亮紅燈',await boss.locator('.card .lamp.r').count()===1&&(await txt(boss)).includes('缺 1 人'));
await lead.fill('[id^="g-"]','3');await lead.click('[data-a=roll]');await w(500);await lead.click('text=收起');
T('到場後改問施工前照片',(await txt(lead)).includes('拍施工前照片'));await lead.screenshot({path:OUT+'/w3.png',fullPage:true});
for(const [k,n] of [['before',0],['before',0],['after',0]]){const c=(await fs.promises.readdir(DATA+'/photos')).length;await lead.locator(`[data-shot=${k}]`).nth(n).setInputFiles(`${PH}/${k}.jpg`);for(let i=0;i<60&&(await fs.promises.readdir(DATA+'/photos')).length===c;i++)await w(100);await w(700)}
const o=()=>all().then(d=>Object.entries(d).find(([k,v])=>k.startsWith('orders/')&&v.date===tm)[1]);let x=await o();
T('三張回報照片都存到正確項目',Object.values(x.items).filter(i=>i.before).length===2&&Object.values(x.items).filter(i=>i.after).length===1,JSON.stringify(x));
await w(1300);T('人數和施工前照片到齊變綠燈',await boss.locator('.card .lamp.g').count()===1);
const sz=fs.readdirSync(DATA+'/photos').map(f=>fs.statSync(DATA+'/photos/'+f).size);T(`大照片已縮小（原 ${(fs.statSync(PH+'/before.jpg').size/1e6).toFixed(1)} MB → ${(Math.max(...sz)/1e6).toFixed(2)} MB 以下）`,Math.max(...sz)<1.2e6);
await boss.click('a.card');await boss.waitForSelector('.ph img');await w(500);T('老闆看得到施工前後照片',await boss.locator('.ph img').evaluateAll(a=>a.filter(i=>i.naturalWidth>0).length)===4);T('有打電話按鈕',await boss.locator('a[href="tel:0900000001"]').count()===1);
await boss.screenshot({path:OUT+'/boss.png',fullPage:true});
await boss.locator('[id^="k-"]').first().fill('接頭再鎖緊');await boss.locator('[data-a=ask]').first().click();await w(1500);T('領班收到老闆的問題',(await txt(lead)).includes('接頭再鎖緊'));await lead.screenshot({path:OUT+'/lead.png',fullPage:true});
await lead.click('[data-a=ok]');await w(1500);T('老闆看到領班回覆',(await txt(boss)).includes('領班回覆：已處理'));
await lead.click('[data-a=askwhy]');await lead.screenshot({path:OUT+'/w4.png',fullPage:true});await lead.click('[data-t=缺料]');await w(1500);T('回報未完成，老闆看到原因',(await txt(boss)).includes('缺料'));T('全部回報後顯示完成',(await txt(lead)).includes('今天都回報完了'));
await boss.click('[data-a=edit]');await boss.fill('#f-note','記得戴安全帽');await boss.click('[data-a=post]');await boss.waitForSelector('pre');x=await o();T('修改派工單不會弄丟照片和人數',x.got===3&&Object.values(x.items).filter(i=>i.before).length===2&&x.note==='記得戴安全帽',JSON.stringify(x));T('修改後項目狀態仍保留',Object.values(x.items).some(i=>i.state==='stuck'));
await mkOrder('板橋老屋','測試領班乙',ye,[['客廳','拉電線']],2);await boss.click('[data-a=post]');await boss.waitForSelector('pre');const y=await txt(boss);T('逾時沒回報會列出異常',['領班沒回報人數','缺 1 張施工前照片','缺 1 張完工後照片'].every(t=>y.includes(t)),y);
await go(boss,'map');await boss.fill('#day',day(2));await boss.locator('h1').click();await boss.click('[data-a=copyday]');await w(500);T('複製上一次派工日成草稿',(await txt(boss)).includes('草稿'));let c=Object.values(await all()).find(v=>v.date===day(2));T('複製的單不帶舊照片回報和人數',c&&c.got==null&&!Object.values(c.items).some(i=>i.before||i.after||i.state));
await lead.fill('#day',day(2));await lead.locator('h1').click();await w(1200);T('領班看不到草稿',(await txt(lead)).includes('沒有派給你'));await boss.click('[data-a=sendall]');await w(1500);T('發送後領班看得到',(await txt(lead)).includes('信義辦公室'));await lead.click('[data-a=ack]');await w(300);T('還沒到場時先等',(await txt(lead)).includes('到場後，再回來'));await lead.click('[data-a=early]');await lead.screenshot({path:OUT+'/w2.png',fullPage:true});await lead.click('[data-a=num][data-n="3"]');await w(300);T('按數字就回報人數',Object.values(await all()).find(v=>v.date===day(2)).got===3);T('領班手機版沒有左右超出',await lead.evaluate(()=>document.documentElement.scrollWidth)===390);
await go(boss,'search');await boss.fill('#q','工人二');T('用工人名字搜尋',(await boss.innerText('#res')).includes('找到 1 張'),await boss.innerText('#res'));await boss.fill('#q','不存在');T('查無資料顯示 0 張',(await boss.innerText('#res')).includes('找到 0 張'));
await down();await up();const re=await mk({viewport:{width:390,height:844}});await re.fill('#day',tm);await re.locator('h1').click();await w(1300);T('網站重開後資料還在',(await txt(re)).includes('信義辦公室'));T('手機版沒有左右超出',await re.evaluate(()=>document.documentElement.scrollWidth)===390);
await re.screenshot({path:OUT+'/dash.png',fullPage:true});
await re.click('a.card');await re.click('[data-a=del]');T('刪除要按兩次',Object.values(await all()).some(v=>v.date===tm));await re.click('[data-a=del]');await w(400);T('刪除成功',!Object.values(await all()).some(v=>v.date===tm));
T('非照片檔會被擋下',(await fetch(U+'_blob',{method:'POST',body:'<script>'})).status===415);
T('過程沒有程式錯誤',!errs.length,errs.join('|'));
}catch(e){bad++;console.log('中斷',e.message.slice(0,600))}
console.log(`通過 ${ok}，失敗 ${bad}`);await b.close();await down();fs.rmSync(DATA,{recursive:true})})();
