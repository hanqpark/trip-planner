import { getFirestore, collection, doc, onSnapshot, runTransaction, serverTimestamp, getDocFromServer } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { blankTrip, readLegacy, loadDraft, getDraft, clearDraft, setEditHandler, refreshMap, parseDraft, resetScheduleScroll, refreshVisiblePhotos } from "./editor.js?v=0.8.6";
import { setMapsConfig, clearMapsConfig, setUsageGate } from "./maps.js?v=0.8.6";

const $=id=>document.getElementById(id);
const payload=draft=>{const value=JSON.stringify(draft);if(new TextEncoder().encode(value).length>700000)throw Error("여행 데이터가 너무 큽니다. JSON으로 백업하고 분리해 주세요.");return value};
const message=e=>e?.code==="permission-denied"?"접근 권한이 없습니다. Firestore 규칙과 UID를 확인하세요.":e?.message||"요청 실패";
const USAGE_SKUS={uiKit:{name:"Places UI Kit Query",free:10000,limit:9000},pro:{name:"Place Details Pro",free:5000,limit:4500},essentials:{name:"Place Details Essentials",free:10000,limit:9000},maps:{name:"Dynamic Maps",free:10000,limit:9000},routes:{name:"Compute Routes (보수적 합산)",free:5000,limit:4500}};
function usageMonth(now=new Date()){const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit"}).formatToParts(now);return parts.find(p=>p.type==="year").value+"-"+parts.find(p=>p.type==="month").value}
function usageCounts(data={}){return Object.fromEntries(Object.keys(USAGE_SKUS).map(k=>[k,Number.isSafeInteger(data[k])&&data[k]>=0?data[k]:0]))}
export function connect(app, user, report){
 const db=getFirestore(app), trips=collection(db,"trips");
 let records=new Map(),selected=null,rev=0,dirty=false,busy=false,online=false,closed=false,unsub=()=>{};
 const status=$("status"), list=$("trip-list");
 let mapsRequested=false, mapsLoading=false, view="more";
 const tabs=["map","schedule","places","more"];
 let usageMode="pending",usageUnsub=()=>{},usageGeneration=0,usagePeriod="",usageData=usageCounts(),usageLoading=false;
 function renderUsage(note=""){
  const ready=usageMode==="ready";
  $("usage-status").textContent=note|| (ready?usagePeriod+" · 앱 요청 예약 건수 (두 계정 합산)":"사용량 연결 대기");
  $("search-usage").textContent=ready?usageData.uiKit.toLocaleString("ko-KR")+" / 10,000회 (앱 집계)":"집계 미연결";
  $("usage-list").replaceChildren();
  for(const [key,sku] of Object.entries(USAGE_SKUS)){
   const row=document.createElement("div");row.className="usage-row";const label=document.createElement("span");label.textContent=sku.name;
   const count=document.createElement("strong");count.textContent=ready?usageData[key].toLocaleString("ko-KR")+" / "+sku.free.toLocaleString("ko-KR")+"회":"—";
   row.append(label,count);
   if(ready){const bar=document.createElement("progress");bar.max=sku.free;bar.value=Math.min(sku.free,usageData[key]);row.append(bar);const n=document.createElement("small");n.textContent="앱 제한 "+sku.limit.toLocaleString("ko-KR")+"회"+(usageData[key]>=sku.limit?" · 호출 중지":usageData[key]>=sku.free*.8?" · 80% 이상":usageData[key]>=sku.free*.7?" · 70% 이상":"");row.append(n)}
   $("usage-list").append(row);
  }
 }
 async function reserveUsage(key){
  if(!valid()||!online||usageMode!=="ready"||!USAGE_SKUS[key])throw Error("사용량 집계 연결이 필요합니다.");
  const month=usageMonth(),ref=doc(db,"mapUsage",month),sku=USAGE_SKUS[key];
  const next=await runTransaction(db,async tx=>{
   if(!valid()||!online)throw Error("오프라인 또는 세션 종료");
   const snap=await tx.get(ref),counts=usageCounts(snap.exists()?snap.data():{});
   if(counts[key]>=sku.limit)throw Error(sku.name+" 월간 앱 제한 도달");
   counts[key]++;tx.set(ref,counts);return counts;
  });
  if(!valid())throw Error("세션 종료");
  if(usagePeriod!==month){void refreshUsage();}else{for(const k of Object.keys(next))usageData[k]=Math.max(usageData[k],next[k]);renderUsage()}
 }
 async function refreshUsage(){
  if(!valid()||!online||usageLoading)return;
  usageLoading=true;const token=++usageGeneration,month=usageMonth(),ref=doc(db,"mapUsage",month);usageUnsub();usageUnsub=()=>{};
  $("usage-refresh").disabled=true;
  try{
   const snap=await getDocFromServer(ref);if(!valid()||token!==usageGeneration)return;
   usagePeriod=month;usageData=usageCounts(snap.exists()?snap.data():{});usageMode="ready";setUsageGate(reserveUsage,"ready");renderUsage();if(selected)refreshMap();
   usageUnsub=onSnapshot(ref,{includeMetadataChanges:true},s=>{if(!valid()||token!==usageGeneration||s.metadata.fromCache||s.metadata.hasPendingWrites)return;const next=usageCounts(s.exists()?s.data():{});for(const k of Object.keys(next))usageData[k]=Math.max(usageData[k],next[k]);renderUsage()},error=>{if(valid()&&token===usageGeneration){usageMode="blocked";setUsageGate(null,"blocked");renderUsage("집계 연결 실패 · 다시 확인하세요.")}});
  }catch(error){
   if(!valid()||token!==usageGeneration)return;
   // Preserve v0.6 functionality until the owner publishes the new rules. New paid features stay blocked.
   usageMode=error.code==="permission-denied"&&usageMode==="pending"?"legacy":usageMode==="legacy"&&error.code==="permission-denied"?"legacy":"blocked";
   setUsageGate(null,usageMode);renderUsage(usageMode==="legacy"?"Firestore mapUsage 규칙 미설정 · 기존 지도 기능은 집계 없이 동작 · 신규 자동 검색 중지":"사용량 확인 실패 · 유료 요청 중지");
  }finally{if(valid()&&token===usageGeneration){usageLoading=false;$("usage-refresh").disabled=false}}
 }
 setUsageGate(null,"pending");renderUsage();$("usage-refresh").onclick=refreshUsage;

 function applyView(){
  if(!selected)view="more";
  $("day-bar").hidden=view==="more";
  $("map-pane").hidden=view!=="map";$("planner").classList.toggle("map-view",view==="map"&&!!selected);
  $("schedule-pane").hidden=view!=="map"&&view!=="schedule";
  $("places-pane").hidden=view!=="places";
  $("manage-pane").hidden=view!=="more";
  $("trip-settings").hidden=!selected;
  $("save-trip").hidden=!selected;
  for(const t of tabs){const b=$("tab-"+t);b.setAttribute("aria-pressed",String(t===view));b.disabled=busy||(t!=="more"&&!selected)}
 }
 function showTab(next){
  if(busy||!valid()||(!selected&&next!=="more"))return;
  if(next!==view)resetScheduleScroll(true);view=next;applyView();refreshVisiblePhotos();
  if(view==="map")requestAnimationFrame(()=>{if(valid()&&view==="map")refreshMap()});
  window.scrollTo(0,0);
 }
 for(const t of tabs)$("tab-"+t).onclick=()=>showTab(t);
 $("go-places").onclick=()=>showTab("places");
 function authorizedUI(){
  $("account-slot").append($("account-info"));
  $("auth-panel").hidden=true;
 }
 function restoreAuthUI(){
  $("auth-panel").insertBefore($("account-info"),$("auth-status"));
  $("auth-panel").hidden=false;
 }
 clearMapsConfig();
 async function loadMapsConfig(){
  if(!valid()||!online||mapsLoading)return;
  mapsRequested=true;mapsLoading=true;
  $("maps-key").disabled=true;
  setMapsConfig(null,"Firestore에서 지도 설정을 확인하는 중…");
  try{
   const snap=await getDocFromServer(doc(db,"config","maps"));
   if(!valid())return;
   if(!snap.exists()){setMapsConfig(null,"Firestore에 config/maps 문서가 없습니다.");return}
   setMapsConfig(snap.data().browserApiKey);
   if(selected)refreshMap();
  }catch(error){
   if(!valid())return;
   setMapsConfig(null,error?.code==="permission-denied"?"지도 설정 접근 거부 · config/maps의 get 규칙과 UID를 확인하세요.":"지도 설정을 읽지 못했습니다. 네트워크 연결 후 다시 시도하세요.");
  }finally{if(valid()){mapsLoading=false;$("maps-key").disabled=!online}}
 }
 $("maps-key").onclick=loadMapsConfig;
 function valid(){return !closed}
 function text(s){status.textContent=s}
 function syncControls(){
  $("usage-refresh").disabled=busy||!online||usageLoading;
  $("trip-editor").hidden=!selected;
  $("trip-editor").inert=busy;
  $("manage-pane").inert=busy;
  applyView();
  list.disabled=busy;
  $("maps-key").disabled=busy||!online||mapsLoading;
  for(const id of ["new-trip","import-legacy","import-trip"])$(id).disabled=busy||!online;
  $("save-trip").disabled=busy||!online||!selected||!dirty;
  $("reload-trip").disabled=busy||!selected||!online;
  $("remove-trip").disabled=busy||!online||!selected||dirty;
  $("export").disabled=busy;
 }
 function showList(){
  list.replaceChildren();
  const none=document.createElement("option");none.value="";none.textContent="여행 선택";list.append(none);
  for(const [id,rec] of [...records].sort((a,b)=>String(a[1].title).localeCompare(String(b[1].title),"ko"))){
   const o=document.createElement("option");o.value=id;o.textContent=String(rec.title||"제목 없음");list.append(o);
  }
  if(selected&&!records.has(selected)){const o=document.createElement("option");o.value=selected;o.textContent="삭제된 여행 (임시 초안)";list.append(o)}
  list.value=selected||"";
 }
 function openTrip(id){
  if(!id){selected=null;rev=0;dirty=false;view="more";$("trip-editor").hidden=true;clearDraft();showList();syncControls();text("여행을 선택하거나 새로 만드세요.");return}
  const rec=records.get(id);if(!rec)throw Error("여행을 찾을 수 없습니다.");
  const data=parseDraft(JSON.parse(rec.payload)),same=selected===id;
  selected=id;rev=rec.rev;dirty=false;if(!same)view="map";
  $("trip-editor").hidden=false;applyView();loadDraft(data,same);
  showList();syncControls();text("저장됨 · 다른 기기와 공유 중");if(!same)window.scrollTo(0,0);
 }
 function updateStatus(){
  if(!online){text("오프라인 · 변경사항은 저장되지 않습니다.");return}
  if(!selected){text("여행을 선택하거나 새로 만드세요.");return}
  if(dirty&&(!records.has(selected)||records.get(selected).rev!==rev)){text("다른 기기에서 변경됨 · 초안을 백업한 뒤 최신 내용을 불러오세요.");return}
  text(dirty?"저장되지 않은 변경사항 · 저장 버튼을 누르세요.":"저장됨 · 다른 기기와 공유 중");
 }
 function mayLeave(){return !dirty||confirm("저장되지 않은 변경사항을 버릴까요?")}
 setEditHandler(()=>{if(!valid()||!selected)return;dirty=true;updateStatus();syncControls()});
 function beforeUnload(e){if(dirty){e.preventDefault();e.returnValue=""}}
 window.addEventListener("beforeunload",beforeUnload);
 $("logout").onclick; // Auth module owns logout.
 list.onchange=()=>{const next=list.value;if(!mayLeave()){list.value=selected||"";return}try{openTrip(next)}catch(e){text(message(e));showList()}};
 async function execute(fn){if(busy||!online||!valid())return;busy=true;syncControls();try{await fn()}catch(e){if(valid())text(message(e))}finally{if(valid()){busy=false;syncControls()}}}
 async function create(draft){
  if(!mayLeave())return;
  const ref=doc(trips),value=payload(draft),data={title:draft.title||"새 여행",rev:1,payload:value,updatedAt:serverTimestamp(),updatedBy:user.uid};
  await runTransaction(db,async tx=>{const existing=await tx.get(ref);if(existing.exists())throw Error("여행 ID 충돌");tx.set(ref,data)});
  if(!valid())return;
  if(!records.has(ref.id))records.set(ref.id,{...data,updatedAt:null});
  openTrip(ref.id);
 }
 $("new-trip").onclick=()=>execute(async()=>{const name=prompt("새 여행 이름","새 여행");if(name===null||!name.trim())return;const draft=blankTrip();draft.title=name.trim().slice(0,100);await create(draft)});
 $("import-legacy").onclick=()=>execute(async()=>{const draft=readLegacy();if(!draft){text("이 기기에 기존 로컬 여행이 없습니다.");return}if(confirm("기존 로컬 여행을 두 계정이 공유하는 새 여행으로 복사할까요? 원본은 유지됩니다."))await create(draft)});
 $("import-trip").onclick=()=>$("new-trip-file").click();
 $("new-trip-file").onchange=async e=>{const file=e.target.files[0];e.target.value="";if(!file)return;await execute(async()=>{if(file.size>700000)throw Error("백업 파일이 너무 큽니다.");const draft=parseDraft(JSON.parse(await file.text()));if(!valid())return;await create(draft)})};
 $("save-trip").onclick=()=>execute(async()=>{
  if(!selected||!dirty)return;
  const key=selected,base=rev,draft=getDraft(),value=payload(draft),ref=doc(trips,key);
  text("저장 중…");
  await runTransaction(db,async tx=>{
   const snap=await tx.get(ref);
   if(!snap.exists()||snap.data().rev!==base)throw Error("동시 수정 충돌 · 초안을 백업하고 최신 내용을 불러오세요.");
   tx.update(ref,{title:draft.title||"새 여행",payload:value,rev:base+1,updatedAt:serverTimestamp(),updatedBy:user.uid});
  });
  if(!valid())return;
  rev=base+1;dirty=false;
  const latest=records.get(key);
  if(latest&&latest.rev>rev){openTrip(key);return}
  records.set(key,{title:draft.title,rev,payload:value});showList();updateStatus();
 });
 $("reload-trip").onclick=()=>{if(!mayLeave())return;try{openTrip(records.has(selected)?selected:null)}catch(e){text(message(e))}};
 $("remove-trip").onclick=()=>execute(async()=>{
  if(!selected||dirty||!confirm("공유 여행을 삭제할까요? 두 사람 모두에게 적용됩니다."))return;
  const key=selected,base=rev,ref=doc(trips,key);
  await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().rev!==base)throw Error("다른 기기에서 변경되었습니다. 최신 내용을 불러오세요.");tx.delete(ref)});
  if(!valid())return;records.delete(key);openTrip(null);
 });
 unsub=onSnapshot(trips,{includeMetadataChanges:true},snap=>{
  if(!valid())return;
  if(snap.metadata.fromCache){online=false;updateStatus();syncControls();return}
  online=true;records=new Map(snap.docs.map(d=>[d.id,d.data()]));
  $("planner").hidden=false;$("planner").inert=false;authorizedUI();report("접근 권한 확인 완료 · 공유 여행 연결됨");
  showList();
  if(!mapsRequested){mapsRequested=true;void (async()=>{await refreshUsage();if(valid())await loadMapsConfig()})()}
  if(!busy&&!dirty&&selected){try{const rec=records.get(selected);if(!rec)openTrip(null);else if(rec.rev!==rev)openTrip(selected)}catch(e){text(message(e));return}}
  if(!busy)updateStatus();syncControls();
 },error=>{
  if(!valid())return;online=false;
  if(error.code==="permission-denied"||error.code==="unauthenticated"){stop();report(message(error));return}
  report(message(error));text(message(error));syncControls();
 });
 function stop(){
  closed=true;unsub();usageGeneration++;usageUnsub();setUsageGate(null,"pending");$("usage-refresh").onclick=null;window.removeEventListener("beforeunload",beforeUnload);restoreAuthUI();
  $("planner").hidden=true;$("planner").inert=true;$("trip-editor").hidden=true;
  selected=null;dirty=false;records.clear();showList();clearDraft();clearMapsConfig();setEditHandler(()=>{});$("maps-key").onclick=null;
  $("new-trip-file").value="";text("");view="more";applyView();
 }
 syncControls();
 return {stop,hasDraft:()=>dirty};
}
