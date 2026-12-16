import sys,json,random,re;sys.path.insert(0,'/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa');import pp
R=random.Random(20261130);A=[chr(c) for c in range(32,127)];res={'targets':[],'builds':[],'parse':[],'crc':[]}
def t(s):
    try:x=pp.target(s);return list(x)
    except ValueError as e:return str(e)
def prs(p):
    try:x=pp.parse(p);return [list(x[0]),x[1]]
    except ValueError:return None
fixed=['0000000000','0801234567','080-123-4567','+66-89-123-4567','66891234567','+66891234567','0066891234567','0066000000000','1234567890123','123-4567-89012-3','012345678901234','+0801234567','+1234567890123','66-00000-0000','66000000000','08012345678','080123456','','+','++66891234567','66891234567 ',' 0801234567','080--1234567','080  1234567','080 1234567','0801234567\n','٠٨٠١٢٣٤٥٦٧','๐๘๐๑๒๓๔๕๖๗','０８０１２３４５６７','000000000000000','0000000000000','66-891-234-567','+ 66891234567','6689-1234567890']
for s in fixed:res['targets'].append([s,t(s)])
for _ in range(20000):
    s=''.join(R.choice('0123456789066 -+') for _ in range(R.randint(8,18)));res['targets'].append([s,t(s)])
for _ in range(4000):
    s=R.choice(['0%09d'%R.randrange(10**9),'66%09d'%R.randrange(10**9),'+66%09d'%R.randrange(10**9),'%013d'%R.randrange(10**13),'0066%09d'%R.randrange(10**9),'%015d'%R.randrange(10**15)])
    if R.random()<.3:s=re.sub(r'(\d)(\d{3})$',r'\1-\2',s)
    res['targets'].append([s,t(s)])
MAX=10**12-1
good=[x for x in res['targets'] if isinstance(x[1],list)][:500]
for s,tg in good[:500]:
    for am in [None,1,2,99,100,101,2550,MAX,MAX-1,R.randint(1,MAX),R.randint(1,99999)]:
        try:p=pp.build(tuple(tg),am)
        except ValueError:p=None
        res['builds'].append([tg,am,p])
for tg in (['01','0066000000000'],['02','1111111111111'],['03','000000000000000']):
    for am in (0,-1,1.5,MAX+1,10**15): res['builds'].append([tg,am,None])
for tg in (['01','123'],['02','12345678901234'],['03','1234567890123'],['04','0066000000000'],['01','00660000000000']): res['builds'].append([tg,100,None])
src=open('/Users/a20714/Desktop/Chumi/research-summary.md').read().split('## 2.')[1].split('## 3.')[0]
V=[m for m in re.findall(r'`(\d{6}[\w.]+)`',src)];assert len(V)==16;base=sorted(set(V))[:15]+[pp.build(('01','0066000000000'),a) for a in (1,2550,MAX)]
for p in base:res['parse'].append([p,prs(p)])
for p in base:
    for i in range(len(p)):
        for c in A:
            if c!=p[i]: res['parse'].append([p[:i]+c+p[i+1:],prs(p[:i]+c+p[i+1:])])
        res['parse'].append([p[:i]+p[i+1:],prs(p[:i]+p[i+1:])])
        if i+1<len(p): q=p[:i]+p[i+1]+p[i]+p[i+2:];res['parse'].append([q,prs(q)])
def fix(b): b+='6304';return b+pp.crc16(b)
T=pp.tlv;acc=T('29',T('00','A000000677010111')+T('01','0066000000000'));h=T('00','01');am=lambda v:T('54',v)
S_=[ fix(h+T('01','12')+acc+T('58','TH')+T('53','764')+am(v)) for v in ['0.00','00.50','1','1.0','1.005','.50','1,00.00','-1.00','+1.00','1e5.00','1.00 ','0001.00','9999999999.99','10000000000.00','99999999999.99',' 1.00','٣.٠٠']]
S_+=[fix(x) for x in (h+T('01','11')+acc+T('58','TH')+T('53','764')+am('5.00'),h+T('01','12')+acc+T('58','TH')+T('53','764'),T('01','12')+h+acc+T('58','TH')+T('53','764')+am('5.00'),h+T('01','12')+T('58','TH')+acc+T('53','764')+am('5.00'),h+T('01','12')+acc+T('53','764')+T('58','TH')+am('5.00'),h+T('01','12')+acc+T('58','US')+T('53','764')+am('5.00'),h+T('01','12')+acc+T('58','TH')+T('53','840')+am('5.00'),h+T('01','12')+acc+T('58','TH')+T('53','764')+am('5.00')+T('62','0103abc'),h+T('01','12')+acc+T('58','TH')+T('53','764')+am('5.00')+am('5.00'),h+T('01','12')+acc+acc+T('58','TH')+T('53','764')+am('5.00'),h+T('01','13')+acc+T('58','TH')+T('53','764')+am('5.00'),T('00','02')+T('01','12')+acc+T('58','TH')+T('53','764')+am('5.00'))]
for mk in (T('00','A000000677010111')+T('03','0066000000000'),T('00','A000000677010111')+T('01','0066000000000')+T('02','1111111111111'),T('00','A000000677010112')+T('01','0066000000000'),T('01','0066000000000')+T('00','A000000677010111'),T('00','A000000677010111')+T('04','0066000000000'),T('00','A000000677010111')+T('01','00660000000AB'),T('00','A000000677010111')+T('01','0000000000000'),T('00','A000000677010111')+T('01','0812345678900'),T('00','A000000677010111')+T('02','0066000000000'),T('00','A000000677010111')+T('02','0066891234567')):
    S_.append(fix(h+T('01','12')+T('29',mk)+T('58','TH')+T('53','764')+am('5.00')))
g=pp.build(('01','0066000000000'),2550)
S_+=[g[:-4]+g[-4:].lower(),g+' ',g+'\n',' '+g,g+g,'',g[:-1],g+'0',g.replace('0066','0066',1)[:40]]
for p in S_:res['parse'].append([p,prs(p)])
res['structural']=len(S_)
for _ in range(3000):
    s=''.join(R.choice(A) for _ in range(R.randint(0,120)));res['crc'].append([s,pp.crc16(s)])
json.dump(res,open('mutcases.json','w'))
print({k:len(v) if isinstance(v,list) else v for k,v in res.items()})
