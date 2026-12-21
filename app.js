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
      got.f=1;sync();loadPresence();
    },bad)
  ];
}
function sync(){
  const m=document.querySelector('.nav a[data-tab="menu"]');
  if(m)m.classList.toggle("dot",incoming.length>0);
  renderDrawer();
  if(location.hash==="#friends"){drawLists();renderResults();}
}
async function accept(r){
  const id=[r.from,r.to].sort().join("_"), b=db.batch();
  b.set(db.collection("friends").doc(id),{users:[r.from,r.to],names:{[r.from]:r.fromName,[r.to]:r.toName}});
  b.delete(db.collection("requests").doc(r.id));
  await b.commit();
}
async function sendRequest(ou,name){
  await db.collection("requests").doc(me.uid+"_"+ou).set({from:me.uid,to:ou,fromName:myName,toName:name,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
}
/* สถานะออนไลน์: ทุกคนอัปเดตเวลา "เห็นล่าสุด" ทุก 1 นาที ถ้าไม่เกิน 2.5 นาที ถือว่าออนไลน์ */
const touch=()=>{if(me)db.collection("users").doc(me.uid).set({lastSeen:firebase.firestore.FieldValue.serverTimestamp()},{merge:true}).catch(()=>{});};
const isOn=ms=>ms>0&&Date.now()-ms<150000;
const toMs=t=>t&&t.toMillis?t.toMillis():0;
let pres={};
function ago(ms){
  const m=Math.floor((Date.now()-ms)/6e4); if(m<1)return "เมื่อสักครู่"; if(m<60)return m+" นาทีที่แล้ว";
  const h=Math.floor(m/60); return h<24?h+" ชม.ที่แล้ว":Math.floor(h/24)+" วันที่แล้ว";
}
async function loadPresence(){
  if(!me||!friends.length)return;
  const ids=friends.map(f=>f.other);
  for(let i=0;i<ids.length;i+=30){
    try{
      const s=await db.collection("users").where(firebase.firestore.FieldPath.documentId(),"in",ids.slice(i,i+30)).get();
      s.docs.forEach(d=>{pres[d.id]=toMs(d.data().lastSeen);});
    }catch(e){}
  }
  if(location.hash==="#friends")drawLists();
}
ICON.search=svg(`<circle cx='11' cy='11' r='6.5'/><path d='M20 20l-4-4'/>`);
const hue=s=>{let h=0;for(const c of String(s))h=(h*31+c.codePointAt(0))%360;return h;};
const avatar=(name,on,big)=>`<span class="uav${big?" big":""}" style="--h:${hue(name)}">${esc(([...String(name||"?")][0]||"?").toUpperCase())}${on===undefined?"":`<i class="st${on?" on":""}"></i>`}</span>`;
const statusHTML=ms=>isOn(ms)?'<div class="ustat on">ออนไลน์</div>':`<div class="ustat">${ms?"ออฟไลน์ · "+ago(ms):"ออฟไลน์"}</div>`;
function toast(t){
  const old=document.querySelector(".toast"); if(old)old.remove();
  const el=document.createElement("div"); el.className="toast"; el.textContent=t; el.setAttribute("role","status");
  document.body.appendChild(el); setTimeout(()=>el.remove(),2600);
}
const rel=id=>friends.some(f=>f.other===id)?"friend":outgoing.some(r=>r.to===id)?"sent":incoming.some(r=>r.from===id)?"recv":"none";
let sTimer=0,sSeq=0,sRes=[],sQ="",sBusy=false;
function onSearch(v){
  clearTimeout(sTimer);
  const my=++sSeq;
  sQ=v.trim().replace(/\s+/g," ").toLowerCase(); sRes=[];
  if(!sQ){sBusy=false;renderResults();return;}
  sBusy=true; renderResults();
  const q=sQ;
  sTimer=setTimeout(async()=>{
    try{
      const s=await db.collection("users").where("usernameLower",">=",q).where("usernameLower","<=",q+"\uf8ff").limit(12).get();
      if(my!==sSeq)return;
      sRes=s.docs.filter(d=>d.id!==me.uid).map(d=>({id:d.id,...d.data()}));
    }catch(e){if(my!==sSeq)return;sRes=[];toast("ค้นหาไม่สำเร็จ ลองใหม่อีกครั้ง");}
    sBusy=false; renderResults();
  },300);
}
function renderResults(){
  const box=$("sres"), fl=$("flists"); if(!box||!fl)return;
  fl.hidden=!!sQ;
  if(!sQ){box.innerHTML="";return;}
  if(sBusy){box.innerHTML='<p class="note">กำลังค้นหา...</p>';return;}
  const list=[...sRes].sort((a,b)=>(b.usernameLower===sQ)-(a.usernameLower===sQ));
  box.innerHTML='<div class="sec">ผลการค้นหา</div>'+(list.length?list.map(u=>{
    const r=rel(u.id), ms=toMs(u.lastSeen);
    const act=r==="friend"?'<button class="sbtn gray" disabled>เพื่อนกัน</button>'
      :r==="sent"?'<button class="sbtn gray" disabled>รอการตอบรับ</button>'
      :r==="recv"?`<button class="sbtn" data-a="ok" data-id="${esc(u.id+"_"+me.uid)}">รับคำขอ</button>`
      :`<button class="sbtn" data-a="add" data-id="${esc(u.id)}">เพิ่มเพื่อน</button>`;
    return `<div class="ucard">${avatar(u.username,isOn(ms))}<div class="uinfo"><div class="uname">${esc(u.username)}</div>${statusHTML(ms)}</div><div class="uacts">${act}</div></div>`;
  }).join(""):`<p class="note">ไม่พบผู้ใช้ที่ขึ้นต้นด้วย “${esc(sQ)}”</p>`);
}
async function doLogout(){
  toggleDrawer(false);location.hash="#home";
  try{if(me)await db.collection("users").doc(me.uid).set({lastSeen:0},{merge:true});}catch(e){}
  auth.signOut();
}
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
  sQ="";sRes=[];sBusy=false;++sSeq;
  p.innerHTML=`<a class="back" href="#home">‹ Home</a>
    <div class="search"><i style='--i:${ICON.search}'></i><input id="fq" placeholder="ค้นหาชื่อผู้ใช้เพื่อเพิ่มเพื่อน" maxlength="16" autocomplete="off" enterkeyhint="search"><button type="button" id="fclear" class="fx" hidden aria-label="ล้าง">✕</button></div>
    <div id="sres"></div><div id="flists"></div>`;
  const q=$("fq");
  q.oninput=()=>{$("fclear").hidden=!q.value;onSearch(q.value);};
  $("fclear").onclick=()=>{q.value="";$("fclear").hidden=true;onSearch("");q.focus();};
  p.onclick=async e=>{
    const b=e.target.closest("button[data-a]"); if(!b||b.disabled)return;
    const a=b.dataset.a, id=b.dataset.id; b.disabled=true;
    try{
      if(a==="add"){const u=sRes.find(x=>x.id===id); await sendRequest(id,u.username); toast("ส่งคำขอให้ "+u.username+" แล้ว");}
      else if(a==="ok"){await accept(incoming.find(r=>r.id===id)); toast("เป็นเพื่อนกันแล้ว");}
      else if(a==="okall"){for(const r of incoming.slice())await accept(r);}
      else if(a==="no"||a==="cancel")await db.collection("requests").doc(id).delete();
      else if(a==="del"){const f=friends.find(x=>x.id===id); if(f&&confirm("ลบ "+f.name+" ออกจากเพื่อน?"))await db.collection("friends").doc(id).delete();}
    }catch(x){toast("ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง");}
    b.disabled=false;
  };
  drawLists(); loadPresence();
}
function drawLists(){
  const box=$("flists"); if(!box)return;
  if(got.err){box.innerHTML='<p class="note">โหลดข้อมูลไม่ได้ ตรวจอินเทอร์เน็ต และกฎ Firestore</p>';return;}
  if(!(got.i&&got.o&&got.f)){box.innerHTML='<p class="note">กำลังโหลด...</p>';return;}
  const fr=friends.map(f=>({...f,ms:pres[f.other]||0})).sort((a,b)=>(isOn(b.ms)-isOn(a.ms))||a.name.localeCompare(b.name));
  const onN=fr.filter(f=>isOn(f.ms)).length;
  let h="";
  if(incoming.length){
    h+=`<div class="sec">คำขอเป็นเพื่อน <span class="pill">${incoming.length}</span>${incoming.length>1?'<button class="link" data-a="okall">รับทั้งหมด</button>':""}</div>`;
    h+=incoming.map(r=>`<div class="ucard">${avatar(r.fromName)}<div class="uinfo"><div class="uname">${esc(r.fromName)}</div><div class="ustat">อยากเป็นเพื่อนกับคุณ</div></div><div class="uacts"><button class="sbtn" data-a="ok" data-id="${esc(r.id)}">รับ</button><button class="sbtn gray" data-a="no" data-id="${esc(r.id)}">ไม่รับ</button></div></div>`).join("");
  }
  h+=`<div class="sec">เพื่อน <span class="pill">${fr.length}</span>${onN?`<small>ออนไลน์ ${onN}</small>`:""}</div>`;
  h+=fr.length
    ?'<div class="fgrid">'+fr.map(f=>`<div class="fcard">${avatar(f.name,isOn(f.ms),1)}<div class="uname">${esc(f.name)}</div>${statusHTML(f.ms)}<button class="fmore" data-a="del" data-id="${esc(f.id)}" title="ลบเพื่อน" aria-label="ลบเพื่อน">⋯</button></div>`).join("")+"</div>"
    :'<div class="fempty">ยังไม่มีเพื่อน<br>ค้นหาชื่อผู้ใช้ด้านบนเพื่อเพิ่มเพื่อน</div>';
  if(outgoing.length){
    h+=`<div class="sec">ส่งคำขอแล้ว <span class="pill">${outgoing.length}</span></div>`;
    h+=outgoing.map(r=>`<div class="ucard">${avatar(r.toName)}<div class="uinfo"><div class="uname">${esc(r.toName)}</div><div class="ustat">รอการตอบรับ</div></div><div class="uacts"><button class="sbtn gray" data-a="cancel" data-id="${esc(r.id)}">ยกเลิก</button></div></div>`).join("");
  }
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
    touch(); listen(); show();
  });
  setInterval(()=>{if(me){stamp();touch();}},6e4);
  setInterval(()=>{if(me&&location.hash==="#friends")loadPresence();},45e3);
  addEventListener("focus",()=>{if(me){stamp();touch();}});
}

if("serviceWorker" in navigator){
  addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
