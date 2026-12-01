const $ = id => document.getElementById(id);
let currentUser = null, statusTimer = null, lastLocked = null;
const loginView = $("loginView"), dashboardView = $("dashboardView");

function speak(message) {
  if (!$("voiceToggle").checked || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = "en-US"; utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}
async function api(url, options={}) {
  const response = await fetch(url, { ...options, headers: { "Content-Type":"application/json", ...(options.headers||{}) } });
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}
function showDashboard(user) {
  currentUser = user; loginView.classList.add("hidden"); dashboardView.classList.remove("hidden");
  $("userName").textContent = user.username; $("userRole").textContent = user.role.toUpperCase();
  $("adminPanel").classList.toggle("hidden", user.role !== "admin");
  if (user.role === "admin") loadUsers();
  refreshStatus(); statusTimer = setInterval(refreshStatus, 5000);
}
function showLogin() {
  if (statusTimer) clearInterval(statusTimer);
  dashboardView.classList.add("hidden"); loginView.classList.remove("hidden"); currentUser = null;
}
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault(); $("loginError").textContent = "";
  try { const user = await api("/api/login", {method:"POST",body:JSON.stringify({username:$("username").value,password:$("password").value})}); showDashboard(user); }
  catch(err) { $("loginError").textContent = err.message; }
});
$("logoutBtn").addEventListener("click", async () => { try { await api("/api/logout",{method:"POST"}); } finally { showLogin(); } });

async function refreshStatus() {
  try {
    const data = await api("/api/status");
    $("connectionText").textContent = "CONNECTED"; $("cloudState").textContent = "Online";
    $("topStatus").textContent = "DEVICE ONLINE"; $("lastUpdated").textContent = "Updated " + new Date().toLocaleTimeString();
    const raw = String(data.lock).toLowerCase();
    const locked = ["0","false","locked","off"].includes(raw);
    const unlocked = ["1","true","unlocked","on"].includes(raw);
    if (locked || unlocked) {
      setLockUI(locked);
      $("lockBtn").disabled = false; $("unlockBtn").disabled = false;
    } else {
      $("lockState").textContent = "UNKNOWN VALUE"; $("lockHint").textContent = "Check your configured Blynk lock pin and firmware values.";
    }
    const r = String(data.rfid ?? "").trim();
    $("rfidStatus").textContent = r ? (["0","none","waiting"].includes(r.toLowerCase()) ? "WAITING FOR CARD" : "RFID DATA: " + r) : "NO RFID DATA";
    $("rfidHint").textContent = "Live value received from your configured Blynk virtual pin.";
  } catch (err) {
    $("connectionText").textContent = "NOT CONNECTED"; $("cloudState").textContent = "Offline";
    $("topStatus").textContent = "CHECK CONNECTION"; $("lastUpdated").textContent = err.message;
  }
}
function setLockUI(locked) {
  lastLocked = locked;
  $("lockState").textContent = locked ? "DOOR LOCKED" : "DOOR UNLOCKED";
  $("lockHint").textContent = locked ? "Your entry point is secured." : "The door is currently open for access.";
  $("lockSymbol").textContent = locked ? "⌑" : "↗";
  $("lockVisual").style.opacity = "1";
}
async function setLock(locked) {
  $("lockBtn").disabled = $("unlockBtn").disabled = true;
  try {
    await api("/api/lock",{method:"POST",body:JSON.stringify({locked})});
    setLockUI(locked); speak(locked ? "Door locked" : "Door unlocked");
    $("lastUpdated").textContent = "Command sent " + new Date().toLocaleTimeString();
    setTimeout(refreshStatus, 1200);
  } catch(err) { alert("Could not change lock: " + err.message); }
  finally { $("lockBtn").disabled = $("unlockBtn").disabled = false; }
}
$("lockBtn").addEventListener("click",()=>setLock(true));
$("unlockBtn").addEventListener("click",()=>setLock(false));
$("voiceToggle").addEventListener("change",()=>{$("voiceState").textContent=$("voiceToggle").checked?"Enabled":"Disabled";});
$("testVoice").addEventListener("click",()=>speak("NEXLOCK voice assistant is ready."));
async function loadUsers() {
  try { const users=await api("/api/admin/users"); $("userList").innerHTML=users.map(u=>`<div class="user-pill">${escapeHtml(u.username)}<span>${escapeHtml(u.role)}</span></div>`).join(""); }
  catch(e) { $("userList").textContent=e.message; }
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
api("/api/me").then(showDashboard).catch(showLogin);
