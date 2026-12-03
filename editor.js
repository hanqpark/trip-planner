import { drawMap as drawGoogleMap, clearMap, findPlaces, resetSearch, drawRoutes, setMarkerHandler, searchUIKit, showGoogleDetails, resetAutoSearch } from "./maps.js";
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
   return {uid:typeof s.uid==="string"&&s.uid.length<100?s.uid:id(),pid:keys.get(s.pid),time:str(s.time,5),mode:Object.hasOwn(modes,s.mode)?s.mode:"walking",done:!!s.done,note:str(s.note)};
  })});
 }
 return out;
}
// Editor is an in-memory draft. Firestore persistence is managed by cloud.js.
let state=blank(),active=0,onEdit=()=>{},selectedPlaceId="",editingPlaceId="",editingStop=null,editing=false,categoryFilter="전체";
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
 editingPlaceId="";editingStop=null;selectedPlaceId="";resetAutoSearch();$("show-google-detail").hidden=true;$("place-form").reset();$("manual-coordinates").open=false;$("stop-fields").hidden=true;$("photo-preview").replaceChildren();resetSearch();$("place-submit").textContent="장소 등록";
}
function resetEditorView(){
 editing=false;categoryFilter="전체";$("place-filter").value="";
 closePlaceForm();
}
export function parseDraft(value){return normalize(value)}

