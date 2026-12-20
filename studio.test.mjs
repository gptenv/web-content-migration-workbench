import test from 'node:test';
import assert from 'node:assert/strict';
import {review,pack,extractPage} from './core.mjs';
import {scan,validateScan} from './scan.mjs';
import worker from './worker.mjs';
const input={destination:'https://new.example/blog/',pages:[{url:'https://old.example/a',html:'<title>A</title><main><h1>Hello</h1><a href="/b#top">B</a><script>evil()</script></main>'},{url:'https://old.example/b',html:'<title>B</title><main>World</main>'}]};
test('extract, map and export',async()=>{const r=await review(input);assert.equal(r.links[0].replacement,'https://new.example/blog/b#top');assert.equal(r.pages[0].headings[0].text,'Hello');assert.ok(!r.pages[0].text.includes('evil'));assert.ok((await pack(input)).zipBase64)});
test('collision and unsafe destination',async()=>{const p=structuredClone(input);p.pages.forEach(x=>x.targetPath='same');assert.equal((await review(p)).issues[0].type,'target_collision');p.pages[0].targetPath='../outside';await assert.rejects(review(p));assert.throws(()=>extractPage({url:'file:///tmp/a',html:''}))});
test('scan requires authorization and rejects unsafe hosts',()=>{for(const url of ['https://127.0.0.1/','https://localhost/','https://a.internal/','http://public.org/','https://public.org/?token=x'])assert.throws(()=>validateScan({authorized:true,urls:[url]}));assert.throws(()=>validateScan({urls:['https://public.org/']}))});
test('robots disallow and redirects are respected',async()=>{const calls=[];const f=async url=>{calls.push(url);return url.endsWith('robots.txt')?new Response('User-agent: *\nDisallow: /private'):new Response('',{status:302,headers:{location:'https://other.org/'}})};const r=await scan({authorized:true,urls:['https://public.org/private','https://public.org/a']},6,f);assert.equal(r.errors.length,2);assert.equal(calls.length,2)});
test('paid endpoint challenges and free preview works',async()=>{const req=p=>new Request('https://example.org'+p,{method:'POST',body:JSON.stringify(input)});assert.equal((await worker.fetch(req('/v1/preview'))).status,200);const r=await worker.fetch(req('/v1/pack'));assert.equal(r.status,402);assert.equal((await r.json()).accepts[0].amount,'30000000')});

test('free media export rejects live URLs',async()=>{const r=await worker.fetch(new Request('https://example.org/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'export_evidence',arguments:{destination:'https://new.org/',authorized:true,urls:['https://public.org/']}}})}));assert.equal((await r.json()).result.isError,true)});
