import { drawMap as drawGoogleMap, clearMap, findPlaces, resetSearch, drawRoutes, setMarkerHandler, searchUIKit, showGoogleDetails, resetAutoSearch, setRouteHandler, focusMap, fitMap, setFollow, resizeMap, cancelFocusPan } from "./maps.js?v=0.8.5";
import { lookupPhoto, photoStatus, resetPhotoSession } from "./photos.js?v=0.8.5";
const $=id=>document.getElementById(id);
const KEY="trip-planner-v1";
const id=()=>crypto.randomUUID();
const day=()=>({date:"",title:"새 일정",stops:[]});
const blank=()=>({version:1,title:"새 여행",days:[day()],places:{}});
const modes={walking:"도보",transit:"대중교통",driving:"차량"};
const str=(v,max=300)=>String(v??"").slice(0,max);
const point=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
function photoURL(value){
 const raw=String(value??"").trim();if(!raw||raw.length>2000)return "";
 try{const u=new URL(raw);if(u.protocol!=="https:"||u.username||u.password)return "";
 // Do not allow a Maps/Places API photo URL or an obvious API key in a saved image link.
 if(["maps.googleapis.com","places.googleapis.com","maps.google.com"].includes(u.hostname.toLowerCase())||/AIza[0-9A-Za-z_-]{35}/.test(raw)||[...u.searchParams.keys()].some(k=>/^(key|api[_-]?key|access[_-]?token)$/i.test(k)))return "";
 return u.href}catch{return ""}
}
function departureValue(v){const s=String(v??"").trim();return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s))?s:""}
function normalize(raw){
 if(!raw||!Array.isArray(raw.days)||!raw.days.length||!raw.places||typeof raw.places!=="object")throw Error("지원하지 않는 백업 형식");
 const out={version:1,title:str(raw.title||"불러온 여행",100),days:[],places:{}}, keys=new Map();
 for(const [key,p] of Object.entries(raw.places)){
  if(!p||typeof p.name!=="string"||!p.name.trim())throw Error("잘못된 장소");
  const pid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)?key:id();keys.set(key,pid);out.places[pid]={id:pid,name:str(p.name,160),nameJa:str(p.nameJa,160),photoUrl:photoURL(p.photoUrl),q:str(p.q||p.name,2000),region:str(p.region,500),cat:str(p.cat,40),url:str(p.url,2000),note:str(p.note),placeId:str(p.placeId,300),lat:point(p)?p.lat:null,lon:point(p)?p.lon:null};
 }
 for(const d of raw.days){
  if(!d||!Array.isArray(d.stops))throw Error("잘못된 날짜");
  out.days.push({date:str(d.date,50),title:str(d.title,100),stops:d.stops.map(s=>{
   if(!s||!keys.has(s.pid))throw Error("장소 참조 오류");
   return {uid:typeof s.uid==="string"&&s.uid.length<100?s.uid:id(),pid:keys.get(s.pid),time:str(s.time,5),mode:Object.hasOwn(modes,s.mode)?s.mode:"walking",done:!!s.done,note:str(s.note),departureAt:departureValue(s.departureAt)};
  })});
 }
 return out;
}
// Editor is an in-memory draft. Firestore persistence is managed by cloud.js.
let state=blank(),active=0,onEdit=()=>{},selectedPlaceId="",editingPlaceId="",editingStop=null,editing=false,categoryFilter="전체";
let focused=-1,followMap=true,collapseDone=false,routeInfo=new Map(),rowNodes=new Map(),scrollFrame=0,dragIndex=-1,activeScope="",lastRouteSignature="";
const categories=["호텔/숙소","식당","카페","쇼핑","관광","바/이자카야","교통","기타"];
function category(p){
 const c=String(p.cat||"").trim().toLowerCase();
 if(categories.includes(p.cat))return p.cat;
 if(/호텔|숙소|hotel|accommodation|lodging/.test(c))return "호텔/숙소";
 if(/카페|디저트|cafe|café|dessert|coffee/.test(c))return "카페";
 if(/이자카야|술집|주점|^바$|^bar$|pub|izakaya/.test(c))return "바/이자카야";
 if(/식당|음식|맛집|레스토랑|restaurant|food|dining/.test(c))return "식당";
 if(/쇼핑|마트|백화점|shopping|shop|mall/.test(c))return "쇼핑";
 if(/교통|공항|역|transport|airport|station/.test(c))return "교통";
 if(/관광|명소|공원|일루미네이션|sight|attraction|tour|park/.test(c))return "관광";
 return "기타";
}
function closePlaceForm(){
 const panel=$("place-form-panel");if(panel.open)panel.close();
 editingPlaceId="";editingStop=null;selectedPlaceId="";resetAutoSearch();$("show-google-detail").hidden=true;$("copy-place-link").hidden=true;$("place-form").reset();$("manual-coordinates").open=false;$("stop-fields").hidden=true;$("photo-preview").replaceChildren();resetSearch();$("place-submit").textContent="장소 등록";
}
function resetEditorView(){
 resetScheduleScroll(true);
 editing=false;categoryFilter="전체";focused=-1;collapseDone=false;routeInfo.clear();activeScope="";lastRouteSignature="";$("place-filter").value="";
 closePlaceForm();
}
export function parseDraft(value){return normalize(value)}

