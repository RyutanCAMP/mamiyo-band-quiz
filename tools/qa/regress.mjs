import puppeteer from 'puppeteer-core';
import { PNG } from 'pngjs'; import pixelmatch from 'pixelmatch';
import { readFileSync, mkdirSync } from 'node:fs';
import { serve } from './server.mjs';
const [A,B]=[process.argv[2],process.argv[3]]; mkdirSync('reg',{recursive:true});
const sa=await serve(A,8811), sb=await serve(B,8812);
const browser=await puppeteer.connect({browserURL:'http://127.0.0.1:9333',defaultViewport:null});
async function shots(port,tag,w,h){
  const out={};
  for (const st of ['intro','quiz','result']) {
    const p=await browser.newPage(); await p.setViewport({width:w,height:h,deviceScaleFactor:1});
    await p.evaluateOnNewDocument(()=>{Math.random=()=>0.99; Date.now=()=>Date.UTC(2026,11,5,3)});
    await p.goto(`http://127.0.0.1:${port}/`,{waitUntil:'load'});
    if(st!=='intro'){await p.click('#start');}
    if(st==='result'){await p.evaluate(()=>{matchMedia=()=>({matches:true});});for(let q=0;q<5;q++){await p.waitForFunction(i=>document.getElementById('count').textContent===`${i+1} / 5`,{},q);await p.click('#choices button[data-choice="2"]');}await p.waitForFunction(()=>!document.getElementById('result').classList.contains('hidden'));}
    await new Promise(r=>setTimeout(r,200));
    const f=`reg/${tag}-${w}-${st}.png`; await p.screenshot({path:f,fullPage:true}); out[st]=f; await p.close();
  }
  return out;
}
for (const [w,h] of [[390,844],[1280,800],[320,568]]) {
  const a=await shots(8811,'base',w,h), b=await shots(8812,'new',w,h);
  for (const st in a){ const ia=PNG.sync.read(readFileSync(a[st])), ib=PNG.sync.read(readFileSync(b[st]));
    if(ia.height!==ib.height){console.log(w,st,'height differs',ia.height,ib.height);continue}
    const n=pixelmatch(ia.data,ib.data,null,ia.width,ia.height,{threshold:0.1}); console.log(w,st,'diff px',n);}
}
browser.disconnect(); sa.close(); sb.close();
