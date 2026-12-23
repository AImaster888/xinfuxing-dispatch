// demo 網站測試：node site/test-demo.js <照片資料夾> <截圖資料夾>
const {chromium}=require('playwright'),{spawn}=require('child_process'),path=require('path');const [,,PH,OUT]=process.argv;
const srv=spawn('python3',['-m','http.server','8124','--bind','127.0.0.1','-d',path.join(__dirname,'../docs')],{stdio:'ignore'});const U='http://127.0.0.1:8124/';
let ok=0,bad=0;const T=(n,c,x='')=>{c?ok++:bad++;console.log((c?'通過 ':'失敗 ')+n+(c?'':'  '+x))},w=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{for(let i=0;i<50;i++)try{await fetch(U);break}catch{await w(100)}
const b=await chromium.launch();try{const c=await b.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Taipei'});c.setDefaultTimeout(8000);const errs=[];const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>r.status()>=400&&!r.url().includes('favicon')&&errs.push(r.url()));
await p.clock.install({time:new Date('2026-12-24T14:00:00+08:00')});await p.goto(U);await p.waitForSelector('.lights');
const L=async q=>(await q.innerText('.lights')).replace(/\s+/g,' ');T('不用登入就看得到 7 個工地和三種燈',/^2 有問題 2 等回報 3 正常$/.test((await L(p)).trim()),await L(p));T('示範照片正常顯示',await p.locator('.card>img').evaluateAll(a=>a.length>0&&a.every(i=>i.src.includes('demo/'))));
T('手機沒有左右超出',await p.evaluate(()=>document.documentElement.scrollWidth)===390);await p.screenshot({path:OUT+'/d1.png'});
await p.click('nav a[href="#new"]');await p.fill('#said','明天早上七點半，B 工地，派給陳俊傑，水電要兩個工人，浴室做給排水配管，廚房配插座');await p.click('[data-a=ai]');await p.waitForFunction(()=>document.getElementById('f-need')?.value==='2');
const f=await p.evaluate(()=>['f-date','f-time','f-site','f-trade','f-lead'].map(i=>document.getElementById(i).value).concat([...document.querySelectorAll('[data-k]')].map(e=>e.value)));T('口述可整理成表單',JSON.stringify(f)===JSON.stringify(['2026-12-25','07:30','b','水電','cjj','浴室','給排水配管','廚房','配插座']),JSON.stringify(f));
await p.fill('#f-date','2026-12-24');await p.fill('#f-time','15:00');await p.locator('h1').click();await p.setInputFiles('[data-photo="0"]',PH+'/mark.jpg');await p.waitForSelector('#dlg[open]');await p.click('#phOk');await p.waitForSelector('.ph img');await p.click('[data-a=post]');await p.waitForSelector('pre');const id=p.url().split('#o-')[1];
const q=await c.newPage();q.on('pageerror',e=>errs.push(e.message));await q.clock.install({time:new Date('2026-12-24T14:10:00+08:00')});await q.goto(U+'?lead=cjj');await q.waitForSelector('.wz');T('領班連結只看得到領班畫面',await q.locator('nav').isHidden()&&await q.locator('text=換人').count()===0);
await q.locator('[data-a=pick]').nth(1).click();T('領班看得到新派工和標註照片',(await q.innerText('#v')).includes('這個工作可以嗎')&&await q.locator('.wz .ph img').evaluateAll(a=>a.length===1&&a[0].src.startsWith('blob:')));
await q.click('[data-a=ack]');await q.click('[data-n="2"][data-a=num]');await q.waitForSelector('[data-shot=before]',{state:'attached'});await q.screenshot({path:OUT+'/d2.png'});await q.locator('[id^=big-before]').setInputFiles(PH+'/before.jpg');
await p.waitForFunction(()=>[...document.querySelectorAll('.ph img')].filter(i=>i.naturalWidth>0).length===2,null,{timeout:8000});T('領班拍照後，老闆畫面自動出現',true);
await p.reload();await p.waitForSelector('.ph img');T('重新整理後資料和照片都還在',p.url().includes(id)&&await p.locator('.ph img').count()===2);
await q.goto(U+'?lead=nobody');await q.waitForSelector('.ask');T('失效的領班連結會說明',(await q.innerText('#v')).includes('連結不能用了'));
await p.click('#demobar button');await p.click('#demobar button');await p.waitForSelector('.lights');T('可以重置示範資料',await p.locator(`a[href="#o-${id}"]`).count()===0);
const n=await(await b.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Taipei'})).newPage();await n.clock.install({time:new Date('2026-12-24T14:00:00+08:00')});await n.goto(U);await n.waitForSelector('.lights');await n.clock.setFixedTime(new Date('2026-12-26T10:00:00+08:00'));await n.reload();await n.waitForSelector('.lights');T('隔天打開仍有當天示範資料',(await L(n)).includes('有問題'));
T('過程沒有程式錯誤',!errs.length,errs.join('|'))}catch(e){bad++;console.log('中斷',e.message.slice(0,500))}
console.log(`通過 ${ok}，失敗 ${bad}`);await b.close();srv.kill()})();
