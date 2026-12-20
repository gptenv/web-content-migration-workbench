import {pack} from '../core.mjs';
const el=id=>document.getElementById(id);
el('input').value=JSON.stringify({destination:'https://new.example/blog/',pages:[{url:'https://old.example/guide',html:'<title>Guide</title><main><h1>Guide</h1><a href="/faq">FAQ</a></main>'},{url:'https://old.example/faq',html:'<title>FAQ</title><main><h1>FAQ</h1></main>'}]},null,2);
let result;
el('preview').onclick=async()=>{try{const input=JSON.parse(el('input').value);if(input.urls)throw Error('Live scans require the paid API');result=await pack(input,false,3);el('output').textContent=JSON.stringify(result.report,null,2);el('download').disabled=false}catch(e){el('output').textContent=e.message;el('download').disabled=true}};
el('download').onclick=()=>{const bytes=Uint8Array.from(atob(result.zipBase64),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));const a=document.createElement('a');a.href=url;a.download='migration-review.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
