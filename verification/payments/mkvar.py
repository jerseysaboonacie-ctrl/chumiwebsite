import json,subprocess,os,shutil,sys
S=sys.path[0] or os.path.dirname(__file__)
def ch(f,fn):
    d=json.load(open(f));fn(d);json.dump(d,open(f,'w'),ensure_ascii=False,indent=1)
def pp(sh,t,n='ZZFIX PAYEE'): sh['promptPay']={'target':t,'accountName':n,'verified':{'on':'2026-01-02','target':t,'accountName':n}}
def B(sh):
    pp(sh,'1111111111111'); sh['delivery']['fee']={'kind':'flat','feeSatang':1999}; sh['loyalty']['rewardSatang']=15000
def C(sh): pp(sh,'000000000000000')
def Cm(m):
    i=[x for x in m['items'] if x['id']=='test-item-sizes'][0]
    for v,p in zip(i['variants'],[10101010101-1000,9999999999-2551,101010101,None,1000]): v['priceSatang']=p
    [x for x in m['items'] if x['id']=='test-item-plain'][0]['variants'][0]['priceSatang']=999999999999//99
for n,sf,mf in (('B',B,None),('C',C,Cm)):
    d=f'{S}/v{n}'; subprocess.check_call(['rm','-rf',d]); subprocess.check_call(['cp','-Rc',f'{S}/base',d])
    fx=f'{d}/tests/fixtures/content/'
    ch(fx+'shop.json',sf)
    if mf: ch(fx+'menu.json',mf)
