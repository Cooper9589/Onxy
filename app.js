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

function show(){
  const t=tabs.includes(location.hash.slice(1))?location.hash.slice(1):"home";
  document.getElementById("title").textContent=names[t];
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
