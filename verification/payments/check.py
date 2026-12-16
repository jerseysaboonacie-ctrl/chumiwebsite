"""python3 -I check.py carts.json outdir : compares raw observations with my oracle; QR decoded by CoreImage, re-parsed by pp.py"""
import sys,json,subprocess,re,urllib.parse,glob
S='/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa'
sys.path.insert(0,S);import pp
src,out=sys.argv[1:3];D=json.load(open(src));cases={c['i']:c for c in D['cases']}
raw={};
for l in open(out+'/raw.jsonl'): r=json.loads(l);assert r['i'] not in raw;raw[r['i']]=r
pn=sorted(glob.glob(out+'/*-[sp].png'));dec={}
if pn:
    for l in subprocess.check_output([S+'/dec/qrdec']+pn,text=True).splitlines():
        j=json.loads(l);dec[j['file'].split('/')[-1]]=j['msgs']
def money(s):
    m=re.search(r'-?(\d[\d,]*)(?:\.(\d\d))?',s);assert m,s
    return int(m[1].replace(',',''))*100+int(m[2] or 0)
def textfields(t,e,order):
    L=t.split('\n');bad=[]
    assert L[0]==L[-1]=='ทดสอบ / TEST - NOT A REAL ORDER'
    m=re.match(r'^รวม (.+?) บาท / (\d+) รายการ / (\d+) ชิ้น$',L[3]);hd=money(m[1]);n=int(m[2]);pc=int(m[3])
    items=[money(x.rsplit(' = ',1)[1]) for x in L if re.match(r'^\d+\. .* = ',x)]
    g=lambda p:[money(x.split(': ',1)[1]) for x in L if x.startswith(p)]
    sub,dis,fee,tot=g('ค่าสินค้า:'),g('ใช้สแตมป์:'),g('ค่าส่งโดยประมาณ:'),g('ยอดรวม:')
    return dict(hd=hd,n=n,pc=pc,items=items,sub=sub,dis=dis,fee=fee,tot=tot)
