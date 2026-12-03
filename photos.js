// Public, openly licensed photo search. No keys, Firebase writes or persisted results.
// Only public place names and short region hints are sent; never notes, trip IDs, coordinates or user data.
const LICENSES=new Set(["cc0","pdm","by","by-sa"]);
const clean=s=>String(s??"").normalize("NFKC").trim();
const canon=s=>clean(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
// Metadata is untrusted: strip markup without constructing an HTML document or fetching resources.
const htmlText=s=>String(s??"").replace(/<[^>]*>/g," ").replace(/&(?:amp|quot|apos|lt|gt|nbsp|#39);/g,m=>({"&amp;":"&","&quot;":'"',"&apos;":"'","&#39;":"'","&lt;":"<","&gt;":">","&nbsp;":" "})[m]||" ").replace(/\s+/g," ").trim().slice(0,240);
function https(value,hosts=null){
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||hosts&&!hosts(u.hostname))return "";return u.href}catch{return ""}
}
const mediaHost=h=>h==="upload.wikimedia.org"||h==="live.staticflickr.com"||/^(farm\d+|c\d+)\.staticflickr\.com$/.test(h);
const photoLink=h=>mediaHost(h)||h==="api.openverse.org";
const ccHost=h=>h==="creativecommons.org"||h==="www.creativecommons.org";
function licenseInfo(key,version,url){
 const k=clean(key).toLowerCase();if(!LICENSES.has(k))return null;
 const v=/^\d\.\d$/.test(version||"")?version:"";
 const href=https(url,ccHost);
 const expected=k==="cc0"?"/publicdomain/zero/":k==="pdm"?"/publicdomain/mark/":"/licenses/"+k+"/";
 if(!href||!new URL(href).pathname.startsWith(expected))return null;
 return {key:k,label:k==="cc0"?"CC0":k==="pdm"?"Public Domain Mark":"CC "+k.toUpperCase()+(v?" "+v:""),url:href};
}
function publicTerm(value,max=100){
 const t=clean(value);if(!t||t.length>max||/https?:|@|[\r\n]|^\s*[-+]?\d+(\.\d+)?\s*[,，]/i.test(t))return "";
 return t;
}
function plan(p){
 const names=[...new Set([publicTerm(p.nameJa),publicTerm(p.name)].filter(n=>{const k=canon(n);return /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(k)?k.length>=2:k.length>=4}))];
 if(!names.length)return null;
 // Never search by category alone or pass private notes or complete itinerary information.
 const region=publicTerm(p.region,80);
 const business=["식당","카페","바/이자카야","호텔/숙소","쇼핑"].includes(p.cat);
 const terms=names.map(n=>region&&!canon(n).includes(canon(region))?n+" "+region:n);
 return {key:JSON.stringify([names,region,business]),names,region,business,terms};
}
function containsName(hay,needle){
 const n=clean(needle).toLowerCase(),h=clean(hay).toLowerCase();
 if(/^[a-z0-9\s.'’-]+$/i.test(n)){const escaped=n.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,"\\$&");return new RegExp("(^|[^a-z0-9])"+escaped+"($|[^a-z0-9])","i").test(h)}
 return canon(h).includes(canon(n));
}
function score(candidate,query){
 // A title match is required. Tags and descriptions alone are not enough.
 if(!query.names.some(n=>containsName(candidate.title,n)))return 0;
 const regional=!!query.region&&containsName(candidate.context,query.region);
 // For businesses require a region match or a name that explicitly contains that region.
 // With no reliable geographic hint, prefer the existing icon over a wrong shop.
 if(query.business&&(!query.region||!regional&&!query.names.some(n=>containsName(n,query.region))))return 0;
 return 10+(regional?5:0)+(query.names.some(n=>canon(candidate.title)===canon(n))?3:0);
}
function openverseCandidate(r){
 if(r.mature||r.unstable__sensitivity?.sensitive===true)return null;
 const license=licenseInfo(r.license,r.license_version,r.license_url);
 const source=https(r.foreign_landing_url),author=clean(r.creator).slice(0,200);
 if(!license||!source||(["by","by-sa"].includes(license.key)&&!author))return null;
 const original=https(r.url,mediaHost);if(!original)return null;
 // Prefer a thumbnail supplied by the provider; don't fetch arbitrary third-party URLs.
 const candidateThumb=https(r.thumbnail,photoLink);
 const thumbnail=candidateThumb&&(new URL(candidateThumb).hostname!=="api.openverse.org"||/^\/v1\/images\/[a-f0-9-]+\/thumb\/?$/i.test(new URL(candidateThumb).pathname))?candidateThumb:"";
 const image=thumbnail||original;
 return {image,original,source,author,license,title:clean(r.title).slice(0,240),context:[r.title,...(Array.isArray(r.tags)?r.tags.map(t=>t?.name||""):[])].join(" ").slice(0,2000),provider:"Openverse"};
}
function commonsCandidate(p){
 const i=p.imageinfo?.[0],m=i?.extmetadata||{};if(!i||!["image/jpeg","image/png","image/webp","image/gif"].includes(i.mime))return null;
 const short=clean(m.LicenseShortName?.value).toLowerCase();
 const match=short.match(/^cc by(-sa)? (\d\.\d)$/);
 const key=match?(match[1]?"by-sa":"by"):short==="cc0"||short.startsWith("cc0 ")?"cc0":short==="public domain"?"pdm":"";
 const license=licenseInfo(key,match?.[2],m.LicenseUrl?.value);
 const source=https(i.descriptionurl,h=>h==="commons.wikimedia.org"),image=https(i.thumburl||i.url,mediaHost);
 const author=htmlText(m.Artist?.value),title=clean(p.title).replace(/^File:/i,"").replace(/\.[a-z0-9]+$/i,"");
 if(!image||!source||!license||(["by","by-sa"].includes(license.key)&&!author)||m.Restrictions?.value)return null;
 return {image,original:https(i.url,mediaHost)||image,source,author,license,title,context:[title,htmlText(m.ImageDescription?.value),htmlText(m.Categories?.value)].join(" "),provider:"Wikimedia Commons"};
}
const best=(rows,q)=>rows.filter(Boolean).map(r=>({r,s:score(r,q)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s)[0]?.r||null;
const cache=new Map(),queue=[],limits={openverse:{times:[],total:0,blocked:false,errors:0},commons:{times:[],total:0,blocked:false,errors:0}};
let active=0,globalBlocked=false,generation=0;
const MAX_ACTIVE=2,MAX_MINUTE=12,MAX_SESSION=80,MAX_CACHE=250;
async function request(provider,url){
 const l=limits[provider],now=Date.now();l.times=l.times.filter(t=>now-t<60000);
 if(globalBlocked||l.blocked||l.total>=MAX_SESSION||l.times.length>=MAX_MINUTE)return null;
 l.times.push(now);l.total++;
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),8000);
 try{
  const res=await fetch(url,{signal:c.signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"default"});
  if(res.status===429){globalBlocked=true;return null}
  if(res.status===401||res.status===403){l.blocked=true;return null}
  if(!res.ok)throw Error("HTTP "+res.status);
  const data=await res.json();l.errors=0;
  if(provider==="openverse"){
   for(const h of ["x-ratelimit-available-anon_burst","x-ratelimit-available-anon_sustained"]){const v=res.headers.get(h);if(v!==null&&Number(v)<=0)l.blocked=true}
  }
  if(data?.error){if(data.error.code==="ratelimited")globalBlocked=true;return null}
  return data;
 }catch{if(++l.errors>=2)l.blocked=true;return null}finally{clearTimeout(timer)}
}
async function search(q,token){
 // At most one search per provider for each unique place per page session.
 const term=q.terms[0];
 const ov=new URLSearchParams({q:term,license:"cc0,pdm,by,by-sa",category:"photograph",page_size:"8",mature:"false"});
 const o=await request("openverse","https://api.openverse.org/v1/images/?"+ov);
 if(token!==generation)return null;
 const found=best((Array.isArray(o?.results)?o.results:[]).map(openverseCandidate),q);if(found||globalBlocked)return found;
 const wm=new URLSearchParams({action:"query",generator:"search",gsrsearch:term+" filetype:bitmap",gsrnamespace:"6",gsrlimit:"8",prop:"imageinfo",iiprop:"url|mime|extmetadata",iiurlwidth:"320",iiextmetadatafilter:"Artist|LicenseShortName|LicenseUrl|ImageDescription|Categories|Restrictions",format:"json",formatversion:"2",origin:"*"});
 const c=await request("commons","https://commons.wikimedia.org/w/api.php?"+wm);
 if(token!==generation)return null;
 return best((Array.isArray(c?.query?.pages)?c.query.pages:[]).map(commonsCandidate),q);
}
function pump(){
 while(active<MAX_ACTIVE&&queue.length){
  const job=queue.shift();if(job.token!==generation){job.resolve(null);continue}
  active++;Promise.resolve().then(()=>globalBlocked?null:search(job.q,job.token)).then(job.resolve,()=>job.resolve(null)).finally(()=>{active--;pump()});
 }
}
export function lookupPhoto(p){
 const q=plan(p);if(!q)return Promise.resolve(null);
 if(cache.has(q.key))return cache.get(q.key);
 if(globalBlocked)return Promise.resolve(null);
 if(cache.size>=MAX_CACHE)return Promise.resolve(null);
 const result=new Promise(resolve=>{queue.push({q,resolve,token:generation});pump()});
 cache.set(q.key,result);return result;
}
export function resetPhotoSession(){
 // Clear place-name cache at sign-out. Rate counters are intentionally not reset.
 generation++;cache.clear();while(queue.length)queue.shift().resolve(null);
}
