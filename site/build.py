"""由 app/index.html 產生 demo 網站 docs/index.html：python3 site/build.py [--check]"""
import os,sys
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
s=open(R+'/app/index.html',encoding='utf8').read()
CSS='''<style>#demobar{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;padding:6px 16px;background:#f2b600;color:#1b2422;font-size:14px}#demobar a,#demobar button{color:#1b2422;min-height:36px;padding:4px 10px;font-size:14px;font-weight:700;border:1px solid #1b2422;border-radius:6px;background:transparent;display:inline-flex;align-items:center;text-decoration:none}#demobar a[aria-current]{background:#1b2422;color:#fff}</style>'''
a='</style></head><body>';assert s.count(a)==1
s=s.replace(a,'</style>'+CSS+'<meta name="robots" content="noindex"><script src="demo/demo.js"></script></head><body>').replace('<title>工地派工系統</title>','<title>工地派工系統（示範版）</title>')
f=R+'/docs/index.html'
if '--check' in sys.argv:sys.exit(0 if open(f,encoding='utf8').read()==s else 'docs/index.html 不是最新，請執行 python3 site/build.py')
open(f,'w',encoding='utf8').write(s)
