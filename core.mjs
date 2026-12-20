import {parse} from 'parse5';
import {zipSync,strToU8} from 'fflate';
import {scan,validateScan} from './scan.mjs';
import {buildVerifiedMediaCapsule} from './media-capsule.mjs';
import {bytesToBase64,decodeLoafVisualShards} from './binary-formats.mjs';

function address(value){
 if(typeof value!=='string'||value.length>2048)throw Error('A valid HTTP URL is required');
 let u;try{u=new URL(value)}catch{throw Error('A valid HTTP URL is required')}
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('Only credential-free HTTP URLs are supported');
 u.hash='';return u;
}
function linked(value,base){try{const u=new URL(value,base);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}}
const attr=(n,k)=>n.attrs?.find(a=>a.name===k)?.value||'';
const children=n=>n.childNodes||[];
function walk(n,fn){fn(n);for(const c of children(n))walk(c,fn)}
const ignored=new Set(['script','style','noscript','template','svg','nav','footer','header','form']);
function content(n){
 if(ignored.has(n.tagName))return '';
 if(n.nodeName==='#text')return n.value;
 return children(n).map(content).join(' ');
}
const clean=s=>s.replace(/\s+/g,' ').trim();
export function extractPage(page){
 const u=address(page?.url);
 if(typeof page.html!=='string'||new TextEncoder().encode(page.html).length>524288)throw Error('Each page needs HTML of at most 512 KiB');
 const doc=parse(page.html);let title='',description='',canonical=null,robots='',main=null,body=null;
 walk(doc,n=>{
  if(n.tagName==='title')title=clean(content(n));
  if(n.tagName==='meta'&&attr(n,'name').toLowerCase()==='description')description=attr(n,'content');
  if(n.tagName==='meta'&&attr(n,'name').toLowerCase()==='robots')robots=attr(n,'content');
  if(n.tagName==='link'&&attr(n,'rel').toLowerCase()==='canonical')canonical=linked(attr(n,'href'),u);
  if(n.tagName==='main'&&!main)main=n;
  if(n.tagName==='article'&&!main)main=n;
  if(n.tagName==='body')body=n;
 });
 const root=main||body||doc,headings=[],links=[],images=[];
 function visit(n){
  if(ignored.has(n.tagName))return;
  if(/^h[1-6]$/.test(n.tagName||'')&&headings.length<100)headings.push({level:Number(n.tagName[1]),text:clean(content(n)).slice(0,500)});
  if(n.tagName==='a'&&links.length<500){const href=linked(attr(n,'href'),u);if(attr(n,'href')&&href)links.push({url:href,text:clean(content(n)).slice(0,300)})}
  if(n.tagName==='img'&&images.length<200){const src=linked(attr(n,'src'),u);if(attr(n,'src')&&src)images.push({url:src,alt:attr(n,'alt').slice(0,500)})}
  for(const c of children(n))visit(c);
 }
 visit(root);
 return {url:u.href,title:title.slice(0,500),description:description.slice(0,1000),canonical,noindex:/\bnoindex\b/i.test(robots),headings,links,images,text:clean(content(root)).slice(0,60000)};
}
export function plan(pages,destination){
 const dest=address(destination);
 if(dest.protocol!=='https:'||dest.search)throw Error('Destination must be an HTTPS base URL without a query');
 if(!dest.pathname.endsWith('/'))dest.pathname+='/';
 const sources=new Map(),targets=new Map(),redirects=[],issues=[];
 for(const page of pages){
  const src=address(page.url);
  if(sources.has(src.href))throw Error('Duplicate source URL');
  const path=page.targetPath??src.pathname.replace(/^\/+/, '')+src.search;
  if(typeof path!=='string'||path.length>2048||/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(path)||path.includes('\\'))throw Error('targetPath must be relative');
  const target=new URL(path,dest);
  if(target.origin!==dest.origin||!target.pathname.startsWith(dest.pathname)||target.hash)throw Error('Target must remain under destination base');
  sources.set(src.href,target.href);
  if(targets.has(target.href))issues.push({type:'target_collision',target:target.href,sources:[targets.get(target.href),src.href]});
  else targets.set(target.href,src.href);
  redirects.push({from:src.href,to:target.href,status:301});
 }
 return {sources,redirects,issues};
}
export async function review(input,limit=12,fetcher=fetch){
 if(!input||typeof input!=='object')throw Error('Request object required');
 if(input.pages&&input.urls)throw Error('Choose supplied pages or URLs');
 let pages=input.pages,scanErrors=[];
 if(input.urls){validateScan(input,Math.min(limit,6));const result=await scan(input,Math.min(limit,6),fetcher);pages=result.pages;scanErrors=result.errors}
 if(!Array.isArray(pages)||!pages.length||pages.length>limit)throw Error('Provide 1 to '+limit+' pages');
 const extracted=pages.map(extractPage),mapping=plan(pages,input.destination),linkReview=[];
 for(const page of extracted){
  if(!page.title)mapping.issues.push({type:'missing_title',url:page.url});
  if(page.noindex)mapping.issues.push({type:'noindex',url:page.url});
  for(const link of page.links){
   const u=address(link.url),fragment=new URL(link.url).hash,known=mapping.sources.get(u.href);
   const same=u.origin===new URL(page.url).origin;
   linkReview.push({page:page.url,url:link.url,classification:known?'mapped':same?'unmapped_internal':'external',replacement:known?known+fragment:null});
  }
 }
 return {schema:'web-content-migration-v1',pages:extracted,redirects:mapping.redirects,issues:mapping.issues,links:linkReview,scanErrors};
}
function csv(rows,keys){
 const esc=v=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
 return [keys.map(esc).join(','),...rows.map(r=>keys.map(k=>esc(r[k])).join(','))].join('\r\n');
}
export async function pack(input,paid=false,limit=12){
 if(!paid&&input?.urls)throw Error('Live scans require paid access');
 const report=await review(input,limit);
 const files={'report.json':strToU8(JSON.stringify(report,null,2)),'redirects.csv':strToU8(csv(report.redirects,['from','to','status'])),'links.csv':strToU8(csv(report.links,['page','url','classification','replacement']))};
 return {report,zipBase64:bytesToBase64(zipSync(files))};
}
export async function exportEvidence(input){
 if(input?.urls)throw Error('Live scans require paid access');
 const report=await review(input,3);
 return buildVerifiedMediaCapsule({title:'Migration review',format:input.format||'pngspeak',files:[{path:'report.json',dataBase64:bytesToBase64(strToU8(JSON.stringify(report)))}]});
}
export async function verifyCarrier(input){return decodeLoafVisualShards((input.shards||[]).map(dataBase64=>({dataBase64})),input.format)}
