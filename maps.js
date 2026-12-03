// Shared browser key is read from Firestore after server-confirmed authorization.
// It is not a secret credential; never persist it in localStorage or source control.
const $=id=>document.getElementById(id);
let loader=null, loadedKey="", browserKey="", configStatus="지도 설정 확인 중…", authFailed=false;
let map=null, markers=[], lines=[], routeLines=[], epoch=0, currentPoints=[], lastSignature="", info=null;
let usageGate=null, usageMode="pending", autoEpoch=0, autoBusy=false, autoQuery="";
export function setUsageGate(fn,mode="ready"){usageGate=fn;usageMode=mode;syncSearch()}
async function reserve(sku,legacy=false){
 if(usageMode==="legacy"&&legacy)return;
 if(usageMode!=="ready"||!usageGate)throw Error("API 사용량 설정을 먼저 연결하세요. 더보기 → API 사용량");
 await usageGate(sku);
}
let markerHandler=null;
export function setMarkerHandler(fn){markerHandler=fn}
let activeSearch=0, searchBusy=false, displayedQuery="";
let rendering=null, routeBusy=false, routeResult=new Map();
const locationPending=new Map();
let wantedLocations=new Set(), needsFit=false;
function fitCurrent(gm){
 if(!visible()){needsFit=true;return}
 needsFit=false;
 const coords=currentPoints.filter(p=>p.pos).map(p=>p.pos);
 const bounds=new gm.LatLngBounds();for(const pos of coords)bounds.extend(pos);
 if(coords.length===1){map.setCenter(bounds.getCenter());map.setZoom(15)}else if(coords.length>1)map.fitBounds(bounds,32);else{map.setCenter({lat:20,lng:0});map.setZoom(2)}
}
const visible=()=>!$("planner").hidden&&!$("trip-editor").hidden&&!$("map-pane").hidden;
const canCall=()=>!!browserKey&&!authFailed&&!$("planner").hidden;
function syncSearch(){ $("place-search").disabled=!canCall()||searchBusy;$("auto-search").disabled=!canCall()||autoBusy||usageMode!=="ready" }
function legsFor(points){
 return points.slice(1).map((b,i)=>({a:points[i],b,i})).filter(x=>x.a.pos&&x.b.pos);
}
function legKey({a,b}){return JSON.stringify([a.pos.lat,a.pos.lng,b.pos.lat,b.pos.lng,b.mode||"walking"])}
function samePoint({a,b}){return a.pos.lat===b.pos.lat&&a.pos.lng===b.pos.lng}
function syncRoutes(){
 const b=$("draw-routes"),legs=legsFor(currentPoints).filter(l=>!samePoint(l));
 const pending=legs.some(l=>routeResult.get(legKey(l))?.ok!==true);
 b.disabled=!canCall()||routeBusy||!!rendering||!pending;
 b.textContent=routeBusy?"경로 계산 중…":legs.length&&!pending?"경로 표시 완료":routeResult.size?"실패 구간 재시도":"실제 경로";
}

