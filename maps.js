// Shared browser key is read from Firestore after server-confirmed authorization.
// It is not a secret credential; never persist it in localStorage or source control.
const $=id=>document.getElementById(id);
let loader=null, loadedKey="", browserKey="", configStatus="지도 설정 확인 중…", authFailed=false;
let map=null, markers=[], lines=[], routeLines=[], epoch=0, currentPoints=[], lastSignature="", info=null;
let usageGate=null, usageMode="pending", autoEpoch=0, autoBusy=false, autoQuery="", autoTimer=null;
export function setUsageGate(fn,mode="ready"){usageGate=fn;usageMode=mode;syncSearch()}
async function reserve(sku,legacy=false){
 if(usageMode==="legacy"&&legacy)return;
 if(usageMode!=="ready"||!usageGate)throw Error("API 사용량 설정을 먼저 연결하세요. 더보기 → API 사용량");
 await usageGate(sku);
}
let markerHandler=null, routeHandler=null, focusedIndex=-1, follow=true, mapScope="", markerByIndex=new Map(), legOverlays=new Map(),activeNameOverlay=null;
let panTimer=null,manualMapUntil=0,mapDragging=false,panTicket=0;
export function cancelFocusPan(){if(panTimer!==null)clearTimeout(panTimer);panTimer=null;panTicket++}
function pauseMapFollow(ms=1200){cancelFocusPan();manualMapUntil=Date.now()+ms}
function queueFocusPan(index,adjustZoom=true){
 cancelFocusPan();
 if(!follow||!visible()||mapDragging||Date.now()<manualMapUntil||!map||!currentPoints[index]?.pos)return;
 const ticket=panTicket,token=epoch,uid=currentPoints[index].stopUid;
 panTimer=setTimeout(()=>{panTimer=null;if(ticket!==panTicket||token!==epoch||!visible()||!canCall()||!follow||mapDragging||Date.now()<manualMapUntil||focusedIndex!==index||currentPoints[index]?.stopUid!==uid)return;const pos=currentPoints[index]?.pos;if(!pos)return;const center=map.getCenter?.();const lat=typeof center?.lat==="function"?center.lat():center?.lat,lng=typeof center?.lng==="function"?center.lng():center?.lng;if(adjustZoom&&map.getZoom()!==16)map.setZoom(16);if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat-pos.lat)<.000001&&Math.abs(lng-pos.lng)<.000001)return;map.panTo(pos)},200);
}
function wireMapGestures(){
 map.addListener("dragstart",()=>{mapDragging=true;pauseMapFollow()});
 map.addListener("dragend",()=>{mapDragging=false;pauseMapFollow()});
 const surface=$("map");
 surface.addEventListener("pointerdown",()=>pauseMapFollow(),{passive:true,capture:true});
 surface.addEventListener("pointerup",()=>pauseMapFollow(),{passive:true,capture:true});
 surface.addEventListener("pointercancel",()=>pauseMapFollow(),{passive:true,capture:true});
 surface.addEventListener("wheel",()=>pauseMapFollow(),{passive:true,capture:true});
 surface.addEventListener("touchmove",e=>{if(e.touches.length>1)pauseMapFollow()},{passive:true,capture:true});
 surface.addEventListener("keydown",e=>{if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","+","-","="].includes(e.key))pauseMapFollow()},true);
}
export function setRouteHandler(fn){routeHandler=fn}
function notifyRoutes(){routeHandler?.(currentPoints.map((p,i)=>({uid:p.stopUid,route:i&&currentPoints[i-1].pos&&p.pos?(samePoint({a:currentPoints[i-1],b:p})?{ok:true,mode:p.mode,duration:0,distance:0,groups:[],transfers:null}:routeResult.get(legKey({a:currentPoints[i-1],b:p}))?.summary||null):null})),mapScope,currentPoints.map(p=>[p.stopUid,p.id,p.lat,p.lon,p.placeId,p.mode,p.departureAt||""]))}
export function setFollow(value){follow=!!value;cancelFocusPan();if(follow){manualMapUntil=0;queueFocusPan(focusedIndex)}}
export function fitMap(){cancelFocusPan();if(map&&visible()&&window.google?.maps)fitCurrent(window.google.maps)}
// Layout-only resize: no drawMap, no place lookups, no route scheduler.
export function resizeMap(){const gm=window.google?.maps;if(!map||!gm||!visible())return;gm.event?.trigger(map,"resize");activeNameOverlay?.draw()}
function pinIcon(gm,active,done){return {path:gm.SymbolPath.CIRCLE,scale:active?16:11,fillColor:done?"#87958d":active?"#205b49":"#527e6d",fillOpacity:1,strokeColor:"#fff",strokeWeight:2,labelOrigin:new gm.Point(0,0)}}
// DOM overlay offsets are real CSS pixels, independent of the symbol scale.
// Keep the entire name label outside the active numbered marker, even at map edges.
function nameLabelPlacement(x,y,width,height,labelWidth,labelHeight){
 const gap=29,edge=4;
 if(![x,y,width,height,labelWidth,labelHeight].every(Number.isFinite)||width<=0||height<=0||x<0||y<0||x>width||y>height)return null;
 const above=y-gap-labelHeight>=edge,below=y+gap+labelHeight<=height-edge;
 const side=above?"above":below?"below":null;
 // In a very small viewport with neither side available, hide rather than overlap the pin.
 if(!side)return null;
 const half=Math.min(labelWidth/2,Math.max(0,(width-2*edge)/2));
 const center=Math.max(edge+half,Math.min(width-edge-half,x));
 return {side,dx:center-x,dy:side==="above"?-gap:gap};
}
function createNameOverlay(gm){
 const overlay=new gm.OverlayView();
 let node=null,position=null,name="";
 overlay.onAdd=function(){
  node=document.createElement("div");node.className="active-place-label";node.textContent=name;node.setAttribute("aria-hidden","true");
  node.style.visibility="hidden";this.getPanes().floatPane.appendChild(node);
 };
 overlay.draw=function(){
  if(!node)return;
  const projection=this.getProjection(),surface=map?.getDiv();
  if(!position||!projection||!surface||!visible()){node.style.visibility="hidden";return}
  const latLng=new gm.LatLng(position.lat,position.lng);
  const pixel=projection.fromLatLngToDivPixel(latLng),screen=projection.fromLatLngToContainerPixel(latLng);
  if(!pixel||!screen){node.style.visibility="hidden";return}
  node.style.maxWidth=Math.max(0,Math.min(230,surface.clientWidth-8))+"px";
  const place=nameLabelPlacement(screen.x,screen.y,surface.clientWidth,surface.clientHeight,node.offsetWidth,node.offsetHeight);
  if(!place){node.style.visibility="hidden";return}
  node.style.left=pixel.x+place.dx+"px";node.style.top=pixel.y+place.dy+"px";
  node.dataset.side=place.side;
  node.style.visibility="visible";
 };
 overlay.onRemove=function(){node?.remove();node=null};
 overlay.setPlace=function(pos,text){
  position=pos||null;name=String(text||"").slice(0,45);
  if(node&&node.textContent!==name)node.textContent=name;
  this.draw();
 };
 return overlay;
}
export function focusMap(index,pan=true,explicit=false){
 const changed=focusedIndex!==index;if(changed)cancelFocusPan();focusedIndex=index;
 const gm=window.google?.maps;if(!map||!gm||!visible())return;
 for(const [i,m] of markerByIndex){const p=currentPoints[i];m.setTitle(p.name);m.setIcon(pinIcon(gm,i===index,p.done));m.setLabel({text:String(i+1),color:"#fff",fontSize:i===index?"15px":"11px",fontWeight:"700"});m.setZIndex(i===index?1000:10)}
 const p=currentPoints[index];$("map-focus").textContent=p?(index+1)+" / "+currentPoints.length+" · "+p.name:"";
 if(p?.pos){if(!activeNameOverlay){activeNameOverlay=createNameOverlay(gm);activeNameOverlay.setPlace(p.pos,p.name);activeNameOverlay.setMap(map)}else activeNameOverlay.setPlace(p.pos,p.name)}else activeNameOverlay?.setPlace(null,"");
 if(p?.pos&&pan&&(changed||explicit)){if(explicit&&!mapDragging)manualMapUntil=0;queueFocusPan(index,changed)}
 for(const [i,items] of legOverlays){const active=index>0&&i===index;for(const item of items){if(item.kind==="line"){const style=routeLineStyle(item.color,item.pattern,active);item.obj.setOptions(style.main);item.casing.setOptions(style.casing);item.edge.setOptions(style.edge)}else item.obj.setVisible(active)}}
}
function scheduleAuto(){if(usageMode==="ready"&&visible()&&!routeBusy&&!rendering)void drawRoutes(false)}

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
function syncSearch(){ $("place-search").disabled=!canCall()||searchBusy;$("auto-search").disabled=autoBusy||searchBusy; }
function legsFor(points){
 return points.slice(1).map((b,i)=>({a:points[i],b,i})).filter(x=>x.a.pos&&x.b.pos);
}
function legKey({a,b}){return JSON.stringify([a.pos.lat,a.pos.lng,b.pos.lat,b.pos.lng,b.mode||"walking",b.mode==="transit"?b.departureAt||"":""])}
function samePoint({a,b}){return a.pos.lat===b.pos.lat&&a.pos.lng===b.pos.lng}
function syncRoutes(){
 const b=$("draw-routes"),legs=legsFor(currentPoints).filter(l=>!samePoint(l));
 const pending=legs.some(l=>routeResult.get(legKey(l))?.ok!==true);
 b.disabled=!canCall()||routeBusy||!!rendering||!legs.length;
 b.textContent=routeBusy?"경로 계산 중…":pending?"경로 조회 / 재시도":"경로 새로고침";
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
 markers=[];lines=[];routeLines=[];markerByIndex.clear();legOverlays.clear();if(activeNameOverlay){activeNameOverlay.setMap(null);activeNameOverlay=null}info?.close();
}
export function clearMap(){
 resetAutoSearch();cancelFocusPan();mapDragging=false;manualMapUntil=0;
 epoch++;activeSearch++;displayedQuery="";currentPoints=[];lastSignature="";rendering=null;routeResult.clear();wantedLocations.clear();needsFit=false;
 mapScope="";focusedIndex=-1;notifyRoutes();clearOverlays();if(map){map.setCenter({lat:20,lng:0});map.setZoom(2)}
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
export async function drawMap(stops,scope=""){
 if(!visible())return;
 const signature=JSON.stringify([scope,stops.map(s=>[s.id,s.stopUid,s.lat,s.lon,s.placeId,s.mode,s.mode==="transit"?s.departureAt||"":""])]);
 if(rendering?.signature===signature){await rendering.task;if(lastSignature===signature&&visible())return drawMap(stops,scope);return}
 if(signature===lastSignature&&map){currentPoints=currentPoints.map((p,i)=>({...stops[i],pos:p.pos}));const gm=window.google?.maps;gm?.event?.trigger(map,"resize");if(needsFit&&gm)fitCurrent(gm);focusMap(focusedIndex,false);notifyRoutes();scheduleAuto();return}
 if(!getKey()){status(configStatus);return}
 cancelFocusPan();const token=++epoch;
 wantedLocations=new Set(stops.filter(p=>!valid(p)&&p.placeId).map(locationKey));
 // Only reuse locations currently displayed by this map. No disk/Firestore cache.
 const displayed=new Map(currentPoints.filter(p=>p.pos&&!valid(p)&&p.placeId).map(p=>[locationKey(p),p.pos]));
 const previous=mapScope===scope?new Map(routeResult):new Map();mapScope=scope;
 clearOverlays();currentPoints=[];lastSignature="";routeResult.clear();notifyRoutes();
 const work=(async()=>{
  status("Google Maps 불러오는 중…");
  try{
   const gm=await load();await gm.importLibrary("maps");
   if(token!==epoch||!canCall()||!visible())return;
   if(!map){await reserve("maps",true);if(token!==epoch||!canCall()||!visible())return;map=new gm.Map($("map"),{center:{lat:20,lng:0},zoom:2,streetViewControl:false,mapTypeControl:false,fullscreenControl:false,gestureHandling:"greedy"});info=new gm.InfoWindow();wireMapGestures()}
   const coords=await Promise.all(stops.map(async p=>{
    if(valid(p))return {lat:p.lat,lng:p.lon};
    if(displayed.has(locationKey(p)))return displayed.get(locationKey(p));
    try{return await position(p,gm,token)}catch{return null}
   }));
   if(token!==epoch||!canCall())return;
   // If a tab was hidden while fetching, keep its displayed result ready, without another API request.
   let count=0;
   currentPoints=stops.map((p,i)=>({...p,pos:coords[i]}));
   for(const leg of legsFor(currentPoints)){const key=legKey(leg);if(previous.has(key))routeResult.set(key,previous.get(key))}
   coords.forEach((pos,i)=>{
    if(!pos)return;
    count++;
    const marker=new gm.Marker({map,position:pos,icon:pinIcon(gm,i===focusedIndex,stops[i].done),label:{text:String(i+1),color:"#fff",fontWeight:"700",fontSize:"11px"},title:stops[i].name});
    marker.addListener("click",()=>{if(!visible()||!canCall())return;const p=currentPoints[i];if(!p)return;if(markerHandler){markerHandler(p.id,p.stopUid,i);return}const node=document.createElement("div");node.textContent=p.name;info.setContent(node);info.open({map,anchor:marker})});
    markers.push(marker);markerByIndex.set(i,marker);
   });
   renderRouteOverlays(gm);fitCurrent(gm);focusMap(focusedIndex,false);if(focusedIndex>=0)queueFocusPan(focusedIndex);notifyRoutes();
   lastSignature=signature;
   status(count+" / "+stops.length+"개 장소 · 실제 경로는 현재 조회 시각 기준");
  }catch(e){if(token===epoch){lastSignature="";status("지도 오류: "+(e.message||"API 설정을 확인하세요."))}}
 })();
 rendering={signature,task:work};syncRoutes();
 try{await work}finally{if(rendering?.task===work){rendering=null;syncRoutes();scheduleAuto()}}
}
// Keep Text Search strictly IDs-only. Address and location are Essentials Place Details.
function searchDeadline(promise,ms=12000){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("검색 응답 시간 초과 · 다시 시도하세요.")),ms)})]).finally(()=>clearTimeout(timer))}
export async function findPlaces(query, onChoose, options={}){
 const normalized=query.trim(),results=options.results||$("place-results");
 if(!normalized||searchBusy||!canCall()||!options.results&&displayedQuery===normalized)return;
 const token=++activeSearch, presentSearch=()=>token===activeSearch&&(!options.present||options.present()), validSearch=()=>presentSearch()&&canCall()&&(!options.valid||options.valid());
 displayedQuery="";searchBusy=true;syncSearch();results.replaceChildren();
 results.textContent="후보 장소 검색 중…";
 try{
  const gm=await searchDeadline(load(),22000),{Place}=await searchDeadline(gm.importLibrary("places"));
  if(!validSearch())return;
  const {places}=await searchDeadline(Place.searchByText({textQuery:normalized,fields:["id"],maxResultCount:5,language:"ko"}));
  if(!validSearch()||$("trip-editor").hidden)return;
  displayedQuery=normalized;results.replaceChildren();
  const ids=[...new Set((places||[]).map(p=>p.id).filter(Boolean))].slice(0,5);
  if(!ids.length){results.textContent="검색 결과가 없습니다. 도시명이나 주소를 함께 입력해 보세요.";return}
  const intro=document.createElement("p");intro.className="muted";intro.textContent="후보 "+ids.length+"곳 · "+(options.results?"Google Maps에서 장소를 확인한 뒤 선택하세요. 주소 확인은 선택 사항입니다.":"첫 번째 후보의 주소를 확인합니다. 다른 후보는 필요한 경우에만 주소를 조회하세요.");results.append(intro);
  const candidates=[];
  for(const [i,pid] of ids.entries()){
   const row=document.createElement("div");row.className="item";
   const name=document.createElement("strong");name.textContent="후보 "+(i+1)+" · "+normalized;
   const address=document.createElement("small");address.textContent="주소 미확인";
   const actions=document.createElement("div");actions.className="actions";
   const inspect=document.createElement("button");inspect.type="button";inspect.textContent="주소 확인";
   const choose=document.createElement("button");choose.type="button";choose.textContent="이 장소 선택";choose.disabled=!options.results;
   if(options.results&&usageMode!=="ready"){inspect.disabled=true;inspect.title="사용량 집계 연결이 필요합니다."}
   const link=document.createElement("a");link.textContent="Google Maps에서 확인";link.target="_blank";link.rel="noopener noreferrer";link.href="https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query:normalized,query_place_id:pid});
   let checking=false,checked=false;
   const check=async()=>{
    if(checking||checked||!validSearch()||options.results&&usageMode!=="ready")return;
    checking=true;inspect.disabled=true;address.textContent="주소 확인 중…";
    try{
     const place=new Place({id:pid});await searchDeadline(reserve("essentials",!options.results));if(!validSearch())return;await searchDeadline(place.fetchFields({fields:["formattedAddress"]}));
     if(!validSearch())return;
     checked=true;address.textContent=place.formattedAddress||"주소 정보 없음 · Google Maps에서 확인하세요.";
     inspect.textContent="주소 확인 완료";choose.disabled=false;
    }catch(e){if(validSearch()){address.textContent="주소 조회 실패 · 다시 시도하거나 Google Maps에서 확인하세요.";choose.disabled=!options.results}}
    finally{checking=false;if(validSearch())inspect.disabled=checked}
   };
   inspect.onclick=check;
   choose.onclick=()=>{if(!validSearch())return;if(options.results&&!checked&&!confirm("Google Maps에서 이 후보가 맞는지 확인하셨나요?"))return;onChoose(pid);activeSearch++;displayedQuery="";results.replaceChildren();const msg=document.createElement("p");msg.textContent="후보 "+(i+1)+" 연결 완료 · 입력한 장소명으로 등록하세요.";results.append(msg)};
   actions.append(inspect,choose,link);row.append(name,address,actions);results.append(row);candidates.push(check);
  }
  // At most one automatic Details request; other candidates are explicitly inspected.
  if(!options.results||usageMode==="ready")await candidates[0]();
 }catch(e){if(presentSearch()){displayedQuery="";results.textContent="검색 실패: "+(e.message||"API 설정을 확인하세요.");options.onError?.(results)}}
 finally{searchBusy=false;syncSearch()}
}
export function resetAutoSearch(){autoEpoch++;if(autoTimer!==null)clearTimeout(autoTimer);autoTimer=null;autoQuery="";detailId="";$("auto-results").replaceChildren();$("google-detail").replaceChildren();$("google-names").replaceChildren();syncSearch()}
export function resetSearch(){activeSearch++;displayedQuery="";$("place-results").replaceChildren();syncSearch()}
// Essentials UI Kit only. Google content is displayed by official widgets, never extracted or persisted.
function sheetActive(token){return token===autoEpoch&&canCall()&&$("place-form-panel").open&&!$("trip-editor").hidden}
function widgetError(node,container,token){node.addEventListener("gmp-error",()=>{if(sheetActive(token)&&container.contains(node)){autoQuery="";container.replaceChildren();container.textContent="Google 장소 조회 실패 · UI Kit API 활성화 및 키 제한을 확인하세요."}})}
// A visible fallback is always available; the IDs-only request itself is free.
function fallbackAction(container,label,run){
 const btn=document.createElement("button");btn.type="button";btn.className="search-fallback";btn.textContent=label;btn.onclick=run;container.append(btn);return btn;
}
export async function searchUIKit(query,onChoose){
 const q=query.trim(),results=$("auto-results");
 if(!q||autoBusy||searchBusy)return;
 resetAutoSearch();resetSearch();const token=autoEpoch;
 if(!canCall()){results.textContent=authFailed?"Google Maps 인증 실패 · API 키 및 결제 설정 확인":configStatus||"지도 설정 또는 인증을 확인하세요.";return}
 const present=()=>token===autoEpoch&&$("place-form-panel").open&&!$("trip-editor").hidden&&!$("planner").hidden;
 const live=()=>present()&&canCall();
 const fallback=()=>{
  if(!live()||searchBusy)return;
  if(autoTimer!==null)clearTimeout(autoTimer);autoTimer=null;autoEpoch++;autoQuery="";
  const fallbackToken=autoEpoch;
  const present=()=>fallbackToken===autoEpoch&&$("place-form-panel").open&&!$("trip-editor").hidden&&!$("planner").hidden;
  const valid=()=>present()&&canCall();
  void findPlaces(q,pid=>onChoose(pid,q),{results,valid,present,onError:node=>fallbackAction(node,"다시 검색",()=>void searchUIKit(q,onChoose))});
 };
 if(usageMode!=="ready"){fallback();return}
 autoBusy=true;syncSearch();results.textContent="Google 장소 검색 중…";fallbackAction(results,"일반 장소 검색",fallback);
 const fail=message=>{
  if(!present())return;
  if(autoTimer!==null)clearTimeout(autoTimer);autoTimer=null;autoQuery="";autoBusy=false;syncSearch();
  results.textContent=message+" · 일반 검색을 사용할 수 있습니다.";
  fallbackAction(results,"일반 장소 검색",fallback);
 };
 try{
  const gm=await searchDeadline(load(),22000);await searchDeadline(gm.importLibrary("places"));if(!live())return;
  if(typeof customElements!=="undefined"&&!customElements.get("gmp-place-search")){await searchDeadline(customElements.whenDefined("gmp-place-search"),5000)}
  if(!live())return;
  await searchDeadline(reserve("uiKit"));if(!live())return;
  const list=document.createElement("gmp-place-search");list.setAttribute("selectable","");
  const request=document.createElement("gmp-place-text-search-request");request.setAttribute("max-result-count","5");list.append(document.createElement("gmp-place-all-content"),request);
  const hint=document.createElement("p");hint.className="muted";hint.textContent="Google 검색 결과 불러오는 중…";
  list.addEventListener("gmp-select",event=>{
   const pid=event.place?.id;if(!pid||!live()||!results.contains(list))return;
   if(autoTimer!==null)clearTimeout(autoTimer);autoTimer=null;
   onChoose(pid,q);results.replaceChildren();results.textContent="장소 연결 완료 · 아래 등록 또는 수정 적용을 누르세요.";void showGoogleDetails(pid);
  });
  list.addEventListener("gmp-load",()=>{
   if(!live()||!results.contains(list))return;
   if(autoTimer!==null)clearTimeout(autoTimer);autoTimer=null;
   if(list.places?.length===0){fail("검색 결과 없음");return}
   hint.textContent="검색 결과를 선택하세요. 결과가 표시되지 않으면 일반 검색을 이용하세요.";
  });
  list.addEventListener("gmp-error",()=>{if(live()&&results.contains(list))fail("Google UI Kit 검색 실패 · API 활성화와 키 제한 확인 필요")});
  autoQuery=q;results.replaceChildren(hint,list);fallbackAction(results,"일반 장소 검색",fallback);
  autoTimer=setTimeout(()=>{if(live()&&results.contains(list))fail("Google UI Kit 응답 시간 초과")},12000);
  request.textQuery=q;
 }catch(e){if(present())fail(e.message||"검색 실패")}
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
// Route data lives only in the active map view. Never write it to a draft or browser storage.
function routeType(step,mode){
 const vehicle=String(step?.transitDetails?.transitLine?.vehicle?.vehicleType||"").toUpperCase();
 if(step?.travelMode==="TRANSIT"||step?.transitDetails||!step&&mode==="transit"){
  if(vehicle.includes("BUS"))return ["버스","#2469b0","bus"];
  if(vehicle==="SUBWAY"||vehicle==="METRO_RAIL")return ["지하철","#b36a13","subway"];
  if(/RAIL|TRAIN|TRAM|MONORAIL/.test(vehicle))return ["철도","#487b32","rail"];
  return ["대중교통","#31637c","transit"];
 }
 if(step?.travelMode==="WALKING"||mode==="walking")return ["도보","#176b56","walk"];
 return ["차량","#5255a5","car"];
}
function finite(n){return Number.isFinite(n)&&n>=0?n:null}
function pathArray(path){if(!Array.isArray(path)||path.length<2)return null;const points=path.map(p=>({lat:typeof p.lat==="function"?p.lat():p.lat,lng:typeof p.lng==="function"?p.lng():p.lng}));return points.every(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng))?points:null}
function summarizeRoute(route,mode){
 const steps=(route.legs||[]).flatMap(l=>l.steps||[]);
 const segments=steps.map(step=>{
  const [type,fallback,kind]=routeType(step,mode),t=step.transitDetails,line=t?.transitLine;
  const color=/^#[0-9a-f]{6}$/i.test(line?.color||"")?line.color:fallback;
  return {type,kind,color,line:line?.shortName||line?.name||"",duration:finite(step.staticDurationMillis),distance:finite(step.distanceMeters),from:t?.departureStop?.name||"",to:t?.arrivalStop?.name||"",headsign:t?.headsign||"",departure:t?.departureTime instanceof Date?t.departureTime.getTime():null,arrival:t?.arrivalTime instanceof Date?t.arrivalTime.getTime():null,agency:(line?.agencies||[]).map(a=>({name:a.name||"",url:String(a.url||"")})),path:pathArray(step.path)};
 });
 const rides=segments.filter(s=>["bus","subway","rail","transit"].includes(s.kind));
 let transfers=rides.length?rides.length-1:0;
 // Merge consecutive walking instructions into a single readable segment.
 const groups=[];for(const s of segments){const prev=groups.at(-1);if(s.kind==="walk"&&prev?.kind==="walk"){prev.duration=prev.duration===null||s.duration===null?null:prev.duration+s.duration;prev.distance=prev.distance===null||s.distance===null?null:prev.distance+s.distance}else groups.push({...s,path:undefined})}
 const fare=route.localizedValues?.transitFare||"";
 return {ok:true,mode,duration:finite(route.durationMillis),distance:finite(route.distanceMeters),segments,groups,transfers:mode==="transit"&&rides.length?transfers:null,path:pathArray(route.path),fare:typeof fare==="string"?fare:"",warnings:(route.warnings||[]).map(String),attributions:rides.flatMap(s=>s.agency),computedAt:Date.now()};
}
// Draw a high-contrast casing and edge under every route. Preserve official transit colors,
// including light colors, by separating them from the base map with a dark edge and white halo.
function routeLineStyle(color,pattern,active){
 const z=active?30:4,weight=active?6:5,opacity=active?1:.94;
 const dashed=pattern!=="solid",unknown=pattern==="unknown";
 const symbol=unknown?"M 0,-.45 0,.45":"M 0,-2 0,2";
 const repeat=unknown?"12px":"19px";
 const icon=(c,w)=>[{icon:{path:symbol,strokeColor:c,strokeOpacity:1,strokeWeight:w,scale:2},offset:"0",repeat}];
 return {
  casing:{strokeColor:"#ffffff",strokeOpacity:dashed?0:1,strokeWeight:weight+5,zIndex:z,icons:dashed?icon("#ffffff",weight+5):[]},
  edge:{strokeColor:"#29433c",strokeOpacity:dashed?0:.9,strokeWeight:weight+2,zIndex:z+1,icons:dashed?icon("#29433c",weight+2):[]},
  main:{strokeColor:color,strokeOpacity:dashed?0:opacity,strokeWeight:weight,zIndex:z+2,icons:dashed?icon(color,weight):[]}
 };
}
function lineOverlay(gm,path,color,pattern,index){
 const style=routeLineStyle(color,pattern,false);
 const make=opts=>new gm.Polyline({map,path,clickable:false,...opts});
 const casing=make(style.casing),edge=make(style.edge),obj=make(style.main);
 routeLines.push(casing,edge,obj);const list=legOverlays.get(index)||[];list.push({kind:"line",obj,casing,edge,color,pattern});legOverlays.set(index,list)
}
function labelOverlay(gm,pos,text,color,index,small=false){
 if(!pos||!text)return;
 const obj=new gm.Marker({map,position:pos,clickable:false,visible:false,zIndex:200,icon:{path:gm.SymbolPath.CIRCLE,scale:small?5:0,fillColor:"#fff",fillOpacity:1,strokeColor:color,strokeWeight:2,labelOrigin:new gm.Point(0,small?-15:-13)},label:{text,color:"#163d39",fontSize:small?"11px":"12px",fontWeight:"700",className:"route-map-label"}});
 routeLines.push(obj);const list=legOverlays.get(index)||[];list.push({kind:"label",obj});legOverlays.set(index,list)
}
function minutes(ms){return !Number.isFinite(ms)?"시간 미제공":ms===0?"0분":Math.max(1,Math.round(ms/60000))+"분"}
function renderRouteOverlays(gm){
 for(const o of routeLines)o.setMap(null);routeLines=[];legOverlays.clear();
 for(const leg of legsFor(currentPoints)){
  const i=leg.i+1;if(samePoint(leg))continue;
  const r=routeResult.get(legKey(leg))?.summary;
  const midpoint=path=>path[Math.floor(path.length/2)];
  const unknown=()=>{lineOverlay(gm,[leg.a.pos,leg.b.pos],"#737c82","unknown",i)};
  if(!r?.ok){unknown();continue}
  const hasSteps=r.segments.length&&r.segments.every(s=>s.path);
  if(hasSteps){
   // Combine consecutive walking steps for one readable duration label, not one per turn.
   const grouped=[];
   for(const seg of r.segments){const prev=grouped.at(-1);if(seg.kind==="walk"&&prev?.kind==="walk"){prev.path=prev.path.concat(seg.path);prev.duration=prev.duration===null||seg.duration===null?null:prev.duration+seg.duration}else grouped.push({...seg,path:[...seg.path]})}
   for(const seg of grouped){
    lineOverlay(gm,seg.path,seg.color,seg.kind==="walk"?"walk":"solid",i);
    if(seg.from)labelOverlay(gm,seg.path[0],seg.from,seg.color,i,true);
    if(seg.to)labelOverlay(gm,seg.path.at(-1),seg.to,seg.color,i,true);
    if(grouped.length>1)labelOverlay(gm,midpoint(seg.path),seg.type+(seg.line?" "+seg.line:"")+" "+minutes(seg.duration),seg.color,i)
   }
  }else if(r.path){lineOverlay(gm,r.path,routeType(null,r.mode)[1],r.mode==="walking"?"walk":"solid",i)}
  else{unknown();continue}
  const path=r.path||r.segments.find(s=>s.path)?.path;
  if(path)labelOverlay(gm,midpoint(path),(r.mode==="transit"?"대중교통":r.mode==="walking"?"도보":"차량")+" "+minutes(r.duration),"#266b58",i);
 }
 focusMap(focusedIndex,false)
}
export async function drawRoutes(manual=true){
 if(!canCall()||!visible()||!map||routeBusy||rendering)return;
 if(!manual&&usageMode!=="ready")return;
 const token=epoch,legs=legsFor(currentPoints).filter(l=>!samePoint(l));
 const pending=new Map();
 for(const leg of legs){const key=legKey(leg);if(!routeResult.has(key)||(manual&&routeResult.get(key)?.ok!==true))pending.set(key,leg)}
 if(manual&&!pending.size&&legs.length){for(const leg of legs)pending.set(legKey(leg),leg)}
 if(!pending.size){syncRoutes();return}
 if(pending.size>20){status("경로 계산은 한 번에 최대 20개 고유 구간입니다. 일정을 나누세요.");return}
 if(manual&&!confirm(pending.size+"개 구간의 실제 경로를 조회할까요?"))return;
 routeBusy=true;syncRoutes();let processed=0;
 try{
  const gm=await load(),{Route}=await gm.importLibrary("routes");
  for(const [key,leg] of pending){
   if(token!==epoch||!canCall()||!visible())return;
   try{
    const mode=leg.b.mode||"walking";
    const fields=["path","durationMillis","distanceMeters","legs","warnings"];
    if(mode==="transit")fields.push("localizedValues");
    const request={origin:leg.a.pos,destination:leg.b.pos,travelMode:({walking:"WALKING",transit:"TRANSIT",driving:"DRIVING"})[mode]||"WALKING",fields};
    if(mode==="driving")request.routingPreference="TRAFFIC_UNAWARE";
    if(mode==="transit"&&leg.b.departureAt){const t=Date.parse(leg.b.departureAt),now=Date.now();if(!Number.isFinite(t)||t<now-7*86400000||t>now+100*86400000)throw Error("출발 시각은 조회일 기준 과거 7일~미래 100일 이내만 지원합니다.");request.departureTime=new Date(t)}
    await reserve("routes",true);if(token!==epoch||!canCall()||!visible())return;
    const {routes}=await Route.computeRoutes(request);
    if(token!==epoch||!canCall())return;
    if(!routes?.length)throw Error("경로 없음");
    routeResult.set(key,{ok:true,summary:{...summarizeRoute(routes[0],mode),departureAt:request.departureTime?.toISOString()||""}});
   }catch(e){
    if(token!==epoch||!canCall())return;
    routeResult.set(key,{ok:false,summary:{ok:false,mode:leg.b.mode,error:e?.message||"경로 조회 실패"}});
   }
   processed++;renderRouteOverlays(gm);notifyRoutes();status("실제 경로 계산 "+processed+"/"+pending.size);
  }
 }catch(e){if(token===epoch)status("경로 요청 실패: "+(e.message||"Routes API 설정을 확인하세요."))}
 finally{
  routeBusy=false;
  if(token===epoch){const unique=new Set(legs.map(legKey)),success=[...unique].filter(k=>routeResult.get(k)?.ok===true).length;status("실제 경로 "+success+"/"+unique.size+"구간 · 회색 짧은 점선은 실패/미조회 · 대중교통은 조회/설정 시각 기준");notifyRoutes()}
  syncRoutes();if(token!==epoch)scheduleAuto()
 }
}
