import { drawMap as drawGoogleMap, clearMap, configureMaps, findPlaces, resetSearch, drawRoutes } from "./maps.js";
const $=id=>document.getElementById(id);
const KEY="trip-planner-v1";
const id=()=>crypto.randomUUID();
const day=()=>({date:"",title:"새 일정",stops:[]});
const blank=()=>({version:1,title:"새 여행",days:[day()],places:{}});
const modes={walking:"도보",transit:"대중교통",driving:"차량"};
const str=(v,max=300)=>String(v??"").slice(0,max);
const point=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
function normalize(raw){
 if(!raw||!Array.isArray(raw.days)||!raw.days.length||!raw.places||typeof raw.places!=="object")throw Error("지원하지 않는 백업 형식");
 const out={version:1,title:str(raw.title||"불러온 여행",100),days:[],places:{}}, keys=new Map();
 for(const [key,p] of Object.entries(raw.places)){
  if(!p||typeof p.name!=="string"||!p.name.trim())throw Error("잘못된 장소");
  const pid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)?key:id();keys.set(key,pid);out.places[pid]={id:pid,name:str(p.name,160),q:str(p.q||p.name,2000),cat:str(p.cat,40),url:str(p.url,2000),note:str(p.note),placeId:str(p.placeId,300),lat:point(p)?p.lat:null,lon:point(p)?p.lon:null};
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
let state=blank(),active=0,onEdit=()=>{},selectedPlaceId="";
const current=()=>state.days[active];
function save(){onEdit()}
export function setEditHandler(fn){onEdit=fn}
export function loadDraft(value){state=normalize(value);active=0;selectedPlaceId="";resetSearch();$("place-form").reset();render()}
export function getDraft(){return normalize(state)}
export function blankTrip(){return blank()}
export function readLegacy(){const raw=localStorage.getItem(KEY);return raw?normalize(JSON.parse(raw)):null}
export function clearDraft(){state=blank();active=0;selectedPlaceId="";$("place-form").reset();clearMap();render()}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn,disabled=false){const b=el("button",text);b.type="button";b.disabled=disabled;b.onclick=fn;return b}
function link(text,url){const a=el("a",text);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a}
function search(p){if(p.placeId)return "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:p.name,query_place_id:p.placeId});const q=p.q||p.name;try{const u=new URL(q);if(u.protocol==="https:"&&(u.hostname==="maps.app.goo.gl"||u.hostname==="maps.google.com"||((u.hostname==="www.google.com"||u.hostname==="google.com")&&u.pathname.startsWith("/maps"))))return u.href}catch{}return "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:point(p)?p.lat+","+p.lon:q})}
function query(p){return p.placeId?p.name:point(p)?p.lat+","+p.lon:(/^https?:/i.test(p.q)?p.name:p.q||p.name)}
function directions(ps,mode){const params=new URLSearchParams({api:"1",origin:query(ps[0]),destination:query(ps.at(-1)),travelmode:mode});if(ps[0].placeId)params.set("origin_place_id",ps[0].placeId);if(ps.at(-1).placeId)params.set("destination_place_id",ps.at(-1).placeId);if(ps.length>2){params.set("waypoints",ps.slice(1,-1).map(query).join("|"));if(ps.slice(1,-1).every(p=>p.placeId))params.set("waypoint_place_ids",ps.slice(1,-1).map(p=>p.placeId).join("|"))}return "https://www.google.com/maps/dir/?"+params}
function render(){
 $("trip").value=state.title;$("date").value=current().date;$("day-title").value=current().title;
 $("days").replaceChildren(...state.days.map((d,i)=>{const b=button(d.date||"DAY "+(i+1),()=>{active=i;render()});b.className=i===active?"active":"";return b}));
 $("delete-day").disabled=state.days.length===1;
 const stops=current().stops;
 $("stops").replaceChildren();
 if(!stops.length)$("stops").append(el("p","보관함에서 장소를 추가하세요.","empty"));
 stops.forEach((s,i)=>{
  const p=state.places[s.pid],row=el("div",undefined,"item"),head=el("div",undefined,"item-title"+(s.done?" done":"")),done=el("input");
  done.type="checkbox";done.checked=s.done;done.setAttribute("aria-label",p.name+" 방문 완료");done.onchange=()=>{s.done=done.checked;save();render()};
  head.append(el("span",i+1,"number"),el("strong",p.name),done);
  const fields=el("div",undefined,"fields"),time=el("input"),mode=el("select"),note=el("input");
  time.type="time";time.value=s.time;time.setAttribute("aria-label","방문 시간");time.onchange=()=>{s.time=time.value;save()};
  for(const [k,v] of Object.entries(modes)){const o=el("option",v);o.value=k;mode.append(o)}mode.value=s.mode;mode.setAttribute("aria-label","이전 장소에서 이동 수단");mode.onchange=()=>{s.mode=mode.value;save();render()};
  note.placeholder="메모";note.value=s.note;note.oninput=()=>{s.note=note.value;save()};fields.append(time,mode,note);
  const actions=el("div",undefined,"actions");
  const move=j=>{[stops[i],stops[j]]=[stops[j],stops[i]];save();render()};
  actions.append(button("↑",()=>move(i-1),i===0),button("↓",()=>move(i+1),i===stops.length-1),button("삭제",()=>{stops.splice(i,1);save();render()}),link("Google Maps",search(p)));
  if(i>0)actions.append(link("이전 장소 → 여기",directions([state.places[stops[i-1].pid],p],s.mode)));
  row.append(head,fields,actions);$("stops").append(row);
 });
 $("route").disabled=stops.length<2;
 $("places").replaceChildren();
 for(const p of Object.values(state.places)){
  const row=el("div",undefined,"item"),head=el("div",undefined,"item-title"),actions=el("div",undefined,"actions");
  head.append(el("strong",p.name),el("small",p.cat||"기타"));if(p.note)row.append(el("p",p.note,"muted"));try{const u=new URL(p.url);if(u.protocol==="https:")actions.append(link("참고 링크",u.href))}catch{}
  actions.append(button("+ 오늘 일정",()=>{stops.push({uid:id(),pid:p.id,time:"",mode:"walking",done:false,note:""});save();render()}),link("지도 검색",search(p)),button("좌표 수정",()=>{const a=prompt("위도, 경도 (예: 35.68, 139.76)",point(p)?p.lat+", "+p.lon:"");if(a===null)return;const parts=a.split(",").map(s=>s.trim());if(parts.length!==2||parts.some(s=>!s)||!point({lat:Number(parts[0]),lon:Number(parts[1])})){alert("올바른 위도, 경도를 입력하세요.");return}p.lat=Number(parts[0]);p.lon=Number(parts[1]);save();render()}),button("삭제",()=>{if(!confirm("보관함과 모든 일정에서 이 장소를 삭제할까요?"))return;for(const d of state.days)d.stops=d.stops.filter(s=>s.pid!==p.id);delete state.places[p.id];save();render()}));
  row.append(head,actions);$("places").append(row);
 }
 if(!Object.keys(state.places).length)$("places").append(el("p","아직 등록한 장소가 없습니다.","empty"));
 drawMap();
}
function drawMap(){drawGoogleMap(current().stops.map(s=>({...state.places[s.pid],mode:s.mode})))}
$("maps-key").onclick=configureMaps;
$("draw-routes").onclick=drawRoutes;
$("place-search").onclick=()=>{const form=$("place-form"),q=form.elements.q.value.trim()||form.elements.name.value.trim();if(!q){alert("장소 이름 또는 검색어를 입력하세요.");return}selectedPlaceId="";findPlaces(q,pid=>{selectedPlaceId=pid})};
$("place-form").elements.q.oninput=()=>{selectedPlaceId="";resetSearch()};
$("place-form").elements.name.oninput=()=>{selectedPlaceId="";resetSearch()};
$("trip").oninput=e=>{state.title=str(e.target.value,100);save()};
$("date").oninput=e=>{current().date=str(e.target.value,50);save()};$("date").onchange=()=>render();
$("day-title").oninput=e=>{current().title=str(e.target.value,100);save()};
$("add-day").onclick=()=>{state.days.push(day());active=state.days.length-1;save();render()};
$("delete-day").onclick=()=>{if(state.days.length>1&&confirm("이 날짜의 일정을 삭제할까요?")){state.days.splice(active,1);active=Math.max(0,active-1);save();render()}};
$("place-form").onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),name=str(f.get("name"),160).trim();if(!name)return;const lat=f.get("lat"),lon=f.get("lon"),p={id:id(),name,q:str(f.get("q")||name,2000),cat:str(f.get("cat"),40),placeId:selectedPlaceId,lat:lat===""?null:Number(lat),lon:lon===""?null:Number(lon)};if((p.lat!==null||p.lon!==null)&&!point(p)){alert("좌표는 위도와 경도를 함께 입력하세요.");return}state.places[p.id]=p;selectedPlaceId="";resetSearch();e.target.reset();save();render()};
$("route").onclick=()=>{const s=current().stops;if(s.length<2)return;const mode=s[1].mode;if(s.length>5||s.slice(1).some(x=>x.mode!==mode)||(mode==="transit"&&s.length>2)){alert("혼합 교통수단 또는 여러 경유지가 있는 일정입니다. 각 장소의 ‘이전 장소 → 여기’ 링크를 사용하세요.");return}window.open(directions(s.map(x=>state.places[x.pid]),mode),"_blank","noopener,noreferrer")};
$("export").onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="trip-planner-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$("import").onclick=()=>$("file").click();
$("file").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const next=normalize(JSON.parse(await f.text()));if(confirm("현재 여행을 백업의 내용으로 교체할까요?")){state=next;active=0;save();render()}}catch(err){alert("불러오기 실패: "+err.message)}finally{e.target.value=""}};
window.addEventListener("load",()=>{if(!$("planner").hidden&&!$("trip-editor").hidden)drawMap()});
