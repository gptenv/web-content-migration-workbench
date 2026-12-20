import robotsParser from 'robots-parser';
const agent='WebContentMigrationWorkbench/1.0';
export function publicUrl(value){
 let u;try{u=new URL(value)}catch{throw Error('Invalid public URL')}
 const h=u.hostname.toLowerCase();
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||!h.includes('.')||h.includes(':')||/^\d+(?:\.\d+)*$/.test(h)||/(^|\.)(localhost|local|internal|test|invalid|example)$/.test(h))throw Error('Use a public HTTPS hostname without credentials, query or fragment');
 return u.href;
}
export function validateScan(input,limit=6){
 if(input?.authorized!==true)throw Error('Confirm permission to scan these public pages');
 if(!Array.isArray(input.urls)||!input.urls.length||input.urls.length>limit)throw Error('URL limit exceeded');
 const urls=[...new Set(input.urls.map(publicUrl))];
 if(new Set(urls.map(u=>new URL(u).origin)).size!==1)throw Error('Scan one origin per batch');
 return urls;
}
async function limited(r,max){
 if(!r.body)return '';const reader=r.body.getReader(),chunks=[];let n=0;
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('Response exceeds size limit')}chunks.push(value)}
 const out=new Uint8Array(n);let i=0;for(const c of chunks){out.set(c,i);i+=c.length}return new TextDecoder().decode(out);
}
export async function scan(input,limit=6,fetcher=fetch){
 const urls=validateScan(input,limit),origin=new URL(urls[0]).origin,robots=origin+'/robots.txt';
 const get=url=>fetcher(url,{redirect:'manual',headers:{'User-Agent':agent,Accept:'text/html,text/plain;q=0.9'},signal:AbortSignal.timeout(8000)});
 let allowed=()=>false;
 try{const r=await get(robots);if(r.status===404||r.status===410)allowed=()=>true;
 else if(r.ok){const rules=robotsParser(robots,await limited(r,65536));allowed=u=>rules.isAllowed(u,agent)!==false}}catch{}
 const pages=[],errors=[];
 for(const url of urls){
  try{if(!allowed(url))throw Error('robots.txt unavailable or disallows page');
   const r=await get(url);if(!r.ok)throw Error('HTTP '+r.status);
   if(!r.headers.get('content-type')?.toLowerCase().includes('text/html'))throw Error('Expected text/html');
   pages.push({url,html:await limited(r,524288)});
  }catch(e){errors.push({url,error:e.message})}
 }
 return {pages,errors};
}
