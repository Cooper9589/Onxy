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

const tabs=["home","charts","chat","avatar","menu"];
const names={home:"Home",charts:"Charts",chat:"Chat",avatar:"Avatar",menu:"Menu"};

/* แหล่งข้อมูลของแต่ละหน้า: ตอนนี้ยังไม่มี ต่อไปใส่ฟังก์ชันดึงข้อมูลตรงนี้ เช่น home: () => fetch("...").then(r => r.json())
   ถ้าโหลดเกิน 0.25 วินาที จะขึ้น "กำลังโหลด..." ถ้าไม่มีข้อมูลจะขึ้น "ยังไม่มีรายการ" */
const sources={};
const renderers={};
let seq=0;
async function load(t){
  const state=document.getElementById("state"), msg=document.getElementById("msg"), me=++seq;
  state.hidden=false;
  const fn=sources[t];
  if(!fn){msg.textContent="ยังไม่มีรายการ";return;}
  const timer=setTimeout(()=>{if(me===seq)msg.textContent="กำลังโหลด...";},250);
  try{
    const items=await fn();
    clearTimeout(timer); if(me!==seq)return;
    if(items&&items.length){state.hidden=true;(renderers[t]||(()=>{}))(items);}
    else msg.textContent="ยังไม่มีรายการ";
  }catch(e){clearTimeout(timer);if(me===seq)msg.textContent="โหลดไม่สำเร็จ";}
}

function show(){
  const t=tabs.includes(location.hash.slice(1))?location.hash.slice(1):"home";
  document.getElementById("title").textContent=names[t];
  load(t);
  document.querySelectorAll(".nav a").forEach(a=>{
    const on=a.dataset.tab===t;
    a.classList.toggle("on",on);
    on?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current");
  });
}
addEventListener("hashchange",show);
show();

if("serviceWorker" in navigator){
  addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
