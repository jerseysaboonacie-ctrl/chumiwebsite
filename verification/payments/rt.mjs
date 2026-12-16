import {chromium,ctx,page,add,place,decode,pyparse,orders,S,now} from './lib.mjs';import fs from 'node:fs';
const names=['f-ok','f-null','f-stale','f-stalename','f-nopp','t-dash','t-66','t-plus66','t-13','t-0066','t-bad','t-null','t-stale','t-noname','t-nopp','t-price','t-frac','t-closed'];
const port=n=>4611+names.indexOf(n);let bad=0,n=0;const rec=(x,ok,i='')=>{n++;if(ok===false)bad++;console.log(ok===null?'info':ok?'ok  ':'BAD ',x,i)};
const b=await chromium.launch();
const key=k=>k.startsWith('f')?'final':'test';const item=k=>k.startsWith('f')?'demo-item-plain':'test-item-plain';
const snap=async p=>{await p.getByTestId('qr').screenshot({path:'x-rt.png'});return decode('x-rt.png')[0]};
const st=async p=>({boot:await p.getByTestId('boot-failure').isVisible().catch(()=>false),qr:await p.getByTestId('qr').count(),save:await p.getByTestId('qr-save').count(),unav:await p.getByTestId('qr-unavailable').count()});
let seed={};
const live=async(k)=>{const c=await ctx(b),p=await page(c),B='http://127.0.0.1:'+port(k);const r={};await p.goto(B+'/');await p.waitForTimeout(150);r.boot=(await st(p)).boot;if(r.boot){await c.close();return r}
 await p.goto(B+'/item/'+item(k));const ab=p.getByTestId('add-to-cart');if(!await ab.count()){r.noAdd=true;r.main=(await p.locator('body').innerText()).slice(0,300);await c.close();return r}
 await ab.click();await p.waitForTimeout(80);await p.goto(B+'/checkout');await p.waitForTimeout(150);r.off=await p.getByTestId('ordering-off').count();r.pp=await p.getByTestId('pay-promptpay').count();r.cash=await p.getByTestId('pay-cash').count();
 const pp=p.getByTestId('pay-promptpay');r.ppEnabled=r.pp>0&&await pp.locator('input').isEnabled();
 if(await p.getByTestId('field-name').count()&&!r.off){await p.getByTestId('field-name').fill('QA');if(r.ppEnabled)await pp.click();else if(r.cash)await p.getByTestId('pay-cash').click();await p.getByTestId('place-order').click();await p.waitForTimeout(300);const o=(await orders2(p,k))[0];if(o){r.id=o.id;r.total=o.totals.totalSatang;r.build=o.build;r.pay=o.payment;r.qrBefore=(await st(p)).qr;const l=p.getByTestId('line-link');if(await l.count())await l.click();else await p.getByTestId('copy-text').click();await p.waitForTimeout(300);Object.assign(r,await st(p));r.order=(await orders2(p,k))[0];if(r.qr){r.dec=await snap(p);r.prs=pyparse(r.dec);r.amt=await p.getByTestId('qr-amount').textContent()}}}
 r.errs=p.errs;await c.close();return r};
const orders2=(p,k)=>p.evaluate(x=>JSON.parse(localStorage.getItem('chumi:orders:'+x)||'{"data":[]}').data,key(k));
const inject=async(k,o)=>{const c=await ctx(b),p=await page(c),B='http://127.0.0.1:'+port(k);await p.goto(B+'/');await p.evaluate(([x,o])=>localStorage.setItem('chumi:orders:'+x,JSON.stringify({v:1,data:[o]})),[key(k),o]);await p.goto(B+'/order/'+o.id);await p.waitForTimeout(250);const r=await st(p);if(r.qr)r.dec=await snap(p);r.txt=(await p.locator('body').innerText()).replace(/\n+/g,' / ').slice(0,900);await c.close();return r};
const short=r=>JSON.stringify({...r,order:undefined,txt:undefined});
const R={};for(const k of names)R[k]=await live(k);
const T01="(('01', '0066000000001'), 2550)";
rec('final verified ok: QR',R['f-ok'].qr===1&&R['f-ok'].prs?.startsWith('('+T01),short(R['f-ok']));
for(const k of ['f-null','f-stale','f-stalename','f-nopp'])rec(k+': PromptPay not offered, no QR',!R[k].ppEnabled&&!R[k].qr&&!R[k].save,short(R[k]));
const okOrder=R['f-ok'].order;for(const k of ['f-null','f-stale','f-stalename','f-nopp']){const r=await inject(k,okOrder);rec(k+': valid final order already on device shows no QR',r.qr===0&&r.save===0,JSON.stringify({qr:r.qr,save:r.save,unav:r.unav}))}
rec('final control injected order: QR',(await inject('f-ok',okOrder)).qr===1);
for(const [k,v] of [['t-dash',"('01', '0066000000001')"],['t-66',"('01', '0066100000000')"],['t-plus66',"('01', '0066100000000')"],['t-13',"('02', '0000000000001')"]])rec(k+' QR target',R[k].qr===1&&R[k].prs.startsWith(`((${v}, 2550)`),short(R[k]));
for(const k of ['t-0066','t-bad','t-frac'])rec(k+': refused',R[k].boot||(!R[k].qr&&!R[k].ppEnabled),short(R[k]));
for(const k of ['t-nopp','t-noname'])rec(k+': no QR',!R[k].qr&&!R[k].ppEnabled,short(R[k]));
for(const k of ['t-null','t-stale'])rec(k+' (test build)',null,short(R[k]));
const base=R['t-dash'].order;{const o={...base};const r=await inject('t-nopp',o);rec('order placed, then promptPay removed: no QR',r.qr===0,JSON.stringify({qr:r.qr,unav:r.unav}))}
{const r=await inject('t-price',base);rec('order at 25.50, menu now 26.50: QR still 25.50',r.qr===1&&pyparse(r.dec).includes(', 2550)'),r.dec&&pyparse(r.dec))}
{const r=await inject('t-stale',base);rec('order placed under old ID, shop.json ID now 0000000002 (test build): QR target',null,r.dec?pyparse(r.dec):JSON.stringify(r.qr))}
{const c=await ctx(b),p=await page(c),B='http://127.0.0.1:'+port('t-price');await p.goto(B+'/');await p.evaluate(()=>localStorage.setItem('chumi:cart:test',JSON.stringify({v:1,data:{lines:[{lineId:'line-1',itemId:'test-item-plain',variantId:'test-var-only',selections:[],qty:2,seenUnitSatang:2550}]}})));await p.goto(B+'/checkout');await p.waitForTimeout(200);const po=await p.getByTestId('place-order').count();rec('price up: checkout blocked',po===0||!(await p.getByTestId('place-order').isEnabled()));await p.goto(B+'/cart');await p.waitForTimeout(200);rec('price-changed shown',await p.getByTestId('price-changed').count()>0);await p.getByTestId('accept-prices').first().click();await p.waitForTimeout(150);await place(p,B);await p.getByTestId('line-link').click();await p.getByTestId('qr').waitFor();const d=await snap(p);rec('after accept QR = 53.00',pyparse(d).includes(', 5300)'),pyparse(d));await c.close()}
rec('shop closed (block): no order, no QR',!R['t-closed'].id&&!R['t-closed'].qr,short(R['t-closed']));
console.log('runtime',n,'bad',bad);await b.close();process.exit(bad?1:0);