const current=()=>state.days[active];
function save(){onEdit()}
export function setEditHandler(fn){onEdit=fn}
export function loadDraft(value,preserveDay=false){const oldDay=active;routeInfo.clear();state=normalize(value);active=preserveDay?Math.min(oldDay,state.days.length-1):0;if(!preserveDay){resetEditorView();clearMap()}else closePlaceForm();render()}
export function getDraft(){return normalize(state)}
export function blankTrip(){return blank()}
export function readLegacy(){const raw=localStorage.getItem(KEY);return raw?normalize(JSON.parse(raw)):null}
export function clearDraft(){resetPhotoSession();photoPending.clear();failedPhotoUrls.clear();state=blank();active=0;selectedPlaceId="";resetEditorView();$("place-form").reset();clearMap();render()}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn,disabled=false){const b=el("button",text);b.type="button";b.disabled=disabled;b.onclick=fn;return b}
function link(text,url){const a=el("a",text);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a}
// Google Maps URLs should describe a named place even when imported coordinates exist.
// Coordinates remain available to the embedded map; Place ID disambiguates the external query.
function namedText(v){const x=String(v??"").trim();return x&&!/^https?:\/\//i.test(x)&&!/^\s*[+-]?\d+(?:\.\d+)?\s*[,，]\s*[+-]?\d+(?:\.\d+)?\s*$/.test(x)?x:""}
function query(p){
 const ja=namedText(p.nameJa),ko=namedText(p.name),region=namedText(p.region),saved=namedText(p.q);
 if(ja){if(region)return textQuery(ja,region);if(saved&&saved!==ko&&saved!==ja)return textQuery(ja,saved);return ja}
 if(ko){if(region)return textQuery(ko,region);if(saved&&saved!==ko)return textQuery(ko,saved);return ko}
 return saved||region||(point(p)?p.lat+","+p.lon:String(p.name||""))
}
function search(p){const params=new URLSearchParams({api:"1",query:query(p)});if(p.placeId)params.set("query_place_id",p.placeId);return "https://www.google.com/maps/search/?"+params}
function directions(p,mode="walking"){const params=new URLSearchParams({api:"1",destination:query(p),travelmode:Object.hasOwn(modes,mode)?mode:"walking"});if(p.placeId)params.set("destination_place_id",p.placeId);return "https://www.google.com/maps/dir/?"+params}
function navLink(p,mode,label="길찾기"){const a=link(label,directions(p,mode));a.className="nav-link";return a}
const categorySymbols={"호텔/숙소":"▣","식당":"♨","카페":"☕","쇼핑":"◇","관광":"◎","바/이자카야":"♧","교통":"↔","기타":"•"};
// Search only after a card actually becomes visible, including when tabs are switched.
const photoPending=new Map(),failedPhotoUrls=new Set();
let photoFrame=0;
function showPhotoCredit(credit,r){
 if(!credit||!r)return;
 const source=link(r.title||"원본 사진",r.source),license=link(r.license.label,r.license.url);
 source.className="photo-source-link";license.className="photo-source-link";
 credit.replaceChildren(el("span",(r.author?r.author+" · ":"")+"사진: "),source,el("span"," · "),license,el("span"," · "+r.provider));
 credit.hidden=false;
}
function showPhotoFailure(box,entry,message){
 if(!box.isConnected||!entry.credit)return;
 const credit=entry.credit,retry=button("다시 검색",()=>{if(!box.isConnected)return;credit.textContent="사진 검색 중…";searchCardPhoto(box,entry,true)});
 retry.className="photo-retry";credit.replaceChildren(el("span",message+" · "),retry);credit.hidden=false;
}
function mountPhoto(box,fallback,url,preview=false,previewStatus=null,credit=null,result=null,entry=null){
 if(result&&failedPhotoUrls.has(url)){
  if(result.original&&result.original!==url&&!failedPhotoUrls.has(result.original)){mountPhoto(box,fallback,result.original,preview,previewStatus,credit,result,entry);return}
  if(entry)showPhotoFailure(box,entry,"이미지 파일 로딩 실패");return;
 }
 const img=el("img");img.alt="";img.loading=preview?"eager":"lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.style.opacity="0";
 img.onload=()=>{if(!box.isConnected&&!preview)return;img.style.opacity="1";fallback.hidden=true;if(result)showPhotoCredit(credit,result);if(previewStatus)previewStatus.textContent="사진 표시 확인 완료"};
 img.onerror=()=>{img.remove();fallback.hidden=false;if(result){failedPhotoUrls.add(url);if(result.original&&result.original!==url&&!failedPhotoUrls.has(result.original)){mountPhoto(box,fallback,result.original,preview,previewStatus,credit,result,entry);return}if(entry)showPhotoFailure(box,entry,"이미지 파일 로딩 실패")}else if(credit)credit.hidden=true;if(previewStatus)previewStatus.textContent="사진을 표시할 수 없습니다. 직접 이미지 링크인지 확인하세요."};
 box.append(img);img.src=url;
}
function searchCardPhoto(box,entry,retry=false){
 lookupPhoto(entry.p,{retry}).then(result=>{
  if(!box.isConnected||$("planner").hidden)return;
  if(result){if(retry){failedPhotoUrls.delete(result.image);failedPhotoUrls.delete(result.original)}mountPhoto(box,entry.fallback,result.image,false,null,entry.credit,result,entry);return}
  showPhotoFailure(box,entry,photoStatus(entry.p));
 },()=>showPhotoFailure(box,entry,"사진 검색 실패"));
}
function scanVisiblePhotos(){
 photoFrame=0;
 if(document.hidden||$("planner").hidden||$("trip-editor").hidden)return;
 const tabTop=$("app-tabs").getBoundingClientRect().top,viewportBottom=Math.min(window.innerHeight,tabTop>0?tabTop:window.innerHeight);
 const stickyBottom=phoneMap()?$("map-pane").getBoundingClientRect().bottom:0;
 for(const [box,entry] of photoPending){
  if(!box.isConnected){photoPending.delete(box);continue}
  if(!box.getClientRects().length||box.closest("[hidden]"))continue;
  const r=box.getBoundingClientRect(),top=box.closest("#schedule-pane")?Math.max(0,stickyBottom):0;
  if(r.bottom<=top||r.top>=viewportBottom||r.right<=0||r.left>=window.innerWidth)continue;
  photoPending.delete(box);
  searchCardPhoto(box,entry);
 }
}
export function refreshVisiblePhotos(){if(!photoFrame)photoFrame=requestAnimationFrame(scanVisiblePhotos)}
if(typeof ResizeObserver==="function"){const photoLayoutObserver=new ResizeObserver(refreshVisiblePhotos);photoLayoutObserver.observe($("schedule-pane"));photoLayoutObserver.observe($("places-pane"));photoLayoutObserver.observe($("map-pane"))}
function photoThumb(p,preview=false,previewStatus=null,credit=null){
 const box=el("span",undefined,preview?"photo-thumb preview-thumb":"photo-thumb"),fallback=el("span",categorySymbols[category(p)]||"•","photo-fallback");
 fallback.setAttribute("aria-hidden","true");box.append(fallback);
 const url=photoURL(p.photoUrl);
 if(url)mountPhoto(box,fallback,url,preview,previewStatus);
 else if(!preview){photoPending.set(box,{p:{name:p.name,nameJa:p.nameJa,region:p.region,cat:category(p)},fallback,credit});refreshVisiblePhotos()}
 return box
}
function placeButton(p,credit=null){
 const b=link("",search(p));b.className="place-card-button";b.setAttribute("aria-label",p.name+" Google 지도에서 열기");
 const names=el("span",undefined,"place-names");names.append(el("strong",p.name));if(p.nameJa){const ja=el("span",p.nameJa,"place-ja");ja.lang="ja";names.append(ja)}
 b.append(photoThumb(p,false,null,credit),names,el("span","↗","place-chevron"));return b
}
function photoCredit(){const node=el("p",undefined,"photo-credit");node.hidden=true;return node}
function editPlaceButton(p,s){const b=button("편집",()=>openPlaceForm(p,s));b.setAttribute("aria-label",p.name+" 편집");b.className="edit-place";return b}
function fmtTime(ms){return Number.isFinite(ms)?(ms===0?"0분":Math.max(1,Math.round(ms/60000))+"분"):"시간 미제공"}
function fmtDistance(n){return Number.isFinite(n)?(n>=1000?(n/1000).toFixed(1)+"km":Math.round(n)+"m"):""}
function transitGlyph(kind){return {walk:"도보",subway:"지하철",rail:"철도",bus:"버스",car:"차량",transit:"대중교통"}[kind]||"이동"}
function renderRouteCards(){
 const stops=current().stops;let total=0,distance=0,known=0,knownDistance=0,expected=Math.max(0,stops.length-1);
 for(let i=1;i<stops.length;i++){
  const r=routeInfo.get(stops[i].uid),container=rowNodes.get(i)?.transport;
  if(r?.ok){if(Number.isFinite(r.duration)){known++;total+=r.duration}if(Number.isFinite(r.distance)){knownDistance++;distance+=r.distance}}
  if(!container)continue;
  const wasOpen=container.querySelector("details")?.open||false;container.replaceChildren();
  if(!r?.ok){container.append(el("span",r?"경로 미확인 · 지도에서 재시도":(modes[stops[i].mode]||"도보")+" · 경로 미조회","muted"));continue}
  const detail=el("details",undefined,"transport-details");detail.open=wasOpen;
  const summary=el("summary",undefined,"transport-summary");summary.append(el("strong",(modes[stops[i].mode]||"이동")+" "+fmtTime(r.duration)),el("span",[fmtDistance(r.distance),r.transfers!==null?r.transfers===0?"직통":"환승 "+r.transfers+"회":""].filter(Boolean).join(" · "),"muted"));
  const chips=el("div",undefined,"transport-chips");
  for(const g of r.groups||[]){const chip=el("span",(g.line?g.type+" "+g.line:transitGlyph(g.kind))+(Number.isFinite(g.duration)?" "+fmtTime(g.duration):""),"transport-chip");chip.style.borderColor=g.color;chips.append(chip)}
  if(chips.childNodes.length)summary.append(chips);detail.append(summary);
  let priorArrival=null,walkingAfter=0,walkingKnown=true;
  for(const g of r.groups||[]){
   const ride=["bus","subway","rail","transit"].includes(g.kind);
   if(ride&&Number.isFinite(priorArrival)&&Number.isFinite(g.departure)&&walkingKnown){const wait=g.departure-priorArrival-walkingAfter;if(wait>60000)detail.append(el("p","환승 대기 추정 "+fmtTime(wait),"muted"))}
   const row=el("div",undefined,"transport-step");row.style.borderLeftColor=g.color;row.append(el("strong",g.type+(g.line?" · "+g.line:"")+" · "+fmtTime(g.duration)));
   if(g.from||g.to)row.append(el("span",[g.from,g.to].filter(Boolean).join(" → "),"muted"));if(g.headsign)row.append(el("span",g.headsign+" 방면","muted"));if(Number.isFinite(g.distance))row.append(el("span",fmtDistance(g.distance),"muted"));detail.append(row);
   if(ride){priorArrival=g.arrival;walkingAfter=0;walkingKnown=true}else if(g.kind==="walk"){if(Number.isFinite(g.duration))walkingAfter+=g.duration;else walkingKnown=false}
  }
  if(r.fare)detail.append(el("p","예상 교통비 "+r.fare,"muted"));
  if(r.warnings?.length)for(const w of r.warnings)summary.append(el("span",w,"route-warning"));
  const providers=new Map((r.attributions||[]).filter(a=>a.name).map(a=>[a.name,a.url]));for(const [name,url] of providers){try{const u=new URL(url);if(u.protocol==="https:"){detail.append(link(name,u.href));continue}}catch{}detail.append(el("small",name,"muted"))}
  detail.append(el("p","Google Maps · "+(r.departureAt?"설정한 출발 시각":"조회 시각")+" 기준 · 실제 이동 전 길찾기 확인","muted"));container.append(detail);
  summary.addEventListener("click",()=>selectStop(i,false));
 }
 $("travel-summary").textContent=known?"이동 "+fmtTime(total)+(knownDistance?" · "+fmtDistance(distance):"")+" ("+known+"/"+expected+"구간 조회"+(knownDistance!==known?" · 거리 일부":"")+") · Google Maps":"";
}
// One native document scroller; the map sticks in CSS, not by changing header height.
const phoneMap=()=>typeof window.matchMedia==="function"&&window.matchMedia("(max-width:700px) and (min-height:480px)").matches&&!$("map-pane").hidden&&!$("planner").hidden&&!$("trip-editor").hidden;
let explicitFocusUntil=0;
function reducedMotion(){return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches||false}
export function resetScheduleScroll(toTop=false){explicitFocusUntil=0;cancelFocusPan();if(toTop)window.scrollTo({top:0,behavior:"instant"})}
function scrollToStop(index,row){
 const first=index===rowNodes.keys().next().value;
 const behavior=reducedMotion()?"instant":"smooth";
 if(first){window.scrollTo({top:0,behavior});return}
 if(phoneMap()){
  const mapPanel=$("map-pane"),rect=mapPanel.getBoundingClientRect();
  const stickyTop=parseFloat(window.getComputedStyle(mapPanel).top)||0;
  window.scrollTo({top:Math.max(0,window.scrollY+row.getBoundingClientRect().top-rect.height-stickyTop-8),behavior});
 }else row.scrollIntoView({block:"nearest",behavior});
}
function selectStop(index,scroll=false){
 if(index<0||index>=current().stops.length)return;
 if(scroll&&!rowNodes.has(index)&&collapseDone){collapseDone=false;render()}
 focused=index;for(const [i,entry] of rowNodes)entry.row.classList.toggle("focused-stop",i===index);
 focusMap(index,true,scroll);
 if(scroll){const row=rowNodes.get(index)?.row;if(row){explicitFocusUntil=Date.now()+1000;scrollToStop(index,row)}}
}
function visibleScheduleBounds(){
 const panel=$("schedule-pane").getBoundingClientRect(),mapBounds=$("map-pane").getBoundingClientRect();
 const nav=$("app-tabs").getBoundingClientRect();
 const bottom=Math.min(window.innerHeight,nav.top>0?nav.top:window.innerHeight,panel.bottom);
 const top=Math.max(0,panel.top,phoneMap()?mapBounds.bottom:0);
 return {top,bottom};
}
function updateScrollFocus(){
 scrollFrame=0;if($("map-pane").hidden||$("schedule-pane").hidden||$("planner").hidden||$("trip-editor").hidden||Date.now()<explicitFocusUntil)return;
 const {top,bottom}=visibleScheduleBounds();if(bottom<=top)return;
 const anchor=top+Math.min(100,(bottom-top)*.33);
 let best=-1,score=Infinity;
 for(const [i,entry] of rowNodes){const r=entry.row.getBoundingClientRect();if(r.bottom<=top||r.top>=bottom)continue;const d=anchor>=r.top&&anchor<=r.bottom?0:Math.min(Math.abs(r.top-anchor),Math.abs(r.bottom-anchor));if(d<score){score=d;best=i}}
 // At the bottom of a genuinely scrolling itinerary, let the last visible stop become active.
 const root=document.scrollingElement;
 if(root&&root.scrollHeight-window.innerHeight>8&&window.scrollY>8&&root.scrollHeight-window.innerHeight-window.scrollY<=3){
  const last=[...rowNodes.entries()].at(-1);if(last){const r=last[1].row.getBoundingClientRect();if(r.bottom>top&&r.top<bottom)best=last[0]}
 }
 if(best>=0&&best!==focused)selectStop(best)
}
function requestScrollFocus(){if(!scrollFrame)scrollFrame=requestAnimationFrame(updateScrollFocus)}
function routeIdentity(stops){return JSON.stringify([active,current().date,stops.map(s=>{const p=state.places[s.pid];return [s.uid,s.pid,p?.lat,p?.lon,p?.placeId,s.mode,s.departureAt||""]})])}
function render(){
 const scrollTop=window.scrollY;
 $("trip").value=state.title;$("date").value=current().date;$("day-title").value=current().title;
 $("days").replaceChildren(...state.days.map((d,i)=>{const b=button(d.date||"DAY "+(i+1),()=>{if(active!==i){resetScheduleScroll(true);active=i;focused=-1;routeInfo.clear();render()}});b.className=i===active?"active":"";return b}));
 $("delete-day").disabled=state.days.length===1;
 $("schedule-edit").hidden=!editing;$("edit-schedule").textContent=editing?"완료":"일정 관리";$("edit-schedule").setAttribute("aria-pressed",String(editing));
 $("collapse-completed").textContent=collapseDone?"완료 펼치기":"완료 접기";$("collapse-completed").setAttribute("aria-pressed",String(collapseDone));
 const stops=current().stops,scope=active+"|"+current().date,signature=routeIdentity(stops);
 if(activeScope!==scope){focused=-1;routeInfo.clear();activeScope=scope}
 if(lastRouteSignature!==signature){routeInfo.clear();lastRouteSignature=signature}
 const nextIndex=stops.findIndex(s=>!s.done),complete=stops.filter(s=>s.done).length;
 if(focused<0||focused>=stops.length||collapseDone&&stops[focused]?.done)focused=nextIndex>=0?nextIndex:stops.length?0:-1;
 $("day-summary").textContent=(current().title||"DAY "+(active+1))+" · "+stops.length+"곳 · "+complete+"곳 완료";
 $("schedule-title").textContent=(current().date||"DAY "+(active+1))+" 일정";
 const next=$("next-stop");next.replaceChildren();next.hidden=nextIndex<0;
 if(nextIndex>=0){const n=stops[nextIndex],p=state.places[n.pid];next.append(el("span","다음 방문 · "+(n.time||"시간 미정")+" "+p.name),navLink(p,n.mode,"길찾기"))}
 $("stops").replaceChildren();rowNodes.clear();
 if(!stops.length)$("stops").append(el("p","보관함에서 장소를 추가하세요.","empty"));
 if(collapseDone&&complete&&!editing)$("stops").append(el("p","완료 "+complete+"곳 접힘 · 원래 방문 순서 유지","muted"));
 function move(from,to){if(from===to||from<0||to<0||from>=stops.length||to>=stops.length)return;const [s]=stops.splice(from,1);stops.splice(to,0,s);focused=to;save();render()}
 stops.forEach((s,i)=>{
  if(collapseDone&&s.done&&!editing)return;
  const p=state.places[s.pid],row=el("div",undefined,"item stop-card"+(i===focused?" focused-stop":"")),head=el("div",undefined,"item-title"+(s.done?" done":"")),done=el("input"),transport=el("div",undefined,"transport-card");
  row.dataset.stopIndex=String(i);rowNodes.set(i,{row,transport});
  done.type="checkbox";done.checked=s.done;done.setAttribute("aria-label",p.name+" 방문 완료");done.onchange=()=>{s.done=done.checked;save();render()};
  const credit=photoCredit();head.append(el("span",i+1,"number"),placeButton(p,credit),done);
  const meta=el("div",undefined,"stop-meta");meta.append(el("span",s.time||"시간 미정"),el("span",category(p)),el("span",modes[s.mode]||"도보"));row.append(head,meta,credit);
  if(s.note)row.append(el("p",s.note,"stop-note"));
  const actions=el("div",undefined,"actions stop-actions");actions.append(navLink(p,s.mode),editPlaceButton(p,s));
  if(editing){
   const drag=button("↕ 순서",()=>{});drag.draggable=true;drag.setAttribute("aria-label","드래그하여 순서 변경");
   drag.ondragstart=e=>{dragIndex=i;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(i))};drag.ondragend=()=>{dragIndex=-1};
   drag.classList.add("drag-handle");let pointerTarget=-1;drag.onpointerdown=e=>{if(e.pointerType!=="touch"&&e.pointerType!=="pen")return;dragIndex=i;pointerTarget=i;drag.setPointerCapture(e.pointerId);row.classList.add("dragging-stop")};drag.onpointermove=e=>{if(dragIndex!==i||!drag.hasPointerCapture(e.pointerId))return;const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-stop-index]");if(hit){pointerTarget=Number(hit.dataset.stopIndex);for(const [j,entry] of rowNodes)entry.row.classList.toggle("drop-target",j===pointerTarget&&j!==i)}};const clearDrag=()=>{dragIndex=-1;for(const entry of rowNodes.values()){entry.row.classList.remove("dragging-stop","drop-target")}};drag.onpointerup=e=>{if(!drag.hasPointerCapture(e.pointerId))return;drag.releasePointerCapture(e.pointerId);const to=pointerTarget;clearDrag();move(i,to)};drag.onpointercancel=clearDrag;drag.onlostpointercapture=clearDrag;
   row.ondragover=e=>{if(dragIndex>=0)e.preventDefault()};row.ondrop=e=>{e.preventDefault();const from=dragIndex;dragIndex=-1;move(from,i)};
   actions.append(drag,button("↑",()=>move(i,i-1),i===0),button("↓",()=>move(i,i+1),i===stops.length-1),button("삭제",()=>{stops.splice(i,1);save();render()}));
  }
  row.append(actions);if(i>0)$("stops").append(transport);$("stops").append(row);
 });
 $("route").disabled=nextIndex<0;
 renderRouteCards();renderPlaces();drawMap();if(Math.abs(window.scrollY-scrollTop)>1)window.scrollTo({top:scrollTop,behavior:"instant"});focusMap(focused,false)
}
function textQuery(name,region){const n=name.trim(),r=region.trim();if(!r||/^https?:\/\//i.test(r))return n;if(r.toLowerCase().includes(n.toLowerCase()))return r;return n+" "+r}
function openPlaceForm(p=null,stop=null){
 if($("planner").hidden||$("trip-editor").hidden||$("trip-editor").inert)return;
 closePlaceForm();const form=$("place-form"),panel=$("place-form-panel");
 if(p){
  editingPlaceId=p.id;selectedPlaceId=p.placeId||"";form.elements.name.value=p.name;form.elements.nameJa.value=p.nameJa||"";form.elements.photoUrl.value=p.photoUrl||"";$("copy-place-link").hidden=false;$("auto-query").value=p.nameJa||p.name;$("show-google-detail").hidden=!p.placeId;
  form.elements.q.value=p.region||(p.q!==p.name&&p.q!==p.nameJa?p.q||"":"");form.elements.cat.value=category(p);form.elements.lat.value=point(p)?p.lat:"";form.elements.lon.value=point(p)?p.lon:"";
  $("place-submit").textContent="수정 적용";if(selectedPlaceId||point(p))$("place-results").textContent="기존 위치 연결 유지 · 새 위치를 검색하면 교체됩니다.";
 }
 if(stop&&current().stops.includes(stop)){editingStop=stop;$("stop-fields").hidden=false;form.elements.stopTime.value=stop.time;form.elements.stopMode.value=stop.mode;form.elements.stopNote.value=stop.note;form.elements.departureAt.value=stop.departureAt||""}
 $("place-sheet-title").textContent=p?"장소 수정":"장소 등록";panel.showModal();$("close-place-form").focus();
}
function previewPhoto(){
 const input=$("place-form").elements.photoUrl,raw=input.value.trim(),url=photoURL(raw),preview=$("photo-preview");
 preview.replaceChildren();if(!raw)return;
 if(!url){preview.textContent="HTTPS 이미지 URL을 입력하세요. API 키가 포함된 링크는 사용할 수 없습니다.";return}
 const msg=el("p","사진 불러오는 중…","muted");preview.append(msg,photoThumb({photoUrl:url,cat:$("place-form").elements.cat.value},true,msg));
}
function renderPlaces(){
 const stops=current().stops;
 const all=Object.values(state.places),needle=$("place-filter").value.trim().toLowerCase();
 const counts=Object.fromEntries(categories.map(c=>[c,all.filter(p=>category(p)===c).length]));
 $("category-filters").replaceChildren(...["전체",...categories].map(c=>{const b=button(c+" "+(c==="전체"?all.length:counts[c]),()=>{categoryFilter=c;renderPlaces()});b.className=categoryFilter===c?"active":"";b.setAttribute("aria-pressed",String(categoryFilter===c));return b}));
 const visible=all.filter(p=>(categoryFilter==="전체"||category(p)===categoryFilter)&&(!needle||[p.name,p.nameJa,p.note,p.q,p.region,p.cat].some(v=>String(v||"").toLowerCase().includes(needle)))).sort((a,b)=>categories.indexOf(category(a))-categories.indexOf(category(b)));
 $("place-count").textContent=visible.length+" / "+all.length+"개 장소 · 추가 대상: "+(current().date||"DAY "+(active+1));
 $("places").replaceChildren();let lastCategory="";
 for(const p of visible){
  if(lastCategory!==category(p)){lastCategory=category(p);$("places").append(el("h3",lastCategory,"category-heading"))}

  const row=el("div",undefined,"item"),head=el("div",undefined,"item-title"),actions=el("div",undefined,"actions");
  const credit=photoCredit();head.append(placeButton(p,credit),el("small",category(p),"category-tag"));row.append(credit);if(p.region&&!/^https?:/i.test(p.region))row.append(el("p",p.region,"muted"));if(!p.placeId&&!point(p))row.append(el("p","지도 위치 미연결","muted"));if(p.note)row.append(el("p",p.note,"muted"));try{const u=new URL(p.url);if(u.protocol==="https:")actions.append(link("참고 링크",u.href))}catch{}
  actions.append(button("+ 선택 날짜 일정",()=>{stops.push({uid:id(),pid:p.id,time:"",mode:"walking",done:false,note:""});save();render()}),navLink(p,"walking"),editPlaceButton(p,null),button("삭제",()=>{if(!confirm("보관함과 모든 일정에서 이 장소를 삭제할까요?"))return;if(editingPlaceId===p.id)closePlaceForm();for(const d of state.days)d.stops=d.stops.filter(s=>s.pid!==p.id);delete state.places[p.id];save();render()}));
  const cat=el("select");cat.setAttribute("aria-label",p.name+" 카테고리 변경");for(const c of categories){const opt=el("option",c);opt.value=c;cat.append(opt)}cat.value=category(p);cat.onchange=()=>{p.cat=cat.value;save();render()};const label=el("label","카테고리");label.append(cat);row.prepend(head);row.append(label,actions);$("places").append(row);
 }
 if(!visible.length)$("places").append(el("p",all.length?"조건에 맞는 장소가 없습니다.":"아직 등록한 장소가 없습니다.","empty"));
 refreshVisiblePhotos();

}
function drawMap(){if($("map-pane").hidden)return;focusMap(focused,false);drawGoogleMap(current().stops.map(s=>({...state.places[s.pid],mode:s.mode,stopUid:s.uid,done:s.done,departureAt:s.departureAt})),activeScope)}
export function refreshMap(){drawMap()}
$("draw-routes").onclick=()=>{$("map-menu").open=false;void drawRoutes(true)};
$("restore-header").onclick=()=>{explicitFocusUntil=0;cancelFocusPan();window.scrollTo({top:0,behavior:reducedMotion()?"instant":"smooth"})};
window.addEventListener("resize",requestScrollFocus);
$("fit-map").onclick=fitMap;
let mapSize=1;$("map-size").onclick=()=>{mapSize=(mapSize+1)%3;const map=$("map");map.dataset.height=["normal","large","small"][mapSize];const b=$("map-size");b.title=["지도 높이 · 보통","지도 높이 · 크게","지도 높이 · 작게"][mapSize];b.setAttribute("aria-label",b.title+" (다음 크기로 변경)");requestAnimationFrame(()=>{resizeMap();requestScrollFocus();refreshVisiblePhotos()})};
$("follow-map").onclick=()=>{followMap=!followMap;setFollow(followMap);$("follow-map").title="지도 자동 이동 "+(followMap?"ON":"OFF");$("follow-map").setAttribute("aria-label",$("follow-map").title);$("follow-map").setAttribute("aria-pressed",String(followMap))};
$("collapse-completed").onclick=()=>{collapseDone=!collapseDone;render()};
window.addEventListener("scroll",()=>{requestScrollFocus();refreshVisiblePhotos()},{passive:true});
window.addEventListener("resize",refreshVisiblePhotos);
document.addEventListener("visibilitychange",refreshVisiblePhotos);
// iOS fallback: cancel only multi-touch viewport zoom outside the interactive map.
// Keep ordinary scrolling, browser accessibility settings and Google Maps gestures intact.
function plannerTouchActive(){return !$("planner").hidden&&!$("trip-editor").hidden}
function insideMap(target){return !$("map-pane").hidden&&!!target?.closest?.("#map")}
function blockOutsidePinch(e){
 if(!plannerTouchActive()||!e.cancelable)return;
 if(e.touches){if(e.touches.length<2||Array.from(e.touches).every(t=>insideMap(t.target)))return}
 else if(insideMap(e.target))return;
 e.preventDefault();
}
for(const type of ["touchstart","touchmove","gesturestart","gesturechange"])document.addEventListener(type,blockOutsidePinch,{passive:false,capture:true});
for(const event of ["touchstart","pointerdown","wheel"])$("schedule-pane").addEventListener(event,()=>{explicitFocusUntil=0},{passive:true});
setRouteHandler((items,scope,geometry)=>{if(scope!==activeScope||JSON.stringify([active,current().date,geometry])!==routeIdentity(current().stops))return;routeInfo=new Map(items.filter(x=>x.route).map(x=>[x.uid,x.route]));renderRouteCards()});
$("copy-place-link").onclick=async()=>{const p=state.places[editingPlaceId];if(!p)return;try{await navigator.clipboard.writeText(search(p));alert("지도 링크를 복사했습니다.")}catch{prompt("지도 링크 복사",search(p))}};
$("edit-schedule").onclick=()=>{editing=!editing;render()};
$("place-filter").oninput=renderPlaces;
$("toggle-place-form").onclick=()=>openPlaceForm();
$("close-place-form").onclick=closePlaceForm;
$("place-form-panel").addEventListener("cancel",e=>{e.preventDefault();closePlaceForm()});
$("preview-photo").onclick=previewPhoto;
$("remove-photo").onclick=()=>{$("place-form").elements.photoUrl.value="";$("photo-preview").replaceChildren()};
$("place-form").elements.photoUrl.oninput=()=>$("photo-preview").replaceChildren();
setMarkerHandler((pid,uid,index)=>{const s=current().stops[index];if(s&&s.pid===pid&&s.uid===uid&&state.places[pid])selectStop(index,true)});

$("auto-search").onclick=()=>{
 const q=$("auto-query").value.trim();if(!q){alert("검색어를 입력하세요.");return}
 searchUIKit(q,(pid,query)=>{
  const f=$("place-form"),old=state.places[editingPlaceId];resetSearch();
  if(!old||pid!==old.placeId){f.elements.name.value=query.slice(0,160);f.elements.nameJa.value="";f.elements.q.value="";f.elements.lat.value="";f.elements.lon.value="";f.elements.cat.value="기타";f.elements.photoUrl.value="";$("photo-preview").replaceChildren()}
  selectedPlaceId=pid;
  $("show-google-detail").hidden=false;
 });
};
$("auto-query").oninput=resetAutoSearch;
$("auto-query").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();if(!$("auto-search").disabled)$("auto-search").click()}};
$("show-google-detail").onclick=()=>{if(selectedPlaceId)void showGoogleDetails(selectedPlaceId)};
$("place-search").onclick=()=>{
 const form=$("place-form"),name=form.elements.name.value.trim(),region=form.elements.q.value.trim();
 if(!name){alert("장소 이름을 입력하세요.");return}
 resetAutoSearch();findPlaces(textQuery(form.elements.nameJa.value.trim()||name,region),pid=>{selectedPlaceId=pid;form.elements.lat.value="";form.elements.lon.value="";$("show-google-detail").hidden=false});
};
function locationInputChanged(){resetAutoSearch();$("show-google-detail").hidden=true;selectedPlaceId="";const form=$("place-form");form.elements.lat.value="";form.elements.lon.value="";resetSearch()}
$("place-form").elements.q.oninput=locationInputChanged;
// Translating or renaming a label does not move an already-linked location.
for(const key of ["name","nameJa"])$("place-form").elements[key].oninput=()=>{resetSearch();if(selectedPlaceId||($("place-form").elements.lat.value!==""&&$("place-form").elements.lon.value!==""))$("place-results").textContent="기존 위치 유지 · 다른 장소로 바꾸려면 위치 검색을 하세요."};
for(const key of ["lat","lon"])$("place-form").elements[key].oninput=()=>{resetAutoSearch();$("show-google-detail").hidden=true;selectedPlaceId="";resetSearch()};
$("trip").oninput=e=>{state.title=str(e.target.value,100);save()};
$("date").oninput=e=>{current().date=str(e.target.value,50);save()};$("date").onchange=()=>render();
$("day-title").oninput=e=>{current().title=str(e.target.value,100);save()};
$("add-day").onclick=()=>{resetScheduleScroll(true);state.days.push(day());active=state.days.length-1;save();render()};
$("delete-day").onclick=()=>{if(state.days.length>1&&confirm("이 날짜의 일정을 삭제할까요?")){resetScheduleScroll(true);state.days.splice(active,1);active=Math.max(0,active-1);save();render()}};
$("place-form").onsubmit=e=>{
 e.preventDefault();const f=new FormData(e.target),name=str(f.get("name"),160).trim();if(!name)return;
 const nameJa=str(f.get("nameJa"),160).trim(),rawPhoto=str(f.get("photoUrl"),2001).trim(),photoUrl=photoURL(rawPhoto);if(rawPhoto&&!photoUrl){alert("HTTPS 이미지 URL을 입력하세요. API 키가 포함된 링크는 사용할 수 없습니다.");return}
 const region=str(f.get("q"),500).trim(),lat=f.get("lat"),lon=f.get("lon"),old=editingPlaceId?state.places[editingPlaceId]:null;
 const p={...(old||{}),id:old?.id||id(),name,nameJa,photoUrl,q:str(/^https?:\/\//i.test(region)?region:textQuery(nameJa||name,region),2000),region,cat:str(f.get("cat"),40),placeId:selectedPlaceId,lat:lat===""?null:Number(lat),lon:lon===""?null:Number(lon)};
 if((p.lat!==null||p.lon!==null)&&!point(p)){alert("좌표는 위도와 경도를 함께 입력하세요.");return}
 if(!p.placeId&&!point(p)&&!confirm("지도 위치가 연결되지 않았습니다. 위치 검색 없이 등록할까요?"))return;
 const depRaw=str(f.get("departureAt"),40).trim();if(editingStop&&depRaw&&!departureValue(depRaw)){alert("출발 시각은 2026-12-05T10:30+09:00 형식으로 입력하세요.");return}
 state.places[p.id]=p;if(editingStop&&current().stops.includes(editingStop)){editingStop.time=str(f.get("stopTime"),5);editingStop.mode=Object.hasOwn(modes,f.get("stopMode"))?f.get("stopMode"):"walking";editingStop.note=str(f.get("stopNote"),300);editingStop.departureAt=departureValue(depRaw)}categoryFilter=category(p);$("place-filter").value="";closePlaceForm();save();render()
};
$("route").onclick=()=>{const s=current().stops.find(x=>!x.done);if(s)window.open(directions(state.places[s.pid],s.mode),"_blank","noopener,noreferrer")};
$("export").onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="trip-planner-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$("import").onclick=()=>$("file").click();
$("file").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const next=normalize(JSON.parse(await f.text()));if(confirm("현재 여행을 백업의 내용으로 교체할까요?")){state=next;active=0;closePlaceForm();save();render()}}catch(err){alert("불러오기 실패: "+err.message)}finally{e.target.value=""}};
window.addEventListener("load",()=>{if(!$("planner").hidden&&!$("trip-editor").hidden)drawMap()});
