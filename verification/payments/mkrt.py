"""runtime variants. Final builds here deliberately SKIP the content gate (vite build only), so the running app's own defence is tested."""
import json,subprocess,os,shutil
S='/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa'
env=dict(os.environ,PATH=os.path.expanduser('~/.local/node/bin')+':'+os.environ['PATH'])
fx=S+'/base/tests/fixtures/content/';san=lambda t:t.replace('ZZFIX','Demo').replace('zzfix','demo').replace('test-','demo-').replace('demo.invalid','demo.example')
d=S+'/vG';subprocess.check_call(['rm','-rf',d,S+'/rt']);subprocess.check_call(['cp','-Rc',S+'/base',d]);os.mkdir(S+'/rt')
T='0000000001';N='Demo Payee'
ver=lambda t,n=N:dict(on='2026-01-02',target=t,accountName=n)
# (name, kind, promptPay, menu patch)
V=[('f-ok','final',dict(target=T,accountName=N,verified=ver(T)),None),
('f-null','final',dict(target=T,accountName=N,verified=None),None),
('f-stale','final',dict(target='0000000002',accountName=N,verified=ver(T)),None),
('f-stalename','final',dict(target=T,accountName='Other Payee',verified=ver(T)),None),
('f-nopp','final',None,None),
('t-dash','test',dict(target='000-000-0001',accountName='P',verified=ver('000-000-0001','P')),None),
('t-66','test',dict(target='66100000000',accountName='P',verified=ver('66100000000','P')),None),
('t-plus66','test',dict(target='+66 10-000-0000',accountName='P',verified=ver('+66 10-000-0000','P')),None),
('t-13','test',dict(target='0000000000001',accountName='P',verified=ver('0000000000001','P')),None),
('t-0066','test',dict(target='0066000000001',accountName='P',verified=ver('0066000000001','P')),None),
('t-bad','test',dict(target='1234567',accountName='P',verified=ver('1234567','P')),None),
('t-null','test',dict(target='0000000000',accountName='ZZFIX PAYEE',verified=None),None),
('t-stale','test',dict(target='0000000002',accountName='ZZFIX PAYEE',verified=ver('0000000000','ZZFIX PAYEE')),None),
('t-noname','test',dict(target='0000000000',accountName=None,verified=ver('0000000000','ZZFIX PAYEE')),None),
('t-nopp','test',None,None),
('t-price','test',dict(target='0000000000',accountName='ZZFIX PAYEE',verified=ver('0000000000','ZZFIX PAYEE')),2650),
('t-frac','test',dict(target='0000000000',accountName='ZZFIX PAYEE',verified=ver('0000000000','ZZFIX PAYEE')),2550.123456789),
('t-closed','test',dict(target='0000000000',accountName='ZZFIX PAYEE',verified=ver('0000000000','ZZFIX PAYEE')),None)]
for n,k,pp,price in V:
    fin=k=='final';src=fx;dst=d+('/src/content/' if fin else '/tests/fixtures/content/')
    shop=json.loads(san(open(fx+'shop.json').read()) if fin else open(fx+'shop.json').read());menu=open(fx+'menu.json').read();menu=san(menu) if fin else menu
    shop['promptPay']=pp
    if n=='t-closed': shop['hours']['weekly']={k:[] for k in shop['hours']['weekly']}
    m=json.loads(menu)
    if price: [x for x in m['items'] if x['id']=='test-item-plain'][0]['variants'][0]['priceSatang']=price
    json.dump(m,open(dst+'menu.json','w'),ensure_ascii=False);json.dump(shop,open(dst+'shop.json','w'),ensure_ascii=False)
    out='dist' if fin else 'dist-e2e';shutil.rmtree(d+'/'+out,ignore_errors=True)
    r=subprocess.run(['npx','vite','build','--outDir',out]+([] if fin else ['--mode','e2e']),cwd=d,env=env,capture_output=True,text=True)
    if r.returncode: print(n,'BUILD EXIT',r.returncode,(r.stderr or r.stdout)[-300:]);continue
    shutil.copytree(d+'/'+out,f'{S}/rt/{n}');print(n,'built')
