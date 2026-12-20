const tabs=["home","charts","chat","avatar","menu"];
const names={home:"Home",charts:"Charts",chat:"Chat",avatar:"Avatar",menu:"Menu"};

function show(){
  const t=tabs.includes(location.hash.slice(1))?location.hash.slice(1):"home";
  document.getElementById("title").textContent=names[t];
  document.title="Onxy - "+names[t];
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