fails=[];st=dict(cases=0,ui=0,qr=0,png=0,zero=0,overflow=0,rewfee=0,rewfee_ui=0,tier=0,flat=0,satang=0,big13=0,rewgesub=0,line=0,copy=0,totmax=0);ctl=[]
def F(i,w,exp,act): fails.append((i,w,exp,act))
for i,c in sorted(cases.items()):
    r=raw.get(i);e=c['exp'];st['cases']+=1
    if r is None: F(i,'not driven',1,0);continue
    if e['overflow']:
        st['overflow']+=1
        if r.get('ok') : F(i,'overflow produced an order','error',r.get('total'))
        if r.get('ordersAtErr') not in(None,'null') and '"lines"' in (r.get('ordersAtErr') or '') : F(i,'overflow stored an order','none',r['ordersAtErr'][:200])
        if not r.get('err') : F(i,'overflow: no failure seen','refused','ok')
        continue
    if r.get('err'): F(i,'driver error',None,r['err'][:300]+' | '+(r.get('errMain') or '')[-400:]);continue
    if r.get('console'): F(i,'pageerror',[],r['console'])
    if r['ui']: st['ui']+=1
    # 1 cart
    want=[(l['item'],l['variant'],sorted(l['options'].items()),l['qty'],u) for l,u in zip(c['cart']['lines'],e['units'])]
    got=[(x['itemId'],x['variantId'],sorted((s['groupId'],s['optionIds']) for s in x['selections']),x['qty'],x['seenUnitSatang']) for x in r['cartStored']]
    if want!=got: F(i,'cart contents',want,got)
    if money(r['cartSubtotal'])!=e['subtotal']: F(i,'cart subtotal',e['subtotal'],r['cartSubtotal'])
    # 2 review
    if money(r['total'])!=e['total'] or money(r['total2'])!=e['total']: F(i,'review total',e['total'],(r['total'],r['total2']))
    if r['ppOffered']!=(e['total']>0): F(i,'promptpay offered',e['total']>0,r['ppOffered'])
    if c['cart']['method']=='delivery' and e['fee'] and ('%d'%(e['fee']//100) not in r['quote']): F(i,'quote',e['fee'],r['quote'])
    if r['qrBefore']: F(i,'QR before LINE step',0,r['qrBefore'])
    # 3 stored
    if len(r['stored'])!=1 or len(r['stored2'])!=1: F(i,'order count',1,(len(r['stored']),len(r['stored2'])))
    for nm in('stored','stored2'):
        o=r[nm][0];t=o['totals']
        if (t['subtotalSatang'],t['discountSatang'],t['feeSatang'],t['totalSatang'])!=(e['subtotal'],e['discount'],e['fee'],e['total']): F(i,nm+' totals',(e['subtotal'],e['discount'],e['fee'],e['total']),t)
        if [(x['unitSatang'],x['qty'],x['lineTotalSatang']) for x in o['lines']]!=[(u,l['qty'],lt) for u,l,lt in zip(e['units'],c['cart']['lines'],e['lineTotals'])]: F(i,nm+' lines',e['lineTotals'],o['lines'])
        if o['payment']!=('promptpay' if e['total']>0 else 'none') or o['rewardUsed']!=c['cart']['reward']: F(i,nm+' pay/reward',e['total'],(o['payment'],o['rewardUsed']))
    # 4 LINE text
    d=urllib.parse.unquote(r['href'].split('/?',1)[1])
    if d!=r['text']: F(i,'line url text != shown text',r['text'],d)
    if c['send']=='line':
        st['line']+=1
        if r.get('lineNav')!=r['href']: F(i,'nav url',r['href'],r.get('lineNav'))
    else:
        st['copy']+=1
        if r.get('clip') is not None and r['clip']!=r['text']: F(i,'clipboard text',r['text'],r['clip'])
    x=textfields(r['text'],e,o)
    if (x['hd'],x['tot'],x['sub'],x['items'])!=(e['total'],[e['total']],[e['subtotal']],e['lineTotals']): F(i,'LINE text money',e,x)
    if x['dis']!=([e['discount']] if c['cart']['reward'] else []) or x['fee']!=([e['fee']] if c['cart']['method']=='delivery' else []): F(i,'LINE text disc/fee',(e['discount'],e['fee']),x)
    if x['n']!=len(c['cart']['lines']) or x['pc']!=sum(l['qty'] for l in c['cart']['lines']): F(i,'LINE counts',None,(x['n'],x['pc']))
    # 5 QR
    if e['total']>0:
        for suf,k in(('s','qr'),('p','png')):
            m=dec.get(f'{i}-{suf}.png')
            if m!=[e['payload']]: F(i,'QR '+suf,[e['payload']],m);continue
            (tg,am)=pp.parse(m[0])
            if list(tg)!=list(c['target']) or am!=e['total']: F(i,'QR target/amount '+suf,(c['target'],e['total']),(tg,am))
            if pp.crc16(m[0][:-4])!=m[0][-4:] or pp.crc16_b(m[0][:-4])!=m[0][-4:]: F(i,'crc',None,m[0])
            st[k]+=1
        if money(r['qrAmount'])!=e['total']: F(i,'qr-amount',e['total'],r['qrAmount'])
        if e['payload'] and e['payload'] in r['orderMain']: pass
    else:
        st['zero']+=1
        if r.get('qrAfter') or r.get('saveAfter') : F(i,'QR at total 0',0,(r.get('qrAfter'),r.get('saveAfter')))
    f=bool(c['cart']['reward'] and e['fee'])
    st['rewfee']+=f;st['rewfee_ui']+=f and r['ui'];st['flat']+=bool(e['fee']) and c['shape']=='B';st['tier']+=bool(e['fee']) and c['shape']!='B'
    st['satang']+=e['total']%100!=0;st['big13']+=e['total']>=10**11;st['rewgesub']+=e['discount']==e['subtotal'];st['totmax']=max(st['totmax'],e['total'])
print(json.dumps(dict(seed=D['seed'],stats=st)));print('FAILS',len(fails))
for f in fails[:25]: print(json.dumps(f,ensure_ascii=False,default=str)[:900])
sys.exit(1 if fails else 0)
