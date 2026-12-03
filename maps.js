// Shared browser key is read from Firestore after server-confirmed authorization.
// It is not a secret credential; never persist it in localStorage or source control.
const $=id=>document.getElementById(id);
let loader=null, loadedKey="", browserKey="", configStatus="지도 설정 확인 중…", authFailed=false;
let map=null, markers=[], lines=[], routeLines=[], epoch=0, currentPoints=[], lastSignature="", info=null;
let activeSearch=0;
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
 $("place-search").disabled=!browserKey;
 $("draw-routes").disabled=true;
 if(!browserKey)clearMap();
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
  window.gm_authFailure=()=>{authFailed=true;clearTimeout(timer);const msg="Google Maps 인증 실패 · API 제한, 결제 계정 및 키를 확인하세요.";status(msg);$("map-config-status").textContent=msg;reject(Error("지도 인증 실패"))};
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
export function clearMap(){epoch++;activeSearch++;currentPoints=[];lastSignature="";clearOverlays();if(map){map.setCenter({lat:20,lng:0});map.setZoom(2)}$("place-results").replaceChildren();status("여행을 선택하세요.")}
const valid=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon);
async function position(p,gm){
 if(p.placeId){
  const {Place}=await gm.importLibrary("places");
  const place=new Place({id:p.placeId});
  await place.fetchFields({fields:["location"]});
  if(place.location)return place.location.toJSON();
 }
 return valid(p)?{lat:p.lat,lng:p.lon}:null;
}
export async function drawMap(stops){
 if($("planner").hidden||$("trip-editor").hidden||$("map-pane").hidden)return;
 const signature=JSON.stringify(stops.map(s=>[s.name,s.lat,s.lon,s.placeId,s.mode]));
 if(signature===lastSignature&&map){window.google?.maps?.event?.trigger(map,"resize");return}
 lastSignature=signature;
 const token=++epoch;clearOverlays();currentPoints=[];$("draw-routes").disabled=true;
 if(!getKey()){lastSignature="";status(configStatus);return}
 status("Google Maps 불러오는 중…");
 try{
  const gm=await load();await gm.importLibrary("maps");
  if(token!==epoch||!getKey()||authFailed)return;
  if($("map-pane").hidden){lastSignature="";return}
  if(!map){map=new gm.Map($("map"),{center:{lat:20,lng:0},zoom:2,streetViewControl:false,mapTypeControl:false});info=new gm.InfoWindow()}
  const coords=await Promise.all(stops.map(async p=>{try{return await position(p,gm)}catch{return valid(p)?{lat:p.lat,lng:p.lon}:null}}));
  if(token!==epoch||!getKey()||authFailed)return;
  if($("map-pane").hidden){lastSignature="";return}
  const bounds=new gm.LatLngBounds();let count=0;
  currentPoints=stops.map((s,i)=>({...s,pos:coords[i]}));
  coords.forEach((pos,i)=>{
   if(!pos)return;
   count++;bounds.extend(pos);
   const marker=new gm.Marker({map,position:pos,label:String(i+1),title:stops[i].name});
   marker.addListener("click",()=>{const node=document.createElement("div");node.textContent=stops[i].name;info.setContent(node);info.open({map,anchor:marker})});
   markers.push(marker);
   if(i&&coords[i-1])lines.push(new gm.Polyline({map,path:[coords[i-1],pos],strokeColor:"#266b58",strokeOpacity:.65,strokeWeight:3}));
  });
  if(count===1){map.setCenter(bounds.getCenter());map.setZoom(15)}else if(count>1)map.fitBounds(bounds,32);else{map.setCenter({lat:20,lng:0});map.setZoom(2)}
  $("draw-routes").disabled=!coords.some((p,i)=>i>0&&p&&coords[i-1]);
  status(count+" / "+stops.length+"개 장소 · 현재 선은 방문 순서입니다. 실제 경로는 버튼으로 계산하세요.");
 }catch(e){if(token===epoch){lastSignature="";status("지도 오류: "+(e.message||"API 설정을 확인하세요."))}}
}
export async function findPlaces(query, onChoose){
 const token=++activeSearch, results=$("place-results");
 results.replaceChildren();if(!query.trim())return;
 results.textContent="검색 중…";
 try{
  const gm=await load(),{Place}=await gm.importLibrary("places");
  const {places}=await Place.searchByText({textQuery:query.trim(),fields:["id","displayName","formattedAddress"],maxResultCount:5,language:"ko"});
  if(token!==activeSearch||!getKey()||$("trip-editor").hidden)return;
  results.replaceChildren();
  for(const p of places||[]){
   const row=document.createElement("div");row.className="item";
   const name=document.createElement("strong");name.textContent=p.displayName||query;
   const address=document.createElement("small");address.textContent=p.formattedAddress||"";
   const b=document.createElement("button");b.type="button";b.textContent="이 장소 선택";
   b.onclick=()=>{if(token!==activeSearch)return;onChoose(p.id);results.replaceChildren();const msg=document.createElement("p");msg.textContent="Google 장소 ID 연결 완료. 장소 이름을 확인하고 등록하세요.";results.append(msg)};
   row.append(name,address,b);results.append(row);
  }
  if(!results.childNodes.length)results.textContent="검색 결과가 없습니다. 도시명이나 주소를 함께 입력해 보세요.";
 }catch(e){if(token===activeSearch)results.textContent="검색 실패: "+(e.message||"API 설정을 확인하세요.")}
}
export function resetSearch(){activeSearch++;$("place-results").replaceChildren()}
export async function drawRoutes(){
 if(!getKey()||!map||!currentPoints.length)return;
 const token=epoch, pts=currentPoints.slice(), legs=pts.slice(1).map((p,i)=>({a:pts[i],b:p,i})).filter(x=>x.a.pos&&x.b.pos);
 if(!legs.length)return;
 if(legs.length>20){status("경로 계산은 한 번에 최대 20개 구간입니다.");return}
 if(!confirm(legs.length+"개 구간의 실제 경로를 요청할까요? Google Maps API 사용량에 반영됩니다."))return;
 $("draw-routes").disabled=true;
 for(const r of routeLines)r.setMap(null);routeLines=[];
 for(const l of lines)l.setMap(null);
 let success=0,failed=0;
 try{
  const gm=await load(),{Route}=await gm.importLibrary("routes");
  for(const leg of legs){
   if(token!==epoch||!getKey())return;
   try{
    const {routes}=await Route.computeRoutes({origin:leg.a.pos,destination:leg.b.pos,travelMode:({walking:"WALKING",transit:"TRANSIT",driving:"DRIVING"})[leg.b.mode]||"WALKING",fields:["path"]});
    if(token!==epoch||!getKey())return;
    if(!routes?.length)throw Error("경로 없음");
    for(const poly of routes[0].createPolylines()){poly.setMap(map);routeLines.push(poly)}
    success++;
   }catch{
    if(token!==epoch)return;
    failed++;
    routeLines.push(new gm.Polyline({map,path:[leg.a.pos,leg.b.pos],strokeColor:"#999",strokeOpacity:.7,strokeWeight:2}));
   }
   status("실제 경로 계산 "+(success+failed)+"/"+legs.length);
  }
  if(token===epoch)status("실제 경로 "+success+"개 · 실패 "+failed+"개 (회색 직선) · 대중교통은 현재 시각 기준");
 }catch(e){if(token===epoch){for(const l of lines)l.setMap(map);status("경로 요청 실패: "+(e.message||"Routes API 설정을 확인하세요."))}}
 finally{if(token===epoch)$("draw-routes").disabled=false}
}
