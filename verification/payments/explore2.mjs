import { chromium } from '/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa/base/node_modules/@playwright/test/index.mjs';
const b=await chromium.launch();const now=Date.parse('2026-12-01T12:00:00+07:00');
const c=await b.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Bangkok',hasTouch:true,isMobile:true,permissions:['geolocation'],geolocation:{latitude:1.013,longitude:1.0,accuracy:10},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'});
const B='http://127.0.0.1:4601';
await c.addInitScript(([n])=>{if(!localStorage.getItem('chumi:cart:test')){localStorage.setItem('chumi:cart:test',JSON.stringify({v:1,data:{lines:[{lineId:'line-1',itemId:'test-item-sizes',variantId:'test-var-l',selections:[{groupId:'test-group-level',optionIds:['test-level-high']},{groupId:'test-group-extra',optionIds:['test-extra-a','test-extra-b']}],qty:3,seenUnitSatang:6025+300+2550}]}}));localStorage.setItem('chumi:loyalty:test',JSON.stringify({v:1,data:{entries:[{kind:'earn',orderId:'CM-261201-AAAAAA',stamps:10,at:n-86400000}]}}));}},[now]);
const p=await c.newPage();p.on('console',m=>console.log('CON',m.text()));
await p.clock.setFixedTime(new Date(now));
const dump=async l=>console.log('==',l,p.url(),'\n',await p.evaluate(()=>[...document.querySelectorAll('[data-testid]')].map(e=>e.dataset.testid+'|'+e.tagName+(e.disabled?'|DIS':'')+'|'+(e.children.length<6?e.innerText.slice(0,120).replace(/\n/g,' / '):'')).join('\n ')));
await p.goto(B+'/checkout');await p.getByTestId('fulfilment-delivery').click();await p.waitForTimeout(500);await dump('deliv');
await p.getByTestId('open-pin-picker').click();
await p.waitForTimeout(9500);await dump('pinpicker');
const u=p.getByTestId('use-my-location');console.log('uml',await u.count());if(await u.count()){await u.first().click();await p.waitForTimeout(1000);await dump('after loc');}
const lo=p.getByTestId('location-only');if(await lo.count()){await lo.click().catch(()=>{});await p.waitForTimeout(800);await dump('loconly');}
console.log(await p.evaluate(()=>document.getElementById('main').innerText));
await p.screenshot({path:'/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa/x.png',fullPage:true});
await b.close();
