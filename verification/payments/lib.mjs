import { chromium } from '/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa/base/node_modules/@playwright/test/index.mjs';
import { execFileSync } from 'node:child_process';
export const now=Date.parse('2026-12-01T12:00:00+07:00');export const S='/private/tmp/claude-504/-Users-a20714-Desktop-Chumi/a4719ed8-c3d9-4325-934c-c8266b2484b6/scratchpad/payqa';
export const iph='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
export const decode=f=>JSON.parse(execFileSync(S+'/dec/qrdec',[f]).toString()).msgs;
export const pyparse=m=>{try{return execFileSync('python3',['-I','-c',`import sys;sys.path.insert(0,'${S}');import pp;print(pp.parse(sys.argv[1]),'crc',pp.crc16(sys.argv[1][:-4]))`,m]).toString().trim()}catch(e){return 'PARSE-REFUSED'}};
export async function ctx(b,o={}){const c=await b.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Bangkok',hasTouch:true,isMobile:true,acceptDownloads:true,permissions:['geolocation','clipboard-read','clipboard-write'],geolocation:{latitude:1.013,longitude:1,accuracy:10},userAgent:iph,...o});await c.route('**/zzfix.invalid/**',r=>r.abort());await c.route('**/line.me/**',r=>r.fulfill({status:204,body:''}));return c}
export async function page(c,t=now){const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(String(e)));await p.clock.setFixedTime(new Date(t));return p}
export async function add(p,B,item='test-item-plain',n=1){await p.goto(`${B}/item/${item}`);for(let i=0;i<n;i++)await p.getByTestId('add-to-cart').click();await p.waitForTimeout(80)}
export async function place(p,B,pay='pay-promptpay'){await p.goto(B+'/checkout');await p.getByTestId('fulfilment-pickup').click();await p.getByTestId('field-name').fill('QA');await p.getByTestId(pay).click();await p.getByTestId('place-order').click();await p.waitForURL('**/order/**')}
export const orders=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('chumi:orders:test')||'{"data":[]}').data);
export {chromium};