function status(msg){$("map-info").textContent=msg}
function getKey(){return browserKey}
try{localStorage.removeItem("trip-planner-maps-browser-key-v1")}catch{}
export function setMapsConfig(key, message=""){
 const next=typeof key==="string"?key.trim():"";
 const valid=/^AIza[0-9A-Za-z_-]{35}$/.test(next);
 browserKey=valid?next:"";
 configStatus=message||(!valid?"Firestore config/maps의 browserApiKey를 확인하세요.":"지도 설정 연결 완료");
 if(valid&&loadedKey&&loadedKey!==next){browserKey="";configStatus="지도 키가 변경되었습니다. 페이지를 새로고침하세요."}
 lastSignature="";
 if(!browserKey){locationPending.clear();clearMap()}
 syncSearch();syncRoutes();
 status(configStatus);$("map-config-status").textContent=configStatus;
}
export function clearMapsConfig(){setMapsConfig(null,"지도 설정 확인 중…")}
function load(){
 const key=getKey();
 if(!key)return Promise.reject(Error(configStatus));
 if(authFailed)return Promise.reject(Error("Google Maps 인증 실패 · 설정 확인 후 새로고침하세요."));
 if(loader)return loader;
 loadedKey=key;
 loader=new Promise((resolve,reject)=>{
  const script=document.createElement("script");
  const cb="tripPlannerMapsReady";
  const timer=setTimeout(()=>{delete window[cb];reject(Error("지도 로딩 시간 초과"));},20000);
  window[cb]=()=>{clearTimeout(timer);delete window[cb];resolve(window.google.maps)};
  window.gm_authFailure=()=>{authFailed=true;syncSearch();syncRoutes();clearTimeout(timer);const msg="Google Maps 인증 실패 · API 제한, 결제 계정 및 키를 확인하세요.";status(msg);$("map-config-status").textContent=msg;reject(Error("지도 인증 실패"))};
  script.onerror=()=>{clearTimeout(timer);delete window[cb];reject(Error("지도 스크립트 로딩 실패"))};
  script.async=true;script.src="https://maps.googleapis.com/maps/api/js?"+new URLSearchParams({key,v:"weekly",loading:"async",callback:cb,language:"ko"});
  document.head.append(script);
 });
 return loader;
}
function clearOverlays(){
 for(const obj of [...markers,...lines,...routeLines])obj.setMap(null);
 markers=[];lines=[];routeLines=[];info?.close();
}
export function clearMap(){
 resetAutoSearch();
 epoch++;activeSearch++;displayedQuery="";currentPoints=[];lastSignature="";rendering=null;routeResult.clear();wantedLocations.clear();needsFit=false;
 clearOverlays();if(map){map.setCenter({lat:20,lng:0});map.setZoom(2)}
 $("place-results").replaceChildren();syncSearch();syncRoutes();status("여행을 선택하세요.")
}
const valid=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
function locationKey(p){return p.placeId?"id:"+p.placeId:""}
async function position(p,gm,token){
 // User/imported coordinates take priority; never resolve a Place ID unnecessarily.
 if(valid(p))return {lat:p.lat,lng:p.lon};
 if(!p.placeId||!canCall()||token!==epoch)return null;
 const key=locationKey(p);
 if(locationPending.has(key))return locationPending.get(key);
 const task=(async()=>{
  const {Place}=await gm.importLibrary("places");
  if(!canCall()||!wantedLocations.has(key)||locationPending.get(key)!==task)return null;
  const place=new Place({id:p.placeId});
  await reserve("essentials",true);if(!canCall()||!wantedLocations.has(key))return null;
  await place.fetchFields({fields:["location"]});
  return place.location?place.location.toJSON():null;
 })();
 locationPending.set(key,task);
 try{return await task}finally{if(locationPending.get(key)===task)locationPending.delete(key)}
}
export async function drawMap(stops){
 if(!visible())return;
 const signature=JSON.stringify(stops.map(s=>[s.id,s.stopUid,s.name,s.lat,s.lon,s.placeId,s.mode]));
 if(rendering?.signature===signature){await rendering.task;if(visible()&&needsFit&&map&&window.google?.maps)fitCurrent(window.google.maps);return}
 if(signature===lastSignature&&map){const gm=window.google?.maps;gm?.event?.trigger(map,"resize");if(needsFit&&gm)fitCurrent(gm);return}
 if(!getKey()){status(configStatus);return}
 const token=++epoch;
 wantedLocations=new Set(stops.filter(p=>!valid(p)&&p.placeId).map(locationKey));
 // Only reuse locations currently displayed by this map. No disk/Firestore cache.
 const displayed=new Map(currentPoints.filter(p=>p.pos&&!valid(p)&&p.placeId).map(p=>[locationKey(p),p.pos]));
 clearOverlays();currentPoints=[];lastSignature="";routeResult.clear();
 const work=(async()=>{
  status("Google Maps 불러오는 중…");
  try{
   const gm=await load();await gm.importLibrary("maps");
   if(token!==epoch||!canCall()||!visible())return;
   if(!map){await reserve("maps",true);if(token!==epoch||!canCall()||!visible())return;map=new gm.Map($("map"),{center:{lat:20,lng:0},zoom:2,streetViewControl:false,mapTypeControl:false});info=new gm.InfoWindow()}
   const coords=await Promise.all(stops.map(async p=>{
    if(valid(p))return {lat:p.lat,lng:p.lon};
    if(displayed.has(locationKey(p)))return displayed.get(locationKey(p));
    try{return await position(p,gm,token)}catch{return null}
   }));
   if(token!==epoch||!canCall())return;
   // If a tab was hidden while fetching, keep its displayed result ready, without another API request.
   let count=0;
   currentPoints=stops.map((p,i)=>({...p,pos:coords[i]}));
   coords.forEach((pos,i)=>{
    if(!pos)return;
    count++;
    const marker=new gm.Marker({map,position:pos,label:String(i+1),title:stops[i].name});
    marker.addListener("click",()=>{if(!visible()||!canCall())return;const p=stops[i];if(markerHandler){markerHandler(p.id,p.stopUid,i);return}const node=document.createElement("div");node.textContent=p.name;info.setContent(node);info.open({map,anchor:marker})});
    markers.push(marker);
    if(i&&coords[i-1])lines.push(new gm.Polyline({map,path:[coords[i-1],pos],strokeColor:"#266b58",strokeOpacity:.65,strokeWeight:3}));
   });
   fitCurrent(gm);
   lastSignature=signature;
   status(count+" / "+stops.length+"개 장소 · 현재 선은 방문 순서입니다. 실제 경로는 버튼으로 계산하세요.");
  }catch(e){if(token===epoch){lastSignature="";status("지도 오류: "+(e.message||"API 설정을 확인하세요."))}}
 })();
 rendering={signature,task:work};syncRoutes();
 try{await work}finally{if(rendering?.task===work){rendering=null;syncRoutes()}}
}
// Keep Text Search strictly IDs-only. Address and location are Essentials Place Details.
export async function findPlaces(query, onChoose){
 const normalized=query.trim();
 if(!normalized||searchBusy||!canCall()||displayedQuery===normalized)return;
 const token=++activeSearch, results=$("place-results");
 displayedQuery="";searchBusy=true;syncSearch();results.replaceChildren();
 results.textContent="후보 장소 검색 중…";
 try{
  const gm=await load(),{Place}=await gm.importLibrary("places");
  if(token!==activeSearch||!canCall())return;
  const {places}=await Place.searchByText({textQuery:normalized,fields:["id"],maxResultCount:5,language:"ko"});
  if(token!==activeSearch||!canCall()||$("trip-editor").hidden)return;
  displayedQuery=normalized;results.replaceChildren();
  const ids=[...new Set((places||[]).map(p=>p.id).filter(Boolean))].slice(0,5);
  if(!ids.length){results.textContent="검색 결과가 없습니다. 도시명이나 주소를 함께 입력해 보세요.";return}
  const intro=document.createElement("p");intro.className="muted";intro.textContent="후보 "+ids.length+"곳 · 첫 번째 후보의 주소를 확인합니다. 다른 후보는 필요한 경우에만 주소를 조회하세요.";results.append(intro);
  const candidates=[];
  for(const [i,pid] of ids.entries()){
   const row=document.createElement("div");row.className="item";
   const name=document.createElement("strong");name.textContent="후보 "+(i+1)+" · "+normalized;
   const address=document.createElement("small");address.textContent="주소 미확인";
   const actions=document.createElement("div");actions.className="actions";
   const inspect=document.createElement("button");inspect.type="button";inspect.textContent="주소 확인";
   const choose=document.createElement("button");choose.type="button";choose.textContent="이 장소 선택";choose.disabled=true;
   const link=document.createElement("a");link.textContent="Google Maps에서 확인";link.target="_blank";link.rel="noopener noreferrer";link.href="https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:normalized,query_place_id:pid});
   let checking=false,checked=false;
   const check=async()=>{
    if(checking||checked||token!==activeSearch||!canCall())return;
    checking=true;inspect.disabled=true;address.textContent="주소 확인 중…";
    try{
     const place=new Place({id:pid});await reserve("essentials",true);if(token!==activeSearch||!canCall())return;await place.fetchFields({fields:["formattedAddress"]});
     if(token!==activeSearch||!canCall())return;
     checked=true;address.textContent=place.formattedAddress||"주소 정보 없음 · Google Maps에서 확인하세요.";
     inspect.textContent="주소 확인 완료";choose.disabled=false;
    }catch(e){if(token===activeSearch){address.textContent="주소 조회 실패 · 다시 시도하거나 Google Maps에서 확인하세요.";choose.disabled=true}}
    finally{checking=false;if(token===activeSearch)inspect.disabled=checked}
   };
   inspect.onclick=check;
   choose.onclick=()=>{if(token!==activeSearch||!canCall())return;onChoose(pid);activeSearch++;displayedQuery="";results.replaceChildren();const msg=document.createElement("p");msg.textContent="후보 "+(i+1)+" 연결 완료 · 입력한 장소명으로 등록하세요.";results.append(msg)};
   actions.append(inspect,choose,link);row.append(name,address,actions);results.append(row);candidates.push(check);
  }
  // At most one automatic Details request; other candidates are explicitly inspected.
  await candidates[0]();
 }catch(e){if(token===activeSearch){displayedQuery="";results.textContent="검색 실패: "+(e.message||"API 설정을 확인하세요.")}}
 finally{searchBusy=false;syncSearch()}
}
export function resetAutoSearch(){autoEpoch++;autoQuery="";detailId="";$("auto-results").replaceChildren();$("google-detail").replaceChildren();$("google-names").replaceChildren();syncSearch()}
export function resetSearch(){activeSearch++;displayedQuery="";$("place-results").replaceChildren();syncSearch()}
// Essentials UI Kit only. Google content is displayed by official widgets, never extracted or persisted.
function sheetActive(token){return token===autoEpoch&&canCall()&&$("place-form-panel").open&&!$("trip-editor").hidden}
function widgetError(node,container,token){node.addEventListener("gmp-error",()=>{if(sheetActive(token)&&container.contains(node)){autoQuery="";container.replaceChildren();container.textContent="Google 장소 조회 실패 · UI Kit API 활성화 및 키 제한을 확인하세요."}})}
export async function searchUIKit(query,onChoose){
 const q=query.trim();if(!q||autoBusy||!canCall()||usageMode!=="ready"||autoQuery===q)return;
 resetAutoSearch();const token=autoEpoch,results=$("auto-results");autoBusy=true;syncSearch();results.textContent="Google 장소 검색 중…";
 try{
  const gm=await load();await gm.importLibrary("places");if(!sheetActive(token))return;
  await reserve("uiKit");if(!sheetActive(token))return;
  const list=document.createElement("gmp-place-search");list.setAttribute("selectable","");
  const request=document.createElement("gmp-place-text-search-request");request.setAttribute("max-result-count","5");
  list.append(document.createElement("gmp-place-all-content"),request);
  list.addEventListener("gmp-select",event=>{const pid=event.place?.id;if(!pid||!sheetActive(token)||!results.contains(list))return;onChoose(pid,q);results.replaceChildren();results.textContent="장소 연결 완료 · 아래 등록 또는 수정 적용을 누르세요.";void showGoogleDetails(pid)});
  list.addEventListener("gmp-load",()=>{if(sheetActive(token)&&results.contains(list)&&list.places?.length===0){autoQuery="";results.replaceChildren();results.textContent="검색 결과 없음 · 지역명을 함께 입력하세요."}});
  widgetError(list,results,token);autoQuery=q;results.replaceChildren(list);request.textQuery=q;
 }catch(e){if(sheetActive(token)){autoQuery="";results.textContent=e.message||"검색 실패"}}
 finally{autoBusy=false;syncSearch()}
}
let detailBusy=false,detailId="";
export async function showGoogleDetails(pid){
 if(!pid||detailBusy||!canCall()||usageMode!=="ready"||detailId===pid&&$("google-detail").childElementCount)return;
 const token=autoEpoch,container=$("google-detail"),names=$("google-names");detailBusy=true;detailId=pid;container.textContent="장소 정보 불러오는 중…";names.replaceChildren();
 try{
  const gm=await load(),{Place}=await gm.importLibrary("places");if(!sheetActive(token))return;
  await reserve("uiKit");if(!sheetActive(token))return;
  const card=document.createElement("gmp-place-details-compact");card.setAttribute("orientation","vertical");
  const request=document.createElement("gmp-place-details-place-request");card.append(request,document.createElement("gmp-place-all-content"));widgetError(card,container,token);container.replaceChildren(card);request.place=pid;
  // Both languages are read live, not copied into the editable persisted fields.
  const values=[];
  for(const language of ["ko","ja"]){
   if(!sheetActive(token))return;await reserve("pro");if(!sheetActive(token))return;
   const p=new Place({id:pid,requestedLanguage:language});await p.fetchFields({fields:["displayName","attributions"]});
   if(!sheetActive(token))return;values.push({language,name:p.displayName||"정보 없음",attributions:p.attributions||[]});
  }
  names.replaceChildren();for(const v of values){const p=document.createElement("p");p.textContent=(v.language==="ko"?"한국어 · ":"日本語 · ")+v.name;names.append(p);for(const a of v.attributions){const t=document.createElement("span");t.textContent=a.provider||"";if(a.providerURI){const l=document.createElement("a");l.textContent=t.textContent;l.href=a.providerURI;l.target="_blank";l.rel="noopener noreferrer";names.append(l)}else names.append(t)}}
  const attribution=document.createElement("small");attribution.textContent="Google Maps";names.append(attribution);
 }catch(e){if(sheetActive(token)){names.textContent=e.message||"상세 조회 실패";if(!container.childElementCount)container.textContent="상세 조회 실패"}}
 finally{detailBusy=false}
}
export async function drawRoutes(){
 if(!canCall()||!visible()||!map||routeBusy||rendering)return;
 const token=epoch,legs=legsFor(currentPoints).filter(l=>!samePoint(l));
 const pending=new Map();
 for(const leg of legs){const key=legKey(leg);if(routeResult.get(key)?.ok!==true&&!pending.has(key))pending.set(key,leg)}
 if(!pending.size){syncRoutes();return}
 if(pending.size>20){status("경로 계산은 한 번에 최대 20개 고유 구간입니다.");return}
 if(!confirm(pending.size+"개 미계산 구간의 실제 경로를 요청할까요? Google Maps API 사용량에 반영됩니다."))return;
 routeBusy=true;syncRoutes();
 for(const l of lines)l.setMap(null);
 let processed=0;
 try{
  const gm=await load(),{Route}=await gm.importLibrary("routes");
  for(const [key,leg] of pending){
   if(token!==epoch||!canCall()||!visible())return;
   const previous=routeResult.get(key);
   if(previous){for(const p of previous.polys)p.setMap(null);routeLines=routeLines.filter(p=>!previous.polys.includes(p));routeResult.delete(key)}
   try{
    await reserve("routes",true);if(token!==epoch||!canCall()||!visible())return;
    const {routes}=await Route.computeRoutes({origin:leg.a.pos,destination:leg.b.pos,travelMode:({walking:"WALKING",transit:"TRANSIT",driving:"DRIVING"})[leg.b.mode]||"WALKING",fields:["path"]});
    if(token!==epoch||!canCall())return;
    if(!routes?.length)throw Error("경로 없음");
    const polys=routes[0].createPolylines();for(const poly of polys){poly.setMap(map);routeLines.push(poly)}
    routeResult.set(key,{ok:true,polys});
   }catch{
    if(token!==epoch||!canCall())return;
    const poly=new gm.Polyline({map,path:[leg.a.pos,leg.b.pos],strokeColor:"#999",strokeOpacity:.7,strokeWeight:2});
    routeLines.push(poly);routeResult.set(key,{ok:false,polys:[poly]});
   }
   processed++;status("실제 경로 계산 "+processed+"/"+pending.size);
  }
 }catch(e){if(token===epoch)status("경로 요청 실패: "+(e.message||"Routes API 설정을 확인하세요."))}
 finally{
  routeBusy=false;
  if(token===epoch){
   const unique=new Set(legs.map(legKey)),success=[...unique].filter(k=>routeResult.get(k)?.ok===true).length;
   const failed=[...unique].filter(k=>routeResult.get(k)?.ok===false).length;
   const remaining=unique.size-success-failed;
   // Restore straight lines for legs not yet processed, while keeping computed routes.
   let lineIdx=0;
   for(let i=1;i<currentPoints.length;i++){
    const a=currentPoints[i-1],b=currentPoints[i];if(!a.pos||!b.pos)continue;
    lines[lineIdx++]?.setMap(routeResult.has(legKey({a,b}))?null:map);
   }
   status("실제 경로 "+success+"개 · 실패 "+failed+"개 · 미계산 "+remaining+"개 (회색/직선) · 대중교통은 계산 시각 기준");
  }
  syncRoutes();
 }
}
