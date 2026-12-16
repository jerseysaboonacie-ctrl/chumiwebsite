import subprocess,sys,os,re,time
S='/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/qaV'
R=S+'/mut/'
A='src/app/';C=A+'screens/'
M=[
# unit survivors, in the browser
('payments','src/payments/payments.ts','QUIET_ZONE = 4','QUIET_ZONE = 3','payments'),
('payments','src/payments/payments.ts',' || amountSatang !== orderTotalSatang) return no("mismatch")',') return no("mismatch")','ALL'),
('payments','src/payments/payments.ts','return bits(again.value.modules) === bits(q.modules) ?','return true ?','ALL'),
('order','src/order/build.ts','const rewardSatang = caps.loyalty ? i.rewardSatang : ZERO;','const rewardSatang = i.rewardSatang;','loyalty payments'),
# map
('map','src/map/PinPicker.tsx','const GOOD_ACCURACY_METERS = 100','const GOOD_ACCURACY_METERS = 99','map'),
('map','src/map/leaflet.ts','const FAIL_AFTER_MS = 8000','const FAIL_AFTER_MS = 4000','map'),
('map','src/map/map.css','.chumi-map .chumi-map-frame { margin-inline: 32px; }','.chumi-map .chumi-map-frame { margin-inline: 20px; }','map'),
('map','src/map/PinPicker.tsx','p.onConfirm(wrapped({ lat: c.lat, lng: c.lng }))','p.onConfirm(wrapped({ lat: c.lng, lng: c.lat }))','map'),
('map','src/map/PinPicker.tsx','opener.current.focus({ preventScroll: true })','void 0','map'),
('map','src/map/leaflet.ts','inertia: !still,','inertia: true,','map motion'),
('map','src/map/directions.ts','toFixed(5)','toFixed(4)','map states'),
('map','src/map/PinPicker.tsx','c.lng) - 180 });' ,'','map') if False else ('map','src/map/PinPicker.tsx','const wrapped = (p: LatLng): LatLng => (Math.abs(p.lng) <= 180 ? p','const wrapped = (p: LatLng): LatLng => (true ? p','map'),
('map','src/map/MapFrame.tsx','if (e.ctrlKey || e.metaKey || e.altKey) return;','','map'),
# app
('app',C+'OrderPage.tsx','createOrderQr(cfg, order.totals.totalSatang)','createOrderQr(cfg, (order.totals.subtotalSatang + order.totals.feeSatang) as never)','payments'),
('app',A+'place.ts','device.refundStamps(id, now);','','loyalty'),
('app',C+'OrderPage.tsx','const handedOver = order.state === "line_open_requested"','const handedOver = order.state === "prepared" || order.state === "line_open_requested"','payments'),
('app',A+'orderEvents.ts','before.state === "prepared" && before.rewardUsed','before.rewardUsed','loyalty'),
('app',C+'CheckoutPage.tsx','if (placed.current) return;','','journeys'),
('app',A+'device.ts','saveLang','saveLang','') if False else ('app',A+'App.tsx','saveLang(store, to);','','language'),
('app',A+'App.tsx','window.addEventListener("storage", device.refresh);','','ALL'),
('app',A+'App.tsx','window.addEventListener("focus", tick);','','ALL'),
('app',A+'DeliveryPoint.tsx','fix.accuracyMeters <= GOOD_ACCURACY_METERS','fix.accuracyMeters <= 150','states'),
('app',C+'OrderPage.tsx','{again && <p className={NOTICE}>{t("order.resendWarning")}</p>}','','handoff journeys'),
('app',C+'OrderPage.tsx','<p>{t("order.mustTapSend")}</p>','','handoff journeys'),
('app',A+'Layout.tsx','__BUILD__ === "preview" ?','__BUILD__ !== "test" ?','final-build'),
('app',C+'OrderPage.tsx','{siteReady ? <Handoff order={order} run={run} /> : <OrderingOffNotice />}','<Handoff order={order} run={run} />','final-build'),
('app',A+'place.ts','now, orderId: id, openState: getOpenState(shop.hours, now)','now, orderId: id, openState: { kind: "unknown" }','ALL'),
('app',A+'place.ts','confirmedTotalSatang: i.seenTotal','confirmedTotalSatang: (i.seenTotal, totalsNow)','') if False else ('app',A+'place.ts','device.refresh();\n  const { cart, loyalty }','const { cart, loyalty }','ALL'),
('app',A+'DeliveryPoint.tsx','<p>{t("checkout.estimateNote")}</p>','','ALL'),
('app',C+'OrderPage.tsx','shopTotalWins: t("qr.shopTotalWins")','shopTotalWins: t("qr.save")','ALL'),
('app',C+'OrderPage.tsx','<p className="text-sm">{t("order.cannotKnow")}</p>','','ALL'),
('app',C+'CheckoutPage.tsx','useReward: form.useReward, seenTotal','useReward: false, seenTotal','loyalty payments'),
('payments','src/payments/PromptPayQr.tsx','<p>{text.waitForShop}</p>','','payments'),
('payments','src/payments/PromptPayQr.tsx','<p>{text.shopTotalWins}</p>','','ALL'),
('payments','src/payments/PromptPayQr.tsx','const MIN_SIDE_PX = 240','const MIN_SIDE_PX = 150','payments'),
]
env=dict(os.environ,PATH=os.environ['HOME']+'/.local/node/bin:'+os.environ['PATH'],TMPDIR=S+'/tmp_mut')
os.makedirs(S+'/tmp_mut',exist_ok=True)
def run(specs):
  a=['npx','playwright','test','--workers=2','--max-failures=1','--reporter=line']+[f'tests/e2e/{s}.spec.ts' for s in specs]
  r=subprocess.run(a,cwd=R,env=env,capture_output=True,text=True)
  o=re.sub('\x1b\\[[0-9;]*[A-Za-z]','',r.stdout+r.stderr)
  m=re.search(r'^\s+1\) (.*)',o,re.M)
  e=re.search(r'^\s+(Error: .*)',o,re.M)
  return r.returncode,(m.group(1)[:150] if m else o[-200:].replace('\n',' ')),(e.group(1)[:80] if e else '')
start=int(sys.argv[1]) if len(sys.argv)>1 else 0
for i,(part,f,a,b,specs) in enumerate(M):
  if i<start: continue
  p=R+f;t=open(p,encoding='utf8').read()
  if t.count(a)<1: print(i,'NOT FOUND',f,a,flush=True);continue
  open(p,'w',encoding='utf8').write(t.replace(a,b,1))
  t0=time.strftime('%H:%M:%S')
  try:
    rc,why,err=run([] if specs=='ALL' else specs.split())
    if rc==0 and specs!='ALL': rc,why,err=run([])
  finally: open(p,'w',encoding='utf8').write(t)
  print(f"{i:02d} {t0}-{time.strftime('%H:%M:%S')} {part:8s} {'KILLED' if rc else 'SURVIVED'} | {f.split('/')[-1]} | {a[:55]} -> {b[:45]} | {why if rc else ''} | {err}",flush=True)
