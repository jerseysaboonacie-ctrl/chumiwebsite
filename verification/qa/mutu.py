import subprocess,sys,os,re,json
S='/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/qaV'
R=S+'/mut/'
M=[
('core','src/core/money.ts','if (n > MAX_SATANG)','if (n >= MAX_SATANG)'),
('core','src/core/money.ts','return subtotal >= minimum','return subtotal > minimum'),
('core','src/core/text.ts','d.startsWith("0066") ? { ok: false, error: "ambiguous" }','d.startsWith("0067") ? { ok: false, error: "ambiguous" }'),
('core','src/core/storage.ts','if (v > version) return','if (v > version + 1) return'),
('core','src/core/text.ts',r'»＂″',r'»＂'),
('core','src/core/text.ts','/(\\p{M}{4})\\p{M}+/gu','/(\\p{M}{5})\\p{M}+/gu'),
('core','src/core/storage.ts','if (old !== null && openEnvelope(old, version).kind === "newer")','if (false)'),
('content','src/content/menu.json','"priceSatang": 7500','"priceSatang": 7600'),
('content','src/content/content.ts','if (Object.keys(params).some((name) => !used.has(name)))','if (false)'),
('content','src/content/images.ts','"matcha-latte": "matcha-latte.png"','"matcha-latte": "hojicha-latte.png"'),
('content','src/content/strings.en.json','Text copied; you must paste and send it','Text copied; received'),
('content','src/content/strings.th.json','"menu.heading": "เมนู"','"menu.heading": "Menu"'),
('content','src/content/strings.th.json','"menu.heading": "เมนู"','"menu.heading": "฿"'),
('content','src/content/content.ts','menu.ok && shop.ok && strings.ok','menu.ok && shop.ok'),
('content','src/content/content.ts','__BUILD__ === "test" ? "test" : "production"','"test"'),
('order','src/order/pricing.ts','const total = addSatang(goods.value, fee.value);','const total = addSatang(goods.value, (fee.value - Math.min(fee.value, Math.max(0, reward.value - subtotal))) as Satang);'),
('order','src/order/build.ts','if (totalSatang !== i.confirmedTotalSatang)','if (totalSatang > i.confirmedTotalSatang)'),
('order','src/order/storage.ts','now - x.createdAt <= MAX_AGE_MS','now - x.createdAt < MAX_AGE_MS'),
('order','src/order/parse.ts','if (!o || o["build"] !== build)','if (!o)'),
('order','src/order/capabilities.ts','(shop.privacy.contact === null || shop.privacy.noticeApprovedOn === null)','(shop.privacy.contact === null)'),
('order','src/order/parse.ts','deltas <= l.unitSatang','true'),
('order','src/order/pricing.ts','selectable.length >= ','selectable.length + 1 >= ') if False else ('order','src/order/pricing.ts','.slice(0, g.min)','.slice(0, 1)'),
('order','src/order/build.ts','quote !== null) errors.add("unexpected_field")','false) errors.add("unexpected_field")'),
('order','src/order/build.ts','const rewardSatang = caps.loyalty ? i.rewardSatang : ZERO;','const rewardSatang = i.rewardSatang;'),
('handoff','src/handoff/hours.ts','s.start <= now && now < s.end','s.start <= now && now <= s.end'),
('handoff','src/handoff/delivery.ts','distanceMeters > radiusMeters ||','distanceMeters >= radiusMeters ||'),
('handoff','src/handoff/handoff.ts','buildOrderText(o, "th")','buildOrderText(o, o.lang)'),
('handoff','src/handoff/orderText.ts','o.build === "final" ?','o.build !== "test" ?'),
('handoff','src/handoff/delivery.ts','const distanceMeters = haversineMeters(shop.location, rounded.value)','const distanceMeters = haversineMeters(shop.location, pin)'),
('handoff','src/handoff/handoff.ts','&& maxTouchPoints > 1','&& maxTouchPoints > 5'),
('handoff','src/handoff/orderText.ts','line.itemName.en','line.itemName.th'),
('payments','src/payments/payments.ts','qrcode(0, "M")','qrcode(0, "L")'),
('payments','src/payments/payload.ts',".toUpperCase().padStart(4, \"0\")",".toUpperCase()"),
('payments','src/payments/payments.ts',' || amountSatang !== orderTotalSatang) return no("mismatch")',') return no("mismatch")'),
('payments','src/payments/payments.ts','QUIET_ZONE = 4','QUIET_ZONE = 3'),
('payments','src/payments/payload.ts','if (tag === "02" && value.startsWith("0066")) return','if (false) return'),
('payments','src/payments/payments.ts','return bits(again.value.modules) === bits(q.modules) ?','return true ?'),
('payments','src/payments/payload.ts','if (crc16(p.slice(0, -4)) !== p.slice(-4))','if (false)'),
('loyalty','src/loyalty/replay.ts','now < l.expiresAt ?','now <= l.expiresAt ?'),
('loyalty','src/loyalty/replay.ts','sort((a, b) => a.at - b.at)','sort((a, b) => b.at - a.at)'),
('loyalty','src/loyalty/loyalty.ts','if (find(s, "refund", orderId))','if (false)'),
('loyalty','src/loyalty/loyalty.ts','a.rewardSatang < goods.value ? a.rewardSatang : goods.value','a.rewardSatang'),
('loyalty','src/loyalty/loyalty.ts','o.state !== "marked_sent"','o.state === "prepared"'),
('loyalty','src/loyalty/replay.ts','&& e.at < l.expiresAt','&& e.at <= l.expiresAt'),
]
sel=sys.argv[1:]
out=open(S+'/mutu.txt','a')
for i,(part,f,a,b) in enumerate(M):
  p=R+f; t=open(p,encoding='utf8').read()
  if t.count(a)<1: print(i,'NOT FOUND',f,a); continue
  open(p,'w',encoding='utf8').write(t.replace(a,b,1))
  env=dict(os.environ,PATH=os.environ['HOME']+'/.local/node/bin:'+os.environ['PATH'])
  r=subprocess.run(['npx','vitest','run','--maxWorkers=1','--bail=1','--exclude','tests/unit/build/**','--reporter=dot'],cwd=R,env=env,capture_output=True,text=True)
  o=re.sub('\x1b\\[[0-9;]*m','',r.stdout+r.stderr)
  fl=re.search(r'FAIL\s+(.*)',o)
  open(p,'w',encoding='utf8').write(t)
  line=f"{i:02d} {part:9s} {'KILLED' if r.returncode else 'SURVIVED'} | {f} | {a[:60]} -> {b[:60]} | {fl.group(1)[:110] if fl else ''}"
  print(line,flush=True); out.write(line+'\n'); out.flush()
