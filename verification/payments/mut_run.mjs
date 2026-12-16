import { createRequire } from 'node:module';import fs from 'node:fs';
const root=process.argv[2];const { createServer }=await import(createRequire(root+'/package.json').resolve('vite').replace('file://',''));
const v=await createServer({root,configFile:root+'/vite.config.ts',mode:'e2e',server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
const P=await v.ssrLoadModule('/src/payments/index.ts'),C=await v.ssrLoadModule('/src/core/index.ts');
const D=JSON.parse(fs.readFileSync(new URL('./mutcases.json',import.meta.url)));let bad=0;const B=(k,...x)=>{if(bad++<40)console.log('BAD',k,...x.map(y=>JSON.stringify(y)))};let n={};
for(const [s,e] of D.targets){const r=C.normaliseTarget(s);const g=r.ok?[r.value.tag,r.value.value]:r.error;if(JSON.stringify(g)!==JSON.stringify(e))B('target',s,e,g)}
for(const [t,a,e] of D.builds){const r=P.buildPayload({tag:t[0],value:t[1]},a);const g=r.ok?r.value:null;if(g!==e)B('build',t,a,e,r)}
let ref=0;for(const [p,e] of D.parse){const r=P.parsePayload(p);const g=r.ok?[[r.value.target.tag,r.value.target.value],r.value.amountSatang]:null;if(!r.ok)ref++;if(JSON.stringify(g)!==JSON.stringify(e))B('parse',p,e,g)}
for(const [s,e] of D.crc)if(P.crc16(s)!==e)B('crc',s,e,P.crc16(s));if(P.crc16('123456789')!=='29B1')B('crc check');
// createOrderQr: every target/amount pair decodes to my own payload; refuses bad amounts and targets
let q=0;for(const [t,a,e] of D.builds){const s=D.targets.find(x=>JSON.stringify(x[1])===JSON.stringify(t))?.[0];if(!s||a===null)continue;if(e&&q++>400)continue;const r=P.createOrderQr({target:s,accountName:'X',verified:null},a);if((r.ok?r.value.payload:null)!==e)B('qr',s,a,e,r.ok?r.value.payload:r.error)}
const cfg={target:'0000000000',accountName:'X',verified:null};
for(const a of [0,-1,1.5,NaN,Infinity,-Infinity,null,undefined,'2550',1e12,2**53,[2550],true,0.1+0.2,4.22,1e-7])  {let r;try{r=P.createOrderQr(cfg,a)}catch(e){r={ok:false,error:'THROW '+e}}if(r.ok)B('createOrderQr accepted amount',String(a),r.value.payload);if(String(r.error).startsWith('THROW'))console.log('note throws on',String(a),r.error)}
for(const t of ['0066000000000','','abc',null,undefined,123,'08012345678']){let r;try{r=P.createOrderQr({...cfg,target:t},2550)}catch(e){r={ok:false,error:'THROW '+e}}if(r.ok)B('createOrderQr accepted target',t,r.value.payload);if(String(r.error).startsWith('THROW'))console.log('note throws on target',String(t),r.error)}
// amountless QR never from createOrderQr; formatPlain differential
const fp=C.formatPlain;if(fp)for(let i=0;i<20000;i++){const a=Math.floor(Math.random()*1e12);const e=`${BigInt(a)/100n}.${String(BigInt(a)%100n).padStart(2,'0')}`;if(fp(a)!==e)B('formatPlain',a,e,fp(a))}else console.log('formatPlain not exported');
console.log({targets:D.targets.length,builds:D.builds.length,parse:D.parse.length,parseRefused:ref,crc:D.crc.length,structural:D.structural,qr:Math.min(q,400),bad});await v.close();process.exit(bad?1:0);
