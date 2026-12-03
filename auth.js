// Public Firebase web configuration. Authorization is enforced by Firestore Rules, not by the API key.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const app = initializeApp({
  apiKey: "AIzaSyAd-GdkF6HdPsoDMbHkBH6yhpNZs8T5OWE",
  authDomain: "trip-planner-e06e1.firebaseapp.com",
  projectId: "trip-planner-e06e1",
  storageBucket: "trip-planner-e06e1.firebasestorage.app",
  messagingSenderId: "761896044235",
  appId: "1:761896044235:web:664fca20b9519ea02f7d4e"
});
const auth = getAuth(app);
// Remove the old device-local Maps key even before sign-in.
try { localStorage.removeItem("trip-planner-maps-browser-key-v1"); } catch {}
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });
const $ = id => document.getElementById(id);
const status = $("auth-status");
let busy = false;
function setBusy(value) {
  busy = value;
  $("google-login").disabled = value;
  $("logout").disabled = value;
}
function explain(error) {
  const messages = {
    "auth/unauthorized-domain": "Firebase Authentication → Settings → Authorized domains에 hanqpark.github.io를 추가하세요.",
    "auth/operation-not-allowed": "Firebase Authentication의 Google 로그인 제공자를 활성화하세요.",
    "auth/popup-blocked": "팝업이 차단되었습니다. Safari에서 팝업을 허용한 뒤 다시 시도하세요.",
    "auth/popup-closed-by-user": "로그인 창이 닫혔습니다. 다시 시도하세요.",
    "auth/network-request-failed": "네트워크 연결을 확인하세요."
  };
  return messages[error?.code] || "인증에 실패했습니다. (" + (error?.code || "unknown") + ")";
}
let session=null, generation=0;
onAuthStateChanged(auth, async user => {
  const token=++generation;
  if(session){session.stop();session=null;}
  $("planner").hidden=true;$("planner").inert=true;
  $("google-login").hidden=!!user;
  $("account-info").hidden=!user;
  $("account-email").textContent=user?.email||"";
  $("account-uid").textContent=user?.uid||"";
  status.textContent=user?"Google 인증 완료 · Firestore 접근 확인 중…":"Google 계정으로 로그인하세요.";
  setBusy(false);
  if(!user)return;
  try {
    const {connect}=await import("./cloud.js?v=0.8.3");
    if(token!==generation)return;
    session=connect(app,user,msg=>{if(token===generation)status.textContent=msg});
  } catch(error){if(token===generation)status.textContent="공유 서비스 연결 실패: "+(error?.message||"unknown");}
}, error => {++generation;if(session){session.stop();session=null;} $("planner").hidden=true;$("planner").inert=true;status.textContent=explain(error);setBusy(false);});
$("google-login").onclick = async () => {
  if (busy) return;
  setBusy(true);
  status.textContent = "Google 로그인 중…";
  try { await signInWithPopup(auth, provider); }
  catch (error) { status.textContent = explain(error); }
  finally { setBusy(false); }
};
$("logout").onclick = async () => {
  if (busy) return;
  if(session?.hasDraft()&&!confirm("저장되지 않은 변경사항을 버리고 로그아웃할까요?"))return;
  setBusy(true);
  try { await signOut(auth); location.reload(); }
  catch (error) { status.textContent = explain(error); }
  finally { setBusy(false); }
};
$("copy-uid").onclick = async () => {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try { await navigator.clipboard.writeText(uid); status.textContent = "UID를 복사했습니다. 접근 권한 등록에 사용하세요."; }
  catch { status.textContent = "UID를 길게 눌러 직접 복사하세요."; }
};
