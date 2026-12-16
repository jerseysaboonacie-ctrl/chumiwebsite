"""python3 -I gen.py SEED N OUT : random carts + oracle expectation (Python only, no project code)."""
import sys,json,random,math
S='/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa'
sys.path.insert(0,S)
import pp,oracle
seed,N,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
R=random.Random(seed);MAX=999999999999
V={k:(json.load(open(f'{S}/{d}/tests/fixtures/content/menu.json')),json.load(open(f'{S}/{d}/tests/fixtures/content/shop.json')),port) for k,d,port in (('A','base',4601),('B','vB',4602),('C','vC',4603))}
def hav(lat,lng):
    r=6371008.8;a=math.radians;p1,p2=a(1.0),a(lat)
    h=math.sin((p2-p1)/2)**2+math.cos(p1)*math.cos(p2)*math.sin(a(lng-1.0)/2)**2
    return 2*r*math.asin(math.sqrt(h))
def pin():
    while 1:
        m=R.choice([R.uniform(1,2999),R.choice([999,1000,1001,1999,2000,2001,2998,3000])]);th=R.uniform(0,2*math.pi)
        k=111194.9266
        lat=round(1+m*math.cos(th)/k,5);lng=round(1+m*math.sin(th)/(k*math.cos(math.radians(1))),5)
        d=hav(lat,lng)
        if abs(d-math.floor(d)-.5)<.02: continue   # avoid half-metre rounding ties
        if round(d)<=3000: return lat,lng,round(d)
ELIG={'test-item-single':['test-var-only'],'test-item-sizes':['test-var-s','test-var-m','test-var-l'],'test-item-plain':['test-var-only'],'test-item-two':['test-var-only'],'test-item-free':['test-var-only'],'test-item-half':['test-var-live']}
def opts(item,var):
    o={}
    if item in('test-item-single','test-item-sizes','test-item-two'): o['test-group-level']=[R.choice(['test-level-low','test-level-mid','test-level-high'])]
    if item in('test-item-single','test-item-sizes'):
        k=R.choice([0,1,2]);e=['test-extra-a','test-extra-b','test-extra-zero']
        if k:
            pick=R.sample(e,k);o['test-group-extra']=[x for x in e if x in pick]
    if item=='test-item-sizes' and var!='test-var-s' and R.random()<.6:o['test-group-swap']=[R.choice(['test-swap-one','test-swap-two'])]
    if item=='test-item-two':
        e=['test-two-a','test-two-b','test-two-c'];s=R.sample(e,2);o['test-group-two']=[x for x in e if x in s]
    return o
def line(qmax,items=None):
    it=R.choice(items or list(ELIG));v=R.choice(ELIG[it]);return dict(item=it,variant=v,options=opts(it,v),qty=R.choice([1,1,2,3,R.randint(1,qmax)]))
cases=[]
for i in range(N):
    for attempt in range(10000):
        shape=['A','A','B','C','A','B','A','B','C','A'][i%10];menu,shop,port=V[shape]
        ls=[];seen=set()
        for _ in range(R.choice([1,1,2,3,4,5])):
            l=line(99 if shape!='C' else 99, ['test-item-sizes','test-item-plain','test-item-single'] if shape=='C' else None)
            if shape=='C' and R.random()<.5: l['qty']=R.choice([95,96,97,98,99])
            k=json.dumps([l['item'],l['variant'],l['options']],sort_keys=True)
            if k in seen: continue
            seen.add(k);ls.append(l)
        if shape=='C' and i%30==3: ls=[dict(item='test-item-plain',variant='test-var-only',options={},qty=99)]  # exactly MAX
        small=i%10==5
        if small: ls=[dict(line(1,['test-item-sizes','test-item-single']),qty=R.choice([1,2]))]   # reward above subtotal (B)
        meth='delivery' if i%2==(0 if shape!='C' else 1) or i%10 in(5,7) else 'pickup'
        if i%10==5 and i%20==5: meth='pickup'    # B pickup, reward>=subtotal => total 0
        if shape=='C' and i%30==3: meth='pickup'
        rew=i%10 in(0,2,5,7,8) and not(shape=='C' and i%30==3)
        lat,lng,m=pin()
        c=dict(lines=ls,method=meth,meters=m,reward=rew)
        if sum(p['lineTotal'] if 0 else 1 for p in ls)<1: continue
        e=oracle.price(menu,shop,c)
        if 'error' in e: continue
        e['overflow']=max([e['subtotal'],e['total']]+e['lineTotals'])>MAX
        if e['overflow'] and R.random()<.85: continue
        if e['subtotal']==0: continue
        if rew and e['discount']==0: continue
        break
    tgt=pp.target(shop['promptPay']['target'])
    e['payload']=pp.build(tgt,e['total']) if 0<e['total']<=MAX else None
    cases.append(dict(i=i,shape=shape,port=port,lat=lat,lng=lng,ui=i%6==1 or i%10 in (0,),lang=R.choice(['th','en']),send=R.choice(['line','copy']),cart=c,exp=e,target=tgt))
json.dump(dict(seed=seed,cases=cases),open(out,'w'),ensure_ascii=False)
