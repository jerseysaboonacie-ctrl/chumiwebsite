"""final-build gate attacks in a copy (vF). python3 fin.py"""
import json,subprocess,os,re,shutil
S='/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa'
d=S+'/vF';subprocess.check_call(['rm','-rf',d]);subprocess.check_call(['cp','-Rc',S+'/base',d])
fx=S+'/base/tests/fixtures/content/';san=lambda t:t.replace('ZZFIX','Demo').replace('zzfix','demo').replace('test-','demo-').replace('demo.invalid','demo.example')
menu=san(open(fx+'menu.json').read());shop0=json.loads(san(open(fx+'shop.json').read()))
env=dict(os.environ,PATH=os.path.expanduser('~/.local/node/bin')+':'+os.environ['PATH'])
def go(name,pp,expect,mut=None):
    s=json.loads(json.dumps(shop0));s['promptPay']=pp
    if mut: mut(s)
    open(d+'/src/content/menu.json','w').write(menu);json.dump(s,open(d+'/src/content/shop.json','w'),ensure_ascii=False)
    shutil.rmtree(d+'/dist',ignore_errors=True)
    r=subprocess.run(['npm','run','build'],cwd=d,env=env,capture_output=True,text=True)
    e=[l for l in (r.stdout+r.stderr).splitlines() if l.startswith('chumi-build') and ' gap ' not in l]
    ok=(r.returncode==0)==expect;print('ok ' if ok else 'BAD','exit',r.returncode,'expect','0' if expect else '!=0','|',name,'|',e[:2]);return ok
T='0000000001';N='Demo Payee'
def P(t=T,n=N,on='2026-01-02',vt=None,vn=None): return dict(target=t,accountName=n,verified=dict(on=on,target=t if vt is None else vt,accountName=n if vn is None else vn))
R=[]
R.append(go('control: verified matches',P(),True))
R.append(go('promptPay null (no PromptPay)',None,True))
R.append(go('verified null',dict(target=T,accountName=N,verified=None),False))
R.append(go('verified missing',dict(target=T,accountName=N),False))
R.append(go('ID edited, not rescanned',dict(P(),target='0000000002'),False))
R.append(go('payee edited, not rescanned',dict(P(),accountName='Someone Else'),False))
R.append(go('payee null',dict(P(),accountName=None),False))
R.append(go('ID respelled only (dashes) vs verified',dict(P(),target='000-000-0001'),False))
R.append(go('verified.on null',P(on=None),False))
R.append(go('verified.on not a date',P(on='2026-02-30'),False))
R.append(go('verified {} ',dict(target=T,accountName=N,verified={}),False))
R.append(go('verified true',dict(target=T,accountName=N,verified=True),False))
for t in ['1234567','00000000','00000000011','0066000000001','000000000001','00000000000000','0000000000000000','+0000000001','1000000001','0000000001x','๐๐๐๐๐๐๐๐๐๑','',' 0000000001','660000000001','66000000001','000‐000‐0001']:
    R.append(go('bad target '+repr(t),P(t=t),False))
R.append(go('13-digit',P(t='0000000000001'),True))
R.append(go('15-digit',P(t='000000000000001'),True))
R.append(go('dashed, verified same',P(t='000-000-0001'),True))
R.append(go('66 form',P(t='66100000000'),True))
R.append(go('+66 form',P(t='+66 10-000-0000'),True))
R.append(go('published test ID 0801234567',P(t='0801234567'),False))
R.append(go('published test ID as 66',P(t='66801234567'),False))
R.append(go('published test ID dashed',P(t='080-123-4567'),False))
R.append(go('target is a number',dict(target=1,accountName=N,verified=dict(on='2026-01-02',target=1,accountName=N)),False))
for nm,f in (('price 25.5 satang','demo-item-plain'),('price string','x'),('price negative','y'),('price > MAX','z')): pass
for v in [2550.5,'2550',-1,1e12+1,1e400]:
    def mm(s,v=v): pass
    m=json.loads(menu);[x for x in m['items'] if x['id']=='demo-item-plain'][0]['variants'][0]['priceSatang']=v
    keep=menu;menu=json.dumps(m,ensure_ascii=False).replace('Infinity','1e400');R.append(go('menu price '+repr(v),P(),False));menu=keep
for f in [{'kind':'flat','feeSatang':10.5},{'kind':'flat','feeSatang':-1},{'kind':'flat','feeSatang':'1000'},{'kind':'tiered','tiers':[]},{'kind':'tiered','tiers':[{'upToMeters':1000,'feeSatang':15.5}]}]:
    R.append(go('fee '+json.dumps(f),P(),False,lambda s:s['delivery'].__setitem__('fee',f)))
R.append(go('reward 20.5 satang',P(),False,lambda s:s['loyalty'].__setitem__('rewardSatang',20.5)))
print('final gate',len(R),'bad',R.count(False))