const current=()=>state.days[active];
function save(){onEdit()}
export function setEditHandler(fn){onEdit=fn}
export function loadDraft(value,preserveDay=false){const oldDay=active;state=normalize(value);active=preserveDay?Math.min(oldDay,state.days.length-1):0;if(!preserveDay)resetEditorView();else closePlaceForm();render()}
export function getDraft(){return normalize(state)}
export function blankTrip(){return blank()}
export function readLegacy(){const raw=localStorage.getItem(KEY);return raw?normalize(JSON.parse(raw)):null}
export function clearDraft(){state=blank();active=0;selectedPlaceId="";resetEditorView();$("place-form").reset();clearMap();render()}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn,disabled=false){const b=el("button",text);b.type="button";b.disabled=disabled;b.onclick=fn;return b}
function link(text,url){const a=el("a",text);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a}
function search(p){if(p.placeId)return "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:p.nameJa||p.name,query_place_id:p.placeId});const q=p.q||p.name;try{const u=new URL(q);if(u.protocol==="https:"&&(u.hostname==="maps.app.goo.gl"||u.hostname==="maps.google.com"||((u.hostname==="www.google.com"||u.hostname==="google.com")&&u.pathname.startsWith("/maps"))))return u.href}catch{}return "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:point(p)?p.lat+","+p.lon:q})}
function query(p){return p.placeId?(p.nameJa||p.name):point(p)?p.lat+","+p.lon:(/^https?:/i.test(p.q)?p.name:p.q||p.name)}
function directions(ps,mode){const params=new URLSearchParams({api:"1",origin:query(ps[0]),destination:query(ps.at(-1)),travelmode:mode});if(ps[0].placeId)params.set("origin_place_id",ps[0].placeId);if(ps.at(-1).placeId)params.set("destination_place_id",ps.at(-1).placeId);if(ps.length>2){params.set("waypoints",ps.slice(1,-1).map(query).join("|"));if(ps.slice(1,-1).every(p=>p.placeId))params.set("waypoint_place_ids",ps.slice(1,-1).map(p=>p.placeId).join("|"))}return "https://www.google.com/maps/dir/?"+params}
const categorySymbols={"호텔/숙소":"▣","식당":"♨","카페":"☕","쇼핑":"◇","관광":"◎","바/이자카야":"♧","교통":"↔","기타":"•"};
function photoThumb(p,preview=false,previewStatus=null){
 const box=el("span",undefined,preview?"photo-thumb preview-thumb":"photo-thumb"),fallback=el("span",categorySymbols[category(p)]||"•","photo-fallback");
 fallback.setAttribute("aria-hidden","true");box.append(fallback);
 const url=photoURL(p.photoUrl);if(!url)return box;
 const img=el("img");img.alt="";img.loading=preview?"eager":"lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.style.opacity="0";
 img.onload=()=>{img.style.opacity="1";fallback.hidden=true;if(previewStatus)previewStatus.textContent="사진 표시 확인 완료"};img.onerror=()=>{img.remove();fallback.hidden=false;if(previewStatus)previewStatus.textContent="사진을 표시할 수 없습니다. 직접 이미지 링크인지 확인하세요."};
 box.append(img);img.src=url;return box
}
function placeButton(p,stop=null){
 const b=el("button",undefined,"place-card-button");b.type="button";b.setAttribute("aria-label",p.name+" 수정");b.setAttribute("aria-haspopup","dialog");
 const names=el("span",undefined,"place-names");names.append(el("strong",p.name));if(p.nameJa){const ja=el("span",p.nameJa,"place-ja");ja.lang="ja";names.append(ja)}
 b.append(photoThumb(p),names,el("span","›","place-chevron"));b.onclick=()=>openPlaceForm(p,stop);return b
}
function render(){
 $("trip").value=state.title;$("date").value=current().date;$("day-title").value=current().title;
 $("days").replaceChildren(...state.days.map((d,i)=>{const b=button(d.date||"DAY "+(i+1),()=>{active=i;render()});b.className=i===active?"active":"";return b}));
 $("delete-day").disabled=state.days.length===1;
 $("schedule-edit").hidden=!editing;$("edit-schedule").textContent=editing?"완료":"편집";$("edit-schedule").setAttribute("aria-pressed",String(editing));
 const stops=current().stops;
 $("day-summary").textContent=(current().title||"DAY "+(active+1))+" · "+stops.length+"곳 · "+stops.filter(s=>s.done).length+"곳 완료";
 $("schedule-title").textContent=(current().date||"DAY "+(active+1))+" 일정";
 $("stops").replaceChildren();
 if(!stops.length)$("stops").append(el("p","보관함에서 장소를 추가하세요.","empty"));
 stops.forEach((s,i)=>{
  const p=state.places[s.pid],row=el("div",undefined,"item"),head=el("div",undefined,"item-title"+(s.done?" done":"")),done=el("input");
  done.type="checkbox";done.checked=s.done;done.setAttribute("aria-label",p.name+" 방문 완료");done.onchange=()=>{s.done=done.checked;save();render()};
  head.append(el("span",i+1,"number"),placeButton(p,s),done);
  const fields=el("div",undefined,"fields"),time=el("input"),mode=el("select"),note=el("input");
  time.type="time";time.value=s.time;time.setAttribute("aria-label","방문 시간");time.onchange=()=>{s.time=time.value;save()};
  for(const [k,v] of Object.entries(modes)){const o=el("option",v);o.value=k;mode.append(o)}mode.value=s.mode;mode.setAttribute("aria-label","이전 장소에서 이동 수단");mode.onchange=()=>{s.mode=mode.value;save();render()};
  note.placeholder="메모";note.value=s.note;note.oninput=()=>{s.note=note.value;save()};fields.append(time,mode,note);
  const actions=el("div",undefined,"actions");
  const move=j=>{[stops[i],stops[j]]=[stops[j],stops[i]];save();render()};
  actions.append(button("↑",()=>move(i-1),i===0),button("↓",()=>move(i+1),i===stops.length-1),button("삭제",()=>{stops.splice(i,1);save();render()}),link("Google Maps",search(p)));
  if(i>0)actions.append(link("이전 장소 → 여기",directions([state.places[stops[i-1].pid],p],s.mode)));
  if(editing){row.append(head,fields,actions)}else{const meta=el("div",undefined,"stop-meta");meta.append(el("span",s.time||"시간 미정"),el("span",category(p)));if(i>0)meta.append(el("span",modes[s.mode]||"도보"));row.append(head,meta);if(s.note)row.append(el("p",s.note,"stop-note"));const links=el("div",undefined,"stop-links");links.append(link("Google Maps",search(p)));if(i>0)links.append(link("이전 장소 → 여기",directions([state.places[stops[i-1].pid],p],s.mode)));row.append(links)}$("stops").append(row);
 });
 $("route").disabled=stops.length<2;
 renderPlaces();
 drawMap();
}
function textQuery(name,region){const n=name.trim(),r=region.trim();if(!r||/^https?:\/\//i.test(r))return n;if(r.toLowerCase().includes(n.toLowerCase()))return r;return n+" "+r}
function openPlaceForm(p=null,stop=null){
 if($("planner").hidden||$("trip-editor").hidden||$("trip-editor").inert)return;
 closePlaceForm();const form=$("place-form"),panel=$("place-form-panel");
 if(p){
  editingPlaceId=p.id;selectedPlaceId=p.placeId||"";form.elements.name.value=p.name;form.elements.nameJa.value=p.nameJa||"";form.elements.photoUrl.value=p.photoUrl||"";$("auto-query").value=p.nameJa||p.name;$("show-google-detail").hidden=!p.placeId;
  form.elements.q.value=p.region||(p.q!==p.name&&p.q!==p.nameJa?p.q||"":"");form.elements.cat.value=category(p);form.elements.lat.value=point(p)?p.lat:"";form.elements.lon.value=point(p)?p.lon:"";
  $("place-submit").textContent="수정 적용";if(selectedPlaceId||point(p))$("place-results").textContent="기존 위치 연결 유지 · 새 위치를 검색하면 교체됩니다.";
 }
 if(stop&&current().stops.includes(stop)){editingStop=stop;$("stop-fields").hidden=false;form.elements.stopTime.value=stop.time;form.elements.stopMode.value=stop.mode;form.elements.stopNote.value=stop.note}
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
  head.append(placeButton(p),el("small",category(p),"category-tag"));if(p.region&&!/^https?:/i.test(p.region))row.append(el("p",p.region,"muted"));if(!p.placeId&&!point(p))row.append(el("p","지도 위치 미연결","muted"));if(p.note)row.append(el("p",p.note,"muted"));try{const u=new URL(p.url);if(u.protocol==="https:")actions.append(link("참고 링크",u.href))}catch{}
  actions.append(button("+ 선택 날짜 일정",()=>{stops.push({uid:id(),pid:p.id,time:"",mode:"walking",done:false,note:""});save();render()}),link("지도 검색",search(p)),button("삭제",()=>{if(!confirm("보관함과 모든 일정에서 이 장소를 삭제할까요?"))return;if(editingPlaceId===p.id)closePlaceForm();for(const d of state.days)d.stops=d.stops.filter(s=>s.pid!==p.id);delete state.places[p.id];save();render()}));
  const cat=el("select");cat.setAttribute("aria-label",p.name+" 카테고리 변경");for(const c of categories){const opt=el("option",c);opt.value=c;cat.append(opt)}cat.value=category(p);cat.onchange=()=>{p.cat=cat.value;save();render()};const label=el("label","카테고리");label.append(cat);row.prepend(head);row.append(label,actions);$("places").append(row);
 }
 if(!visible.length)$("places").append(el("p",all.length?"조건에 맞는 장소가 없습니다.":"아직 등록한 장소가 없습니다.","empty"));

}
function drawMap(){if($("map-pane").hidden)return;drawGoogleMap(current().stops.map(s=>({...state.places[s.pid],mode:s.mode,stopUid:s.uid})))}
export function refreshMap(){drawMap()}
$("draw-routes").onclick=drawRoutes;
$("edit-schedule").onclick=()=>{editing=!editing;render()};
$("place-filter").oninput=renderPlaces;
$("toggle-place-form").onclick=()=>openPlaceForm();
$("close-place-form").onclick=closePlaceForm;
$("place-form-panel").addEventListener("cancel",e=>{e.preventDefault();closePlaceForm()});
$("preview-photo").onclick=previewPhoto;
$("remove-photo").onclick=()=>{$("place-form").elements.photoUrl.value="";$("photo-preview").replaceChildren()};
$("place-form").elements.photoUrl.oninput=()=>$("photo-preview").replaceChildren();
setMarkerHandler((pid,uid,index)=>{const s=current().stops[index];if(s&&s.pid===pid&&s.uid===uid&&state.places[pid])openPlaceForm(state.places[pid],s)});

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
$("add-day").onclick=()=>{state.days.push(day());active=state.days.length-1;save();render()};
$("delete-day").onclick=()=>{if(state.days.length>1&&confirm("이 날짜의 일정을 삭제할까요?")){state.days.splice(active,1);active=Math.max(0,active-1);save();render()}};
$("place-form").onsubmit=e=>{
 e.preventDefault();const f=new FormData(e.target),name=str(f.get("name"),160).trim();if(!name)return;
 const nameJa=str(f.get("nameJa"),160).trim(),rawPhoto=str(f.get("photoUrl"),2001).trim(),photoUrl=photoURL(rawPhoto);if(rawPhoto&&!photoUrl){alert("HTTPS 이미지 URL을 입력하세요. API 키가 포함된 링크는 사용할 수 없습니다.");return}
 const region=str(f.get("q"),500).trim(),lat=f.get("lat"),lon=f.get("lon"),old=editingPlaceId?state.places[editingPlaceId]:null;
 const p={...(old||{}),id:old?.id||id(),name,nameJa,photoUrl,q:str(/^https?:\/\//i.test(region)?region:textQuery(nameJa||name,region),2000),region,cat:str(f.get("cat"),40),placeId:selectedPlaceId,lat:lat===""?null:Number(lat),lon:lon===""?null:Number(lon)};
 if((p.lat!==null||p.lon!==null)&&!point(p)){alert("좌표는 위도와 경도를 함께 입력하세요.");return}
 if(!p.placeId&&!point(p)&&!confirm("지도 위치가 연결되지 않았습니다. 위치 검색 없이 등록할까요?"))return;
 state.places[p.id]=p;if(editingStop&&current().stops.includes(editingStop)){editingStop.time=str(f.get("stopTime"),5);editingStop.mode=Object.hasOwn(modes,f.get("stopMode"))?f.get("stopMode"):"walking";editingStop.note=str(f.get("stopNote"),300)}categoryFilter=category(p);$("place-filter").value="";closePlaceForm();save();render()
};
$("route").onclick=()=>{const s=current().stops;if(s.length<2)return;const mode=s[1].mode;if(s.length>5||s.slice(1).some(x=>x.mode!==mode)||(mode==="transit"&&s.length>2)){alert("혼합 교통수단 또는 여러 경유지가 있는 일정입니다. 각 장소의 ‘이전 장소 → 여기’ 링크를 사용하세요.");return}window.open(directions(s.map(x=>state.places[x.pid]),mode),"_blank","noopener,noreferrer")};
$("export").onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="trip-planner-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$("import").onclick=()=>$("file").click();
$("file").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const next=normalize(JSON.parse(await f.text()));if(confirm("현재 여행을 백업의 내용으로 교체할까요?")){state=next;active=0;closePlaceForm();save();render()}}catch(err){alert("불러오기 실패: "+err.message)}finally{e.target.value=""}};
window.addEventListener("load",()=>{if(!$("planner").hidden&&!$("trip-editor").hidden)drawMap()});
