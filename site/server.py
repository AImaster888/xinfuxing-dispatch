"""派工系統測試網站：python3 server.py [port] [資料夾]。只供本機測試，沒有登入功能。"""
import json,os,re,sqlite3,sys,threading,uuid
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
PORT=int(sys.argv[1]) if len(sys.argv)>1 else 8080
HERE=os.path.dirname(os.path.abspath(__file__))
DATA=sys.argv[2] if len(sys.argv)>2 else os.path.join(HERE,'data')
os.makedirs(DATA+'/photos',exist_ok=True)
db=sqlite3.connect(DATA+'/app.db',check_same_thread=False);L=threading.Lock()
db.execute('create table if not exists docs(path text primary key,data text not null)')
db.execute('create table if not exists photos(id text primary key,bytes integer,at text default current_timestamp)')
PATH=re.compile(r'(sites|workers|orders)/[\w-]{1,80}')
SHIM='''<script>{let subs=[],last='';const pull=async()=>{const t=await(await fetch('/api/all')).text();if(t!==last){last=t;const a=JSON.parse(t);subs.forEach(([k,f])=>f(snap(a,k)))}};
const snap=(a,k)=>({docs:Object.keys(a).filter(p=>p.startsWith(k+'/')).map(p=>({id:p.split('/')[1],data:()=>a[p]})),metadata:{fromCache:false}});
const w=async(op,path,data)=>{const r=await fetch('/api/doc',{method:'POST',body:JSON.stringify({op,path,data})});if(!r.ok)throw{code:'invalid_argument'};await pull()};
const col=k=>({orderBy(){return this},limit(){return this},onSnapshot(f){subs.push([k,f]);last='';pull()}});
const N={db:{collection:col,doc:p=>({set:d=>w('set',p,d),update:d=>w('update',p,d),delete:()=>w('delete',p)})},assets:{upload:async b=>{const r=await fetch('/_blob',{method:'POST',body:b});if(!r.ok)throw Error('upload');return r.json()}}};
window.claude={use:async n=>N[n]||null};setInterval(()=>pull().catch(()=>{}),1000)}</script>'''
def merge(a,b):
    a=dict(a)
    for k,v in b.items(): a[k]=merge(a[k] if isinstance(a.get(k),dict) else {},v) if isinstance(v,dict) else v
    return a
class H(BaseHTTPRequestHandler):
    def log_message(s,*a):pass
    def out(s,c,b,t='application/json'):
        b=b if isinstance(b,bytes) else b.encode()
        s.send_response(c);s.send_header('Content-Type',t);s.send_header('Content-Length',str(len(b)));s.send_header('X-Content-Type-Options','nosniff');s.end_headers();s.wfile.write(b)
    def do_GET(s):
        if s.path in('/','/index.html'):
            h=open(os.path.join(HERE,'..','app','index.html'),encoding='utf8').read();return s.out(200,h.replace('<style>',SHIM+'<style>',1),'text/html; charset=utf-8')
        if s.path=='/api/all':
            with L:r=db.execute('select path,data from docs order by path').fetchall()
            return s.out(200,json.dumps({p:json.loads(d) for p,d in r},ensure_ascii=False))
        m=re.fullmatch(r'/_blob/([0-9a-f]{32})',s.path)
        if m and os.path.exists(f'{DATA}/photos/{m[1]}.jpg'):return s.out(200,open(f'{DATA}/photos/{m[1]}.jpg','rb').read(),'image/jpeg')
        s.out(404,'{}')
    def do_POST(s):
        n=int(s.headers.get('Content-Length',0))
        if n>32<<20:return s.out(413,'{}')
        b=s.rfile.read(n)
        if s.path=='/_blob':
            if b[:3]!=b'\xff\xd8\xff':return s.out(415,'{}')
            i=uuid.uuid4().hex;open(f'{DATA}/photos/{i}.jpg','wb').write(b)
            with L,db:db.execute('insert into photos(id,bytes) values(?,?)',(i,n))
            return s.out(200,json.dumps({'id':i}))
        if s.path!='/api/doc':return s.out(404,'{}')
        try:
            q=json.loads(b);p,op=q['path'],q['op'];assert PATH.fullmatch(p) and op in('set','update','delete')
            with L,db:
                if op=='delete':db.execute('delete from docs where path=?',(p,))
                else:
                    d=q['data'];assert isinstance(d,dict)
                    if op=='update':d=merge(json.loads(db.execute('select data from docs where path=?',(p,)).fetchone()[0]),d)
                    db.execute('insert or replace into docs values(?,?)',(p,json.dumps(d,ensure_ascii=False)))
            s.out(200,'{}')
        except(AssertionError,KeyError,TypeError,ValueError):s.out(400,'{}')
ThreadingHTTPServer(('127.0.0.1',PORT),H).serve_forever()
