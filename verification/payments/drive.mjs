// node drive.mjs carts.json outdir  (2 workers). Drives the real app; writes raw observations only. No money logic.
import { chromium } from '/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa/base/node_modules/@playwright/test/index.mjs';
import fs from 'node:fs';
const [,,src,out]=process.argv;const {seed,cases}=JSON.parse(fs.readFileSync(src));fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const now=Date.parse('2026-12-01T12:00:00+07:00');const res=[];
const sel=l=>Object.entries(l.options).map(([groupId,optionIds])=>({groupId,optionIds}));
async function one(k,b){
  const o={i:k.i,shape:k.shape,ui:k.ui,steps:[]};
  const c=await b.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Bangkok',hasTouch:true,isMobile:true,acceptDownloads:true,permissions:['geolocation','clipboard-read','clipboard-write'],geolocation:{latitude:k.lat,longitude:k.lng,accuracy:10},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'});
  try{
    await c.route('**/zzfix.invalid/**',r=>r.abort());
    await c.route('**/line.me/**',r=>{o.lineNav=r.request().url();return r.fulfill({status:204,body:''})});
    const B=`http://127.0.0.1:${k.port}`,p=await c.newPage();p.setDefaultTimeout(30000);
    o.console=[];p.on('pageerror',e=>o.console.push(String(e)));
    await p.clock.setFixedTime(new Date(now));const t=id=>p.getByTestId(id);
    await p.goto(B+'/');
    const unit=(l,n)=>k.exp.units[n];
    await p.evaluate(([lines,units,rew,now,lang,ui])=>{
      localStorage.setItem('chumi:lang:test',JSON.stringify({v:1,data:lang}));
      if(!ui)localStorage.setItem('chumi:cart:test',JSON.stringify({v:1,data:{lines:lines.map((l,n)=>({lineId:'line-'+(n+1),itemId:l.item,variantId:l.variant,selections:l.sel,qty:l.qty,seenUnitSatang:units[n]}))}}));
      if(rew)localStorage.setItem('chumi:loyalty:test',JSON.stringify({v:1,data:{entries:[{kind:'earn',orderId:'CM-261130-AAAAAA',stamps:10,at:now-86400000}]}}));
    },[k.cart.lines.map(l=>({...l,sel:sel(l)})),k.exp.units,k.cart.reward,now,k.lang,k.ui]);
    if(k.ui)for(const l of k.cart.lines){
      await p.goto(`${B}/item/${l.item}`);await t('add-to-cart').waitFor();
      const v=t('variant-'+l.variant);if(await v.count())await v.click();
      for(const [g,os] of Object.entries(l.options))for(const x of os)await t(`option-${g}-${x}`).click();
      const q=t('qty');await q.fill(String(l.qty));await q.blur();
      (o.prices??=[]).push(await t('item-price').textContent());
      await t('add-to-cart').click();await p.waitForTimeout(60);
    }
    await p.goto(B+'/cart');await t('cart-subtotal').waitFor();
    o.lang=await p.evaluate(()=>document.documentElement.lang);
    if(o.lang!==k.lang){await t('lang-switch').click();}
    o.cartSubtotal=await t('cart-subtotal').textContent();
    o.cartStored=await p.evaluate(()=>JSON.parse(localStorage.getItem('chumi:cart:test')).data.lines);
    o.cartLines=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="cart-line-"]')].map(e=>e.innerText));
    await p.goto(B+'/checkout');await t('fulfilment-'+k.cart.method).click();
    if(k.cart.method==='delivery'){
      await t('open-pin-picker').click();await t('location-only').waitFor({timeout:30000});
      await t('use-my-location').click();await t('pin-confirm').click();await t('quote').waitFor();o.quote=await t('quote').textContent();
      await t('field-phone').fill('0800000000');await t('field-address').fill('ZZ 1');
    }
    await t('field-name').fill('QA');
    if(k.cart.reward){await t('use-reward').click();}
    o.total=await t('total').textContent();o.review=await p.getByRole('main').innerText();
    const pp=t('pay-promptpay');o.ppOffered=(await pp.count())>0&&await pp.locator('input').isEnabled();
    if(o.ppOffered)await pp.click();
    o.total2=await t('total').textContent();
    await t('place-order').click();
    await p.waitForURL('**/order/**',{timeout:30000});await t('order-text').waitFor();
    o.qrBefore=await t('qr').count();
    o.stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('chumi:orders:test')).data);
    o.text=await t('order-text').textContent();o.href=await t('line-link').getAttribute('href');
    if(k.send==='line')await t('line-link').click();else{await t('copy-text').click();}
    if(k.exp.total>0){await t('qr').waitFor();
      await p.waitForTimeout(80);
      if(k.send==='copy')o.clip=await p.evaluate(()=>navigator.clipboard.readText());
      await t('qr').screenshot({path:`${out}/${k.i}-s.png`});o.qrAmount=await t('qr-amount').textContent();
      const [d]=await Promise.all([p.waitForEvent('download'),t('qr-save').click()]);await d.saveAs(`${out}/${k.i}-p.png`);
    }else{await p.waitForTimeout(400);o.qrAfter=await t('qr').count();o.saveAfter=await t('qr-save').count();}
    o.stored2=await p.evaluate(()=>JSON.parse(localStorage.getItem('chumi:orders:test')).data);
    o.orderMain=await p.getByRole('main').innerText();o.ok=true;
  }catch(e){o.err=String(e).slice(0,600);try{const p=c.pages()[0];o.errMain=(await p.evaluate(()=>document.body.innerText)).slice(0,1500);o.ordersAtErr=await p.evaluate(()=>localStorage.getItem('chumi:orders:test'));}catch{}}
  await c.close();return o;
}
const q=[...cases];await Promise.all([0,1].map(async()=>{const b=await chromium.launch();let k;while((k=q.shift())){const r=await one(k,b);res.push(r);fs.appendFileSync(`${out}/raw.jsonl`,JSON.stringify(r)+'\n');}await b.close();}));
console.log('drove',res.length,'errors',res.filter(r=>r.err).length);
