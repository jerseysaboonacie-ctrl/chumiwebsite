"""Independent PromptPay checker. Source: research-summary 1 & 2 only. stdlib only."""
import re, binascii
def crc16(s):
    c=0xFFFF
    for b in s.encode('utf-8'):
        c^=b<<8
        for _ in range(8):
            c=((c<<1)^0x1021 if c&0x8000 else c<<1)&0xFFFF
    return '%04X'%c
def crc16_b(s): return '%04X'%binascii.crc_hqx(s.encode('utf-8'),0xFFFF)  # second implementation
def tlv(t,v):
    assert len(t)==2 and 1<=len(v)<=99
    return t+'%02d'%len(v)+v
def target(inp):
    if not re.fullmatch(r'\+?\d([ -]?\d)*',inp,re.ASCII): raise ValueError('bad_characters')
    d=re.sub(r'[^0-9]','',inp)
    if re.match(r'^66[1-9]\d{8}$',d): return '01','00'+d
    if inp.startswith('+'): raise ValueError('bad_length')
    if re.match(r'^0\d{9}$',d): return '01','0066'+d[1:]
    if len(d)==13 and d.startswith('0066'): raise ValueError('ambiguous')
    if len(d)==13: return '02',d
    if len(d)==15: return '03',d
    raise ValueError('bad_length')
def plain(sat): return '%d.%02d'%divmod(sat,100)
def build(tgt,sat):
    tag,val=tgt
    p=tlv('00','01')+tlv('01','11' if sat is None else '12')
    p+=tlv('29',tlv('00','A000000677010111')+tlv(tag,val))+tlv('58','TH')+tlv('53','764')
    if sat is not None:
        a=plain(sat)
        if sat<=0 or len(a)>13: raise ValueError('bad_amount')
        p+=tlv('54',a)
    p+='6304'
    return p+crc16(p)
def split(s):
    out=[];i=0
    while i<len(s):
        h=s[i:i+4]
        if not re.match(r'^\d{4}$',h,re.ASCII): raise ValueError('hdr')
        n=int(h[2:]);v=s[i+4:i+4+n]
        if len(v)!=n: raise ValueError('len')
        out.append((h[:2],v));i+=4+n
    return out
def parse(p):
    if crc16(p[:-4])!=p[-4:] or crc16_b(p[:-4])!=p[-4:]: raise ValueError('crc')
    t=split(p);tags=[k for k,_ in t]
    if tags not in (['00','01','29','58','53','63'],['00','01','29','58','53','54','63']): raise ValueError('tags')
    d=dict(t);has='54' in d
    if d['00']!='01' or d['01']!=('12' if has else '11') or d['58']!='TH' or d['53']!='764': raise ValueError('const')
    m=split(d['29'])
    if len(m)!=2 or m[0]!=('00','A000000677010111'): raise ValueError('aid')
    tag,val=m[1]
    if {'01':13,'02':13,'03':15}.get(tag)!=len(val) or not val.isdigit(): raise ValueError('target')
    if (tag=='01')!=(val.startswith('0066') and tag!='03') and tag!='03': raise ValueError('target-kind')  # 7.1: 01 is always 0066+9, 02 never starts 0066
    sat=None
    if has:
        if not re.match(r'^(0|[1-9]\d*)\.\d\d$',d['54'],re.ASCII) or len(d['54'])>13: raise ValueError('amt')
        sat=int(d['54'].replace('.',''))
        if sat==0: raise ValueError('amt0')
    return (tag,val),sat
