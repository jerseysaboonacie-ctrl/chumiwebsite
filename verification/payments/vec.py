import sys,re;sys.path.insert(0,sys.path[0]);from pp import *
assert crc16('123456789')==crc16_b('123456789')=='29B1'; print('CRC check 29B1 ok')
src=open('/Users/a20714/Desktop/Chumi/research-summary.md').read().split('## 2.')[1].split('## 3.')[0]
pls=[];bad=0;n=0
for m in re.finditer(r'^\| (.+?) \| (-|[\d.]+) \| `(\d{6}[\w.]+)` \|$',src,re.M):
    ids=re.findall(r'\+?\d[\d -]+\d',m[1]);a=m[2]
    sat=None if a=='-' else int(a.split('.')[0])*100+int((a.split('.')+['0'])[1].ljust(2,'0'))
    pls.append(m[3])
    for i in ids:
        n+=1;g=build(target(i),sat);ok=g==m[3] and parse(m[3])==(target(i),sat)
        bad+=not ok;print('ok ' if ok else 'BAD',i,a,g)
print(len(pls),'rows',len(set(pls)),'distinct',n,'spellings; bad',bad)
# one-byte mutation of every vector
alpha=[chr(c) for c in range(32,127)];esc=0;tot=0
for p in set(pls):
    for i in range(len(p)):
        for c in alpha:
            if c==p[i]:continue
            tot+=1
            try: parse(p[:i]+c+p[i+1:]);esc+=1;print('ESC',p,i,c)
            except ValueError:pass
print('my parser: mutations',tot,'accepted',esc)
assert len(pls)==16 and len(set(pls))==15 and n==17 and bad==0 and esc==0,(len(pls),len(set(pls)),n,bad,esc)
