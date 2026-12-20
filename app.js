/* pixel loader: วงกลมพิกเซล 2 ชั้น หมุนสวนทางกัน */
(function(){
  const el=document.getElementById("loader"); if(!el) return;
  const C=56, P=8, seen=new Set();
  [{n:16,r:40,cls:"",d:1.2,dir:1},{n:12,r:24,cls:"b",d:.9,dir:-1}].forEach(g=>{
    for(let i=0;i<g.n;i++){
      const t=(i/g.n)*Math.PI*2-Math.PI/2;
      const x=Math.round(Math.cos(t)*g.r/P), y=Math.round(Math.sin(t)*g.r/P);
      const k=g.cls+x+","+y; if(seen.has(k)) continue; seen.add(k);
      const p=document.createElement("i");
      if(g.cls) p.className=g.cls;
      p.style.left=(C+x*P-P/2)+"px"; p.style.top=(C+y*P-P/2)+"px";
      const ph=g.dir>0? i/g.n : (g.n-i)/g.n;
      p.style.animationDelay="-"+(ph*g.d).toFixed(3)+"s";
      el.appendChild(p);
    }
  });
})();

const tabs=["home","charts","chat","avatar","menu","friends"];
const names={home:"Home",charts:"Charts",chat:"Chat",avatar:"Avatar",menu:"Menu",friends:"Friends"};
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const svg=b=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'>${b}</svg>`).replace(/'/g,"%27")}")`;
const ICON={
  friends:svg(`<circle cx='9' cy='8' r='3.2'/><path d='M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5'/><circle cx='17' cy='9' r='2.4'/><path d='M16.5 13.8c2.8 0 4.5 1.8 4.5 4.2'/>`),
  out:svg(`<path d='M10 4H5v16h5'/><path d='M14 8l4 4-4 4M18 12H9'/>`)
};

/* ---------- หน้าที่ยังไม่มีข้อมูล (Home/Charts/Chat/Avatar) ---------- */
const sources={}; /* ต่อไปใส่ฟังก์ชันดึงข้อมูลที่นี่ เช่น home: () => fetch("...").then(r=>r.json()) */
const renderers={};
let seq=0;
async function load(t){
  const state=$("state"), msg=$("msg"), me2=++seq;
  state.hidden=false;
  const fn=sources[t];
  if(!fn){msg.textContent="ยังไม่มีรายการ";return;}
  const timer=setTimeout(()=>{if(me2===seq)msg.textContent="กำลังโหลด...";},250);
  try{
    const items=await fn();
    clearTimeout(timer); if(me2!==seq)return;
    if(items&&items.length){state.hidden=true;(renderers[t]||(()=>{}))(items);}
    else msg.textContent="ยังไม่มีรายการ";
  }catch(e){clearTimeout(timer);if(me2===seq)msg.textContent="โหลดไม่สำเร็จ";}
}

