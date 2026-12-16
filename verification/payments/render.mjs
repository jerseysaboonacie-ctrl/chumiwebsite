import {chromium,ctx,page,add,place,decode,pyparse,orders,S,iph} from './lib.mjs';import fs from 'node:fs';
const b=await chromium.launch();let bad=0,n=0;fs.mkdirSync('ren',{recursive:true});
const want={A:['00','0066000000000','01']};
for(const [port,tag,item,amt] of [[4601,'A','test-item-plain',2550],[4603,'C','test-item-plain',999999999999]])
for(const w of [320,390,1280])for(const d of [1,2,3])for(const cs of ['light','dark'])for(const fc of (w===390?['none','active']:['none'])){
 const desk=w===1280;const c=await ctx(b,{viewport:{width:w,height:desk?900:800},deviceScaleFactor:d,colorScheme:cs,forcedColors:fc,...(desk?{isMobile:false,hasTouch:false,userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36'}:{})});
 const p=await page(c);const B='http://127.0.0.1:'+port;
 if(amt===2550)await add(p,B,item);else{await p.goto(`${B}/item/${item}`);await p.getByTestId('qty').fill('99');await p.getByTestId('qty').blur();await p.getByTestId('add-to-cart').click();await p.waitForTimeout(80)}
 await place(p,B);
 if(desk)await p.getByTestId('copy-text').click();else await p.getByTestId('line-link').click();
 const q=p.getByTestId('qr');await q.waitFor();await q.scrollIntoViewIfNeeded();
 const nm=`ren/${tag}-${w}-${d}-${cs}-${fc}`;await q.screenshot({path:nm+'-el.png'});await p.screenshot({path:nm+'-vp.png'});
 const [dl]=await Promise.all([p.waitForEvent('download'),p.getByTestId('qr-save').click()]);await dl.saveAs(nm+'-save.png');
 const bb=await q.locator('svg').boundingBox();const sw=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
 const r=['el','vp','save'].map(k=>decode(`${nm}-${k}.png`));const pl=r[2][0];n++;
 const exp=(await orders(p))[0].totals.totalSatang;const prs=pl?pyparse(pl):'none';
 const tgt=tag==='A'?"('01', '0066000000000')":"('03', '000000000000000')";
 const ok=r.every(x=>x.length===1&&x[0]===pl)&&prs.startsWith(`((${tgt}, ${amt})`)&&exp===amt&&bb.width>=240&&bb.height>=240&&sw[0]<=sw[1];
 if(!ok)bad++;console.log(ok?'ok ':'BAD',nm,bb.width+'x'+bb.height,'scroll',sw.join('/'),r.map(x=>x.length).join(),prs);
 await c.close();}
console.log('cases',n,'bad',bad);await b.close();process.exit(bad?1:0);
