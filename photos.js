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
 // Older Commons/Flickr metadata often uses an http Creative Commons license link.
 const href=https(String(url||"").replace(/^http:\/\/(?=(?:www\.)?creativecommons\.org\/)/i,"https://"),ccHost);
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
 const terms=[...new Set(names.flatMap(n=>region&&!canon(n).includes(canon(region))?[n+" "+region,n]:[n]))];
 return {key:JSON.stringify([names,region,business]),names,region,business,terms};
}
function containsName(hay,needle){
 const n=clean(needle).toLowerCase(),h=clean(hay).toLowerCase();
 if(/^[a-z0-9\s.'’-]+$/i.test(n)){const escaped=n.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,"\\$&");return new RegExp("(^|[^a-z0-9])"+escaped+"($|[^a-z0-9])","i").test(h)}
 return canon(h).includes(canon(n));
}
function score(candidate,query){
 // A title match is required. Tags and descriptions alone are not enough.
 if(!query.names.some(n=>containsName(candidate.title,n))&&!(!query.business&&query.names.some(n=>containsName(candidate.context,n))))return 0;
 const regional=!!query.region&&containsName(candidate.context,query.region);
 // For businesses require a region match or a name that explicitly contains that region.
 // With no reliable geographic hint, prefer the existing icon over a wrong shop.
 if(query.business&&(!query.region||!regional&&!query.names.some(n=>containsName(n,query.region))))return 0;
 return 10+(regional?5:0)+(query.names.some(n=>canon(candidate.title)===canon(n))?3:0);
}
function openverseCandidate(r){
 if(r.mature||r.unstable__sensitivity?.sensitive===true)return null;
 const license=licenseInfo(r.license,r.license_version,r.license_url);
 const source=https(String(r.foreign_landing_url||"").replace(/^http:\/\/(?=(?:www\.)?(?:flickr\.com|commons\.wikimedia\.org)\/)/i,"https://")),author=clean(r.creator).slice(0,200);
 if(!license||!source||(["by","by-sa"].includes(license.key)&&!author))return null;
 const original=https(String(r.url||"").replace(/^http:\/\//i,"https://"),mediaHost);if(!original)return null;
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
 const license=licenseInfo(key,match?.[2],m.LicenseUrl?.value||(key==="cc0"?"https://creativecommons.org/publicdomain/zero/1.0/":key==="pdm"?"https://creativecommons.org/publicdomain/mark/1.0/":""));
 const source=https(i.descriptionurl,h=>h==="commons.wikimedia.org"),image=https(i.thumburl||i.url,mediaHost);
 const author=htmlText(m.Artist?.value),title=clean(p.title).replace(/^File:/i,"").replace(/\.[a-z0-9]+$/i,"");
 if(!image||!source||!license||(["by","by-sa"].includes(license.key)&&!author)||m.Restrictions?.value)return null;
 return {image,original:https(i.url,mediaHost)||image,source,author,license,title,context:[title,htmlText(m.ImageDescription?.value),htmlText(m.Categories?.value)].join(" "),provider:"Wikimedia Commons"};
}
const best=(rows,q)=>rows.filter(Boolean).map(r=>({r,s:score(r,q)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s)[0]?.r||null;
const cache=new Map(),status=new Map(),queue=[];
const limits=Object.fromEntries(["openverse","commons","wiki"].map(k=>[k,{times:[],total:0,until:0,errors:0,reason:""}]));
let active=0,generation=0;
const MAX_ACTIVE=2,MAX_MINUTE=12,MAX_SESSION=80,MAX_CACHE=250;
const reasonText={limited:"요청 제한",error:"API 연결 실패",blocked:"API 접근 제한",empty:"적합한 공개 사진 없음"};
function available(provider){
 const l=limits[provider],now=Date.now();l.times=l.times.filter(t=>now-t<60000);
 if(l.total>=MAX_SESSION||l.times.length>=MAX_MINUTE){l.reason="limited";return false}
 if(l.until>now)return false;
 l.reason="";return true;
}
async function request(provider,url,trace){
 const l=limits[provider],now=Date.now();
 if(!available(provider)){trace.push(l.reason||"limited");return null}
 l.times.push(now);l.total++;
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),9000);
 try{
  const res=await fetch(url,{signal:c.signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"default"});
  if(res.status===429){const retry=Number(res.headers.get("Retry-After"));l.until=now+(Number.isFinite(retry)&&retry>0?Math.max(60,retry):60)*1000;l.reason="limited";trace.push("limited");return null}
  if(res.status===401||res.status===403){l.until=now+3600000;l.reason="blocked";trace.push("blocked");return null}
  if(!res.ok)throw Error("HTTP "+res.status);
  const data=await res.json();l.errors=0;
  if(provider==="openverse"){
   for(const h of ["x-ratelimit-available-anon_burst","x-ratelimit-available-anon_sustained"]){const v=res.headers.get(h);if(v!==null&&Number(v)<=0){l.until=now+60000;l.reason="limited"}}
  }
  if(data?.error){const limited=/ratelimit|maxlag/i.test(String(data.error.code));if(limited){l.until=now+60000;l.reason="limited"}trace.push(limited?"limited":"error");return null}
  return data;
 }catch{trace.push("error");if(++l.errors>=2){l.until=now+60000;l.reason="error"}return null}finally{clearTimeout(timer)}
}
function commonsParams(extra){return new URLSearchParams({action:"query",prop:"imageinfo",iiprop:"url|mime|extmetadata",iiurlwidth:"320",iiextmetadatafilter:"Artist|LicenseShortName|LicenseUrl|ImageDescription|Categories|Restrictions",format:"json",formatversion:"2",origin:"*",...extra})}
async function wikiPhoto(q,token,trace){
 // Exact article title lookup, not arbitrary search ranking. Wikipedia identifies the
 // representative file; Commons independently verifies its author and license.
 if(q.business)return null;
 const names=q.names.map(name=>({name,lang:/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(name)?"ja":/\p{Script=Hangul}/u.test(name)?"ko":"en"}));
 for(const {name,lang} of names.slice(0,2)){
  if(token!==generation)return null;
  const params=new URLSearchParams({action:"query",titles:name,prop:"pageimages",piprop:"name",pilicense:"free",redirects:"1",format:"json",formatversion:"2",origin:"*"});
  const data=await request("wiki","https://"+lang+".wikipedia.org/w/api.php?"+params,trace);
  const page=data?.query?.pages?.[0];
  if(!page||page.missing||page.ns!==0||!page.pageimage||typeof page.pageimage!=="string")continue;
  const exact=canon(page.title)===canon(name)||data.query?.redirects?.some(r=>canon(r.from)===canon(name)&&canon(r.to)===canon(page.title));
  if(!exact||token!==generation)continue;
  const file=await request("commons","https://commons.wikimedia.org/w/api.php?"+commonsParams({titles:"File:"+page.pageimage}),trace);
  const candidate=commonsCandidate(file?.query?.pages?.[0]||{});
  if(candidate)return candidate;
 }
 return null;
}
async function search(q,token,trace){
 const term=q.terms[0];
 const ov=new URLSearchParams({q:term,license:"cc0,pdm,by,by-sa",category:"photograph",page_size:"12"});
 const o=await request("openverse","https://api.openverse.org/v1/images/?"+ov,trace);
 if(token!==generation)return null;
 const found=best((Array.isArray(o?.results)?o.results:[]).map(openverseCandidate),q);
 if(found)return found;
 // For landmarks an exact Wikipedia article is much more reliable than a translated filename.
 const article=await wikiPhoto(q,token,trace);if(article||token!==generation)return article;
 // Try names alone as well as the more restrictive place + region query.
 const terms=[...new Set([term,q.names[0],q.names[1]])].filter(Boolean).slice(0,3);
 for(const t of terms){
  const c=await request("commons","https://commons.wikimedia.org/w/api.php?"+commonsParams({generator:"search",gsrsearch:t+" filetype:bitmap",gsrnamespace:"6",gsrlimit:"12"}),trace);
  if(token!==generation)return null;
  const candidate=best((Array.isArray(c?.query?.pages)?c.query.pages:[]).map(commonsCandidate),q);
  if(candidate)return candidate;
  if(!available("commons"))break;
 }
 return null;
}
function pump(){
 while(active<MAX_ACTIVE&&queue.length){
  const job=queue.shift();if(job.token!==generation){job.resolve(null);continue}
  active++;const trace=[];
  Promise.resolve().then(()=>search(job.q,job.token,trace)).catch(()=>{trace.push("error");return null}).then(result=>{
   if(job.token===generation)status.set(job.q.key,result?"found":trace.includes("limited")?"limited":trace.includes("blocked")?"blocked":trace.includes("error")?"error":"empty");
   job.resolve(result);
  }).finally(()=>{active--;pump()});
 }
}
export function photoStatus(p){
 const q=plan(p);if(!q)return "검색 가능한 장소명 없음";
 const value=status.get(q.key);return value==="found"?"사진 검색 완료":value==="pending"?"사진 검색 중…":reasonText[value]||"사진 미검색";
}
export function lookupPhoto(p,{retry=false}={}){
 const q=plan(p);if(!q)return Promise.resolve(null);
 const old=status.get(q.key);
 if(retry&&old&&old!=="pending"&&old!=="found"){cache.delete(q.key);status.delete(q.key)}
 if(cache.has(q.key))return cache.get(q.key);
 if(cache.size>=MAX_CACHE){status.set(q.key,"limited");return Promise.resolve(null)}
 status.set(q.key,"pending");
 const result=new Promise(resolve=>{queue.push({q,resolve,token:generation});pump()});
 cache.set(q.key,result);return result;
}
export function resetPhotoSession(){
 generation++;cache.clear();status.clear();while(queue.length)queue.shift().resolve(null);
}