/* ---------- ระบบ login (Firebase) ---------- */
const LIM=12*864e5, KEY="onxy_last", DOMAIN="@onxy.app";
const cfg=window.FIREBASE_CONFIG||{};
const ready=!!(window.firebase&&cfg.apiKey);
let auth,db,me=null,myName="",unsubs=[],incoming=[],outgoing=[],friends=[],got={};
const stamp=()=>{try{localStorage.setItem(KEY,Date.now());}catch(e){}};
const lastSeen=()=>{try{return +localStorage.getItem(KEY)||Date.now();}catch(e){return Date.now();}};
/* ชื่อผู้ใช้ใช้ภาษาอะไรก็ได้: แปลงเป็นรหัสฐาน 16 เพื่อใช้เป็นอีเมลภายใน */
const hex=s=>"u"+[...new TextEncoder().encode(s)].map(b=>b.toString(16).padStart(2,"0")).join("");
const unhex=e=>{try{return new TextDecoder().decode(new Uint8Array(e.split("@")[0].slice(1).match(/../g).map(x=>parseInt(x,16))));}catch(x){return "";}};
const ERR={
  "auth/invalid-credential":"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง","auth/wrong-password":"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
  "auth/user-not-found":"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง","auth/invalid-login-credentials":"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
  "auth/email-already-in-use":"ชื่อนี้มีคนใช้แล้ว","auth/weak-password":"รหัสผ่านสั้นเกินไป (อย่างน้อย 6 ตัว)",
  "auth/network-request-failed":"เชื่อมต่ออินเทอร์เน็ตไม่ได้","auth/too-many-requests":"ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่",
  "auth/operation-not-allowed":"ยังไม่ได้เปิด Email/Password ใน Firebase"
};
function authMsg(t,ok){const m=$("authMsg");m.textContent=t;m.className=ok?"ok":"";}
let mode="login";
function setMode(m){
  mode=m;
  $("authTitle").textContent=m==="login"?"เข้าสู่ระบบ":"สมัครสมาชิก";
  $("authGo").textContent=m==="login"?"เข้าสู่ระบบ":"สมัครสมาชิก";
  $("authSwap").textContent=m==="login"?"ยังไม่มีบัญชี? สมัครสมาชิก":"มีบัญชีแล้ว? เข้าสู่ระบบ";
  $("p").autocomplete=m==="login"?"current-password":"new-password";
  authMsg("");
}
async function go(){
  if(!ready)return;
  const raw=$("u").value.trim().replace(/\s+/g," "), low=raw.toLowerCase(), pw=$("p").value;
  if(raw.length<3)return authMsg("ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร");
  const email=hex(low)+DOMAIN;
  if(email.split("@")[0].length>60)return authMsg("ชื่อยาวเกินไป ลองให้สั้นลง (ภาษาไทยได้ประมาณ 10 ตัว)");
  if(pw.length<6)return authMsg("รหัสผ่านต้องมีอย่างน้อย 6 ตัว");
  const btn=$("authGo"); btn.disabled=true; authMsg("");
  stamp();
  try{
    if(mode==="login") await auth.signInWithEmailAndPassword(email,pw);
    else{
      const c=await auth.createUserWithEmailAndPassword(email,pw);
      myName=raw;
      await c.user.updateProfile({displayName:raw});
      await db.collection("users").doc(c.user.uid).set({username:raw,usernameLower:low,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
    }
    $("p").value="";
  }catch(e){authMsg(ERR[e.code]||"เกิดข้อผิดพลาด ("+(e.code||e.message)+")");}
  btn.disabled=false;
}

/* ---------- เพื่อน ---------- */
function stopListen(){unsubs.forEach(f=>f());unsubs=[];incoming=[];outgoing=[];friends=[];got={};}
function listen(){
  stopListen();
  const u=me.uid, bad=()=>{got.err=1;sync();};
  const reqs=s=>s.docs.map(d=>({id:d.id,...d.data()}));
  unsubs=[
    db.collection("requests").where("to","==",u).onSnapshot(s=>{incoming=reqs(s);got.i=1;sync();},bad),
    db.collection("requests").where("from","==",u).onSnapshot(s=>{outgoing=reqs(s);got.o=1;sync();},bad),
    db.collection("friends").where("users","array-contains",u).onSnapshot(s=>{
      friends=s.docs.map(d=>{const x=d.data(),o=x.users.find(k=>k!==u);return {id:d.id,other:o,name:(x.names||{})[o]||"?"};});
      got.f=1;sync();
    },bad)
  ];
}
function sync(){
  const m=document.querySelector('.nav a[data-tab="menu"]');
  if(m)m.classList.toggle("dot",incoming.length>0);
  renderDrawer();
  if(location.hash==="#friends")drawLists();
}
async function accept(r){
  const id=[r.from,r.to].sort().join("_"), b=db.batch();
  b.set(db.collection("friends").doc(id),{users:[r.from,r.to],names:{[r.from]:r.fromName,[r.to]:r.toName}});
  b.delete(db.collection("requests").doc(r.id));
  await b.commit();
}
async function addFriend(raw){
  const n=raw.trim().replace(/\s+/g," ").toLowerCase();
  if(!n)return "กรอกชื่อผู้ใช้ของเพื่อนก่อน";
  if(n===myName.toLowerCase())return "เพิ่มตัวเองไม่ได้";
  const q=await db.collection("users").where("usernameLower","==",n).limit(1).get();
  if(q.empty)return "ไม่พบผู้ใช้นี้";
  const o=q.docs[0], ou=o.id, od=o.data();
  if(friends.some(f=>f.other===ou))return "เป็นเพื่อนกันอยู่แล้ว";
  if(outgoing.some(r=>r.to===ou))return "ส่งคำขอไปแล้ว รอเขาตอบรับ";
  const inc=incoming.find(r=>r.from===ou);
  if(inc){await accept(inc);return "เขาส่งคำขอมาก่อนแล้ว ตอนนี้เป็นเพื่อนกันแล้ว";}
  await db.collection("requests").doc(me.uid+"_"+ou).set({from:me.uid,to:ou,fromName:myName,toName:od.username,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
  return "ส่งคำขอเป็นเพื่อนให้ "+od.username+" แล้ว";
}
function doLogout(){toggleDrawer(false);location.hash="#home";auth.signOut();}
function syncLogoutBtn(){
  let b=$("logout");
  if(!me){if(b)b.remove();return;}
  if(!b){
    b=document.createElement("button");
    b.type="button"; b.id="logout"; b.className="logout-btn";
    b.innerHTML=`<i style='--i:${ICON.out}'></i><span>ออกจากระบบ</span>`;
    b.onclick=doLogout;
    document.body.appendChild(b);
  }
}
function renderDrawer(){
  const body=$("drawerBody"); if(!body)return;
  syncLogoutBtn();
  if(!me){body.innerHTML="";return;}
  const n=incoming.length, on=location.hash==="#friends"?" on":"";
  body.innerHTML=`<div class="drawer-who">เข้าสู่ระบบเป็น <b>${esc(myName)}</b></div>
    <a class="drawer-item${on}" href="#friends" id="drawerFriends"><i style='--i:${ICON.friends}'></i><span>เพื่อน</span>${n?`<em>${n}</em>`:""}</a>
    <button type="button" class="drawer-item drawer-out" id="drawerLogout"><i style='--i:${ICON.out}'></i><span>ออกจากระบบ</span></button>`;
  $("drawerFriends").onclick=()=>toggleDrawer(false);
  $("drawerLogout").onclick=doLogout;
}
function toggleDrawer(force){
  const d=$("drawer"), bg=$("drawerBg"); if(!d||!bg)return;
  const open=typeof force==="boolean"?force:!d.classList.contains("open");
  d.classList.toggle("open",open);
  d.setAttribute("aria-hidden",open?"false":"true");
  bg.hidden=!open;
  const m=document.querySelector('.nav a[data-tab="menu"]');
  if(m)m.classList.toggle("on",open);
  if(open)renderDrawer();
}
function renderMenu(){
  toggleDrawer(true);
}
function renderFriends(){
  const p=$("page"); if(!me){p.innerHTML="";return;}
  p.innerHTML=`<a class="back" href="#home">‹ Home</a>
    <form id="addf"><input id="fname" placeholder="ชื่อผู้ใช้ของเพื่อน" maxlength="16" autocomplete="off"><button class="btn">เพิ่มเพื่อน</button></form>
    <p id="fmsg" class="note"></p><div id="flists"></div>`;
  const say=t=>{$("fmsg").textContent=t;};
  $("addf").onsubmit=async e=>{
    e.preventDefault(); const i=$("fname"); say("กำลังส่ง...");
    try{say(await addFriend(i.value));i.value="";}catch(x){say("ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง");}
  };
  $("flists").onclick=async e=>{
    const b=e.target.closest("button[data-a]"); if(!b)return;
    const id=b.dataset.id, a=b.dataset.a; b.disabled=true;
    try{
      if(a==="ok")await accept(incoming.find(r=>r.id===id));
      else if(a==="no"||a==="cancel")await db.collection("requests").doc(id).delete();
      else if(a==="del"&&confirm("ลบเพื่อนคนนี้?"))await db.collection("friends").doc(id).delete();
    }catch(x){say("ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง");}
    b.disabled=false;
  };
  drawLists();
}
function drawLists(){
  const box=$("flists"); if(!box)return;
  if(got.err){box.innerHTML='<p class="note">โหลดข้อมูลไม่ได้ ตรวจอินเทอร์เน็ต และกฎ Firestore</p>';return;}
  if(!(got.i&&got.o&&got.f)){box.innerHTML='<p class="note">กำลังโหลด...</p>';return;}
  const row=(n,btns)=>`<div class="row"><span class="av">${esc((n||"?")[0]).toUpperCase()}</span><b>${esc(n)}</b><span class="acts">${btns}</span></div>`;
  const btn=(a,id,t,g)=>`<button${g?' class="ghost"':""} data-a="${a}" data-id="${esc(id)}">${t}</button>`;
  let h="";
  if(incoming.length)h+="<h3>คำขอเป็นเพื่อน</h3>"+incoming.map(r=>row(r.fromName,btn("ok",r.id,"รับ")+btn("no",r.id,"ปฏิเสธ",1))).join("");
  if(outgoing.length)h+="<h3>รอการตอบรับ</h3>"+outgoing.map(r=>row(r.toName,btn("cancel",r.id,"ยกเลิก",1))).join("");
  h+=`<h3>เพื่อนของฉัน (${friends.length})</h3>`+(friends.length?friends.map(f=>row(f.name,btn("del",f.id,"ลบ",1))).join(""):'<p class="note">ยังไม่มีเพื่อน</p>');
  box.innerHTML=h;
}

/* ---------- เปลี่ยนหน้า ---------- */
function show(){
  let t=location.hash.slice(1); if(!tabs.includes(t))t="home";
  if(t==="menu"){toggleDrawer(true);return;}
  toggleDrawer(false);
  $("title").textContent=names[t];
  document.querySelectorAll(".nav a").forEach(a=>{
    const on=a.dataset.tab===t;
    a.classList.toggle("on",on);
    on?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current");
  });
  const page=$("page");
  if(t==="friends"){$("state").hidden=true;page.hidden=false;renderFriends();}
  else{page.hidden=true;page.innerHTML="";load(t);}
}
document.querySelector('.nav a[data-tab="menu"]').addEventListener("click",e=>{
  e.preventDefault();
  toggleDrawer();
});
document.querySelectorAll('.nav a:not([data-tab="menu"])').forEach(a=>{
  a.addEventListener("click",()=>toggleDrawer(false));
});
$("drawerBg").addEventListener("click",()=>toggleDrawer(false));
addEventListener("keydown",e=>{if(e.key==="Escape")toggleDrawer(false);});
addEventListener("hashchange",show);
show();

/* ---------- เริ่มระบบ login ---------- */
$("authSwap").onclick=()=>setMode(mode==="login"?"register":"login");
$("authGo").onclick=go;
["u","p"].forEach(i=>$(i).addEventListener("keydown",e=>{if(e.key==="Enter")go();}));
if(!ready){
  $("authBox").hidden=false; $("authGo").disabled=true;
  authMsg(window.firebase?"ยังไม่ได้ตั้งค่า Firebase (ดูวิธีใน README)":"โหลดระบบไม่ได้ ตรวจอินเทอร์เน็ตแล้วเปิดแอปใหม่");
}else{
  firebase.initializeApp(cfg); auth=firebase.auth(); db=firebase.firestore();
  auth.onAuthStateChanged(async u=>{
    if(!u){me=null;stopListen();$("auth").hidden=false;$("authBox").hidden=false;sync();show();return;}
    if(Date.now()-lastSeen()>LIM){await auth.signOut();authMsg("ไม่ได้ใช้งานเกิน 12 วัน ระบบออกจากระบบให้แล้ว กรุณาเข้าสู่ระบบใหม่",true);return;}
    stamp(); me=u;
    const low=unhex(u.email||""); myName=u.displayName||low;
    $("auth").hidden=true;
    db.collection("users").doc(u.uid).set({username:myName,usernameLower:low},{merge:true}).catch(()=>{});
    listen(); show();
  });
  setInterval(()=>{if(me)stamp();},6e4);
  addEventListener("focus",()=>{if(me)stamp();});
}

if("serviceWorker" in navigator){
  addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
