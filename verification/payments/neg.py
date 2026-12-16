import json,subprocess,shutil,copy,os
S='/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa'
def run(name,mc=None,mr=None,png=None):
    d=S+'/neg';shutil.rmtree(d,ignore_errors=True);shutil.copytree(S+'/o0',d)
    D=json.load(open(S+'/t.json'))
    if mc: mc(D)
    json.dump(D,open(d+'/t.json','w'),ensure_ascii=False)
    R=[json.loads(l) for l in open(d+'/raw.jsonl')]
    if mr: mr(R)
    open(d+'/raw.jsonl','w').write(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in R))
    if png: png(d)
    p=subprocess.run(['python3','-I',S+'/check.py',d+'/t.json',d],capture_output=True,text=True);print(name,'-> exit',p.returncode,[l for l in p.stdout.splitlines() if l.startswith('FAILS')])
q=lambda R:[r for r in R if r.get('ok') and r['i']==1][0]
run('control unchanged')
run('expected total +1 satang',lambda D:D['cases'][1]['exp'].__setitem__('total',D['cases'][1]['exp']['total']+1))
run('review total shown wrong',None,lambda R:q(R).__setitem__('total','1 บาท'))
run('cart subtotal wrong',None,lambda R:q(R).__setitem__('cartSubtotal','1 บาท'))
def st(R): q(R)['stored2'][0]['totals']['totalSatang']+=1
run('stored total +1',None,st)
run('LINE text total wrong',None,lambda R:q(R).__setitem__('text',q(R)['text'].replace('ยอดรวม: ','ยอดรวม: 9')))
run('qr-amount wrong',None,lambda R:q(R).__setitem__('qrAmount','1 บาท'))
run('wrong target in expectation',lambda D:D['cases'][1].__setitem__('target',['01','0066111111111']))
def sw(d):
    a,b=d+'/1-s.png',d+'/0-s.png';shutil.copy(b,a)
run('screen QR swapped',None,None,sw)
run('PNG missing',None,None,lambda d:os.remove(d+'/1-p.png'))
run('case not driven',None,lambda R:R.pop())
