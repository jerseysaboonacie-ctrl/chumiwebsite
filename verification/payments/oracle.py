"""Price oracle: fixture JSON + CONTRACTS 1.4 only. Input JSON lines, output JSON lines."""
def load(menu,shop):
    items={i['id']:i for i in menu['items']};groups={g['id']:g for g in menu['optionGroups']}
    return items,groups,shop
def fee(shop,m):
    f=shop['delivery']['fee']
    if f['kind']=='flat': return f['feeSatang']
    for t in sorted(f['tiers'],key=lambda t:t['upToMeters']):
        if m<=t['upToMeters']: return t['feeSatang']   # ASSUMPTION: boundary inclusive ("upTo")
    raise ValueError('out_of_range')
def price(menu,shop,cart):
    """cart={lines:[{item,variant,options:{gid:[oid]},qty}],method,meters,reward}"""
    items,groups,_=load(menu,shop);lines=[]
    for l in cart['lines']:
        it=items[l['item']];v=[v for v in it['variants'] if v['id']==l['variant']][0]
        u=v['priceSatang']
        for gid,os in l['options'].items():
            for o in os: u+=[x for x in groups[gid]['options'] if x['id']==o][0]['deltaSatang']
        lines.append((u,u*l['qty']))
    sub=sum(b for _,b in lines)
    if cart['method']=='delivery' and sub<shop['delivery']['minimumSatang']: return {'error':'minimum','subtotal':sub}
    disc=min(shop['loyalty']['rewardSatang'],sub) if cart['reward'] else 0
    goods=sub-disc;f=fee(shop,cart['meters']) if cart['method']=='delivery' else 0
    return dict(units=[a for a,_ in lines],lineTotals=[b for _,b in lines],subtotal=sub,discount=disc,goods=goods,fee=f,total=goods+f)
