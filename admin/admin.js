(function(){
"use strict";
if(top!==self){document.body.textContent="";return}

var SITE={repo:"cydin/cydin.github.io",branch:"master"};
var VERS={repo:"cydin/script_versions",branch:"main"};
var WHO={name:"Acid",email:"12888355+cydin@users.noreply.github.com"};
var KEY="acid-admin-token";
var $=function(i){return document.getElementById(i)};

var token="",doc=null,siteSha="",uploads={},siteChanges=new Map();
var vers=null,versOld=null,versSha="",versTxt=null,versTxtSha="",versChanges=new Set(),versError="";
var tab="skrip",busy=false,openBoxes={};

/* ---------- small helpers ---------- */
function h(tag,props){
  var e=document.createElement(tag),i,k;
  for(k in props||{}){
    if(k.slice(0,2)==="on")e.addEventListener(k.slice(2),props[k]);
    else if(k in e&&k!=="list")e[k]=props[k];else e.setAttribute(k,props[k]);
  }
  for(i=2;i<arguments.length;i++)[].concat(arguments[i]).forEach(function(c){if(c!=null)e.append(c)});
  return e;
}
function store(v){try{v===null?sessionStorage.removeItem(KEY):sessionStorage.setItem(KEY,v)}catch(e){}}
function stored(){try{return sessionStorage.getItem(KEY)||""}catch(e){return ""}}
function say(t){$("status").textContent=t}
function fromB64(b){return new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g,"")),function(c){return c.charCodeAt(0)}))}
function goodUrl(u){return /^(https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|#[\w-]*)$/i.test(u)}
function ask(title,body,yes){
  return new Promise(function(done){
    var d=$("dlg");$("dlgTitle").textContent=title;$("dlgBody").replaceChildren.apply($("dlgBody"),[].concat(body));
    $("dlgYes").textContent=yes;$("dlgNo").hidden=yes==="OK";d.returnValue="no";
    d.addEventListener("close",function(){done(d.returnValue==="yes")},{once:true});d.showModal();
  });
}
function tell(title,text){return ask(title,h("p",{},text),"OK")}

/* ---------- GitHub ---------- */
function api(path,method,body){
  return fetch("https://api.github.com/repos/"+path,{method:method||"GET",cache:"no-store",referrerPolicy:"no-referrer",
    headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},
    body:body?JSON.stringify(body):undefined
  }).catch(function(){throw new Error("Tidak dapat menghubungi GitHub. Semak internet dan cuba lagi.")}).then(function(r){
    if(r.ok)return r.json();
    var e=new Error({401:"Token salah atau sudah tamat tempoh. Buat token baharu.",403:"Token tiada kebenaran untuk "+path.split("/").slice(0,2).join("/")+". Tetapkan Contents kepada Read and write.",404:"Token tidak boleh membuka "+path.split("/").slice(0,2).join("/")+". Pilih repo itu semasa membuat token.",409:"Ada perubahan lain di GitHub.",422:"Ada perubahan lain di GitHub."}[r.status]||"GitHub memberi ralat "+r.status+". Cuba lagi sebentar.");
    e.status=r.status;throw e;
  });
}
function readFile(where,path,ref){return api(where.repo+"/contents/"+path+"?ref="+encodeURIComponent(ref||where.branch)).then(function(f){return{sha:f.sha,text:fromB64(f.content)}})}
/* A blob that no commit uses changes nothing, but proves the token can write. */
function canWrite(where){return api(where.repo+"/git/blobs","POST",{content:"admin check",encoding:"utf-8"})}
function commit(where,files,expect,message){
  var head,mine;
  return api(where.repo+"/git/ref/heads/"+where.branch).then(function(r){
    head=r.object.sha;
    return Promise.all(Object.keys(expect).map(function(p){return readFile(where,p,head).then(function(f){
      if(f.sha!==expect[p]){var e=new Error(p+" sudah diubah di GitHub sejak admin ini dibuka.");e.conflict=true;throw e}
    })}));
  }).then(function(){return api(where.repo+"/git/commits/"+head)}).then(function(c){
    mine=c.tree.sha;
    return Promise.all(files.map(function(f){
      return api(where.repo+"/git/blobs","POST",f.b64?{content:f.b64,encoding:"base64"}:{content:f.text,encoding:"utf-8"}).then(function(b){f.sha=b.sha;return{path:f.path,mode:"100644",type:"blob",sha:b.sha}});
    }));
  }).then(function(tree){return api(where.repo+"/git/trees","POST",{base_tree:mine,tree:tree})}).then(function(t){
    var me={name:WHO.name,email:WHO.email,date:new Date().toISOString()};
    return api(where.repo+"/git/commits","POST",{message:message,tree:t.sha,parents:[head],author:me,committer:me});
  }).then(function(c){return api(where.repo+"/git/refs/heads/"+where.branch,"PATCH",{sha:c.sha,force:false})}).catch(function(e){
    if(e.status===409||e.status===422)e.conflict=true;throw e;
  });
}

/* ---------- page <-> document ---------- */
function parse(t){
  var d=new DOMParser().parseFromString(t,"text/html");
  if(!d.getElementById("productGrid")||!d.querySelector("[data-edit]"))throw new Error("Laman ini tidak ada penanda admin (data-edit), jadi admin tidak boleh mengubahnya.");
  return d;
}
function html(){
  var l=doc.body.lastChild;if(l&&l.nodeType===3)l.data="\n";
  return "<!DOCTYPE html>\n"+doc.documentElement.outerHTML+"\n";
}
/* Simple marks: **bold**, `code`, [text](link) */
function toMd(n){
  return [].map.call(n.childNodes,function(c){
    if(c.nodeType===3)return c.data.replace(/\s+/g," ");
    if(c.nodeType!==1)return "";
    var t=toMd(c);
    return c.tagName==="STRONG"||c.tagName==="B"?"**"+t+"**":c.tagName==="CODE"?"`"+t+"`":c.tagName==="A"?"["+t+"]("+c.getAttribute("href")+")":c.tagName==="BR"?"\n":t;
  }).join("");
}
function putMd(el,t){
  var re=/\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\n/g,at=0,m;
  el.textContent="";
  function mk(tag,x){var e=doc.createElement(tag);e.textContent=x;return e}
  while((m=re.exec(t))){
    if(m.index>at)el.append(t.slice(at,m.index));at=re.lastIndex;
    if(m[1])el.append(mk("strong",m[1]));else if(m[2])el.append(mk("code",m[2]));
    else if(m[3]){if(goodUrl(m[4]))el.append(link(mk("a",m[3]),m[4]));else el.append(m[3])}
    else el.append(doc.createElement("br"));
  }
  if(at<t.length)el.append(t.slice(at));
}
function link(a,u){
  a.setAttribute("href",u);
  if(/^https?:/i.test(u)){a.setAttribute("rel","noopener");a.setAttribute("target","_blank")}else{a.removeAttribute("rel");a.removeAttribute("target")}
  return a;
}

/* ---------- changes ---------- */
var pvTimer=0;
function changed(what,key){siteChanges.set(key||what,what);after()}
function versChanged(what){versChanges.add(what);mark()}
function after(){mark();clearTimeout(pvTimer);pvTimer=setTimeout(preview,450)}
function mark(){
  var n=siteChanges.size+versChanges.size;
  $("publish").disabled=busy||!n;$("publish").textContent=n?"Terbitkan ("+n+")":"Terbitkan";
  if(n&&!busy)say("Ada perubahan yang belum diterbitkan");
}
addEventListener("beforeunload",function(e){if(siteChanges.size||versChanges.size)e.preventDefault()});

/* ---------- form fields ---------- */
function field(label,value,set,opt){
  opt=opt||{};
  var i=h(opt.area?"textarea":"input",{value:value,oninput:function(){set(i.value)}});
  if(opt.area)i.rows=opt.rows||2;if(opt.type)i.type=opt.type;if(opt.ph)i.placeholder=opt.ph;
  return h("label",{},label,i,opt.help?h("span",{className:"help"},opt.help):null);
}
function tick(label,on,set){var i=h("input",{type:"checkbox",checked:on,onchange:function(){set(i.checked)}});return h("label",{className:"tick"},i,label)}
function pick(label,value,opts,set){
  var s=h("select",{onchange:function(){set(s.value)}},opts.map(function(o){return h("option",{value:o[0]},o[1])}));s.value=value;
  return label?h("label",{},label,s):s;
}
function urlField(label,value,set,opt){
  var w=h("span",{className:"warn"}),f=field(label,value,function(v){v=v.trim();var ok=!v||goodUrl(v);w.textContent=ok?"":"Pautan mesti bermula dengan https://";if(ok)set(v)},opt);
  f.append(w);return f;
}
function box(key,title,note,build){
  var d=h("details",{className:"box",open:!!openBoxes[key]},h("summary",{},title+" ",note?h("small",{},note):null)),made=false;
  function fill(){if(!made&&d.open){made=true;d.append(h("div",{className:"in"},build()))}}
  d.addEventListener("toggle",function(){openBoxes[key]=d.open;fill()});fill();return d;
}
function moveButtons(el,redraw,name,what){
  function go(up){
    var s=up?el.previousElementSibling:el.nextElementSibling;if(!s)return;
    up?s.before(el):s.after(el);changed("Susunan "+what);redraw();
  }
  return [h("button",{type:"button",className:"sm",disabled:!el.previousElementSibling,onclick:function(){go(true)}},"Naik"),
    h("button",{type:"button",className:"sm",disabled:!el.nextElementSibling,onclick:function(){go(false)}},"Turun"),
    h("button",{type:"button",className:"sm danger",onclick:function(){
      ask("Padam "+name+"?",h("p",{},"Ia hilang dari laman selepas awak terbitkan. Awak boleh kembalikannya dari tab Sejarah."),"Padam").then(function(y){if(y){el.remove();changed("Padam "+name,el.dataset.key);redraw()}});
    }},"Padam")];
}

/* ---------- tab: scripts ---------- */
var COLORS=[["","Putih"],["red","Merah"],["blue","Biru"],["dark","Gelap"]];
function q(el,s){return el.querySelector(s)}
function cards(){return [].slice.call(doc.querySelectorAll("#productGrid>.card"))}
function nameOf(c){return q(c,"h3").textContent.trim()||"Skrip tanpa nama"}
function seeCard(c){show("#productGrid>.card:nth-of-type("+(cards().indexOf(c)+1)+")")}
function rows(title,items,make,add){return h("fieldset",{},h("legend",{},title),items.map(make),h("div",{},h("button",{type:"button",className:"sm",onclick:add},"Tambah")))}

function tabScripts(){
  var list=cards().map(function(c,i){
    if(!c.dataset.key)c.dataset.key=q(c,".card-actions a")&&(q(c,".card-actions a").getAttribute("href").match(/\d+$/)||[])[0]||"s"+Date.now()+i;
    var d=box("c"+c.dataset.key,nameOf(c),q(c,".price").textContent+(c.hidden?", disembunyikan":""),function(){return cardForm(c)});
    d.addEventListener("toggle",function(){if(d.open)seeCard(c)});return d;
  });
  return [h("p",{className:"help"},"Buka skrip untuk ubah nama, harga, gambar dan pautan."),list,
    h("div",{},h("button",{type:"button",className:"main",onclick:addCard},"Tambah skrip"))];
}
function cardForm(c){
  var old=nameOf(c),m=q(c,".card-media"),top=q(c,".media-top"),tags=q(c,".tag-row"),acts=q(c,".card-actions"),note=q(c,".card-note"),img=q(m,".card-img");
  function ch(){changed(nameOf(c),c.dataset.key)}
  var demo=[].some.call(m.children,function(x){return !x.matches(".card-img,.media-top")});
  var cats=(c.dataset.cat||"").split(/\s+/).filter(Boolean);
  var file=h("input",{type:"file",accept:"image/png,image/jpeg,image/webp",onchange:function(){
    if(file.files[0])addImage(file.files[0],nameOf(c)).then(function(p){
      var im=q(m,".card-img")||m.appendChild(doc.createElement("img"));im.className="card-img";im.setAttribute("src",p);im.setAttribute("alt",nameOf(c));im.setAttribute("loading","lazy");
      m.setAttribute("data-media","image");ch();draw();
    }).catch(function(e){tell("Gambar tidak dapat digunakan",e.message)});
  }});
  return [
    h("div",{className:"pair"},
      field("Nama",q(c,"h3").textContent,function(v){q(c,"h3").textContent=v;if(q(m,".card-img"))q(m,".card-img").setAttribute("alt",v);ch()}),
      field("Harga",q(c,".price").textContent,function(v){var p=q(c,".price");p.textContent=v;p.classList.toggle("free",/^(free|percuma)$/i.test(v.trim()));ch()},{ph:"$15 atau Free"})),
    field("Penerangan",toMd(q(c,".card-desc")).trim(),function(v){putMd(q(c,".card-desc"),v);ch()},{area:1,rows:4,help:"Tulis **teks** untuk huruf tebal."}),
    field("Tag, asingkan dengan koma",[].map.call(tags.children,function(t){return t.textContent}).join(", "),function(v){
      tags.replaceChildren.apply(tags,v.split(",").map(function(x){return x.trim()}).filter(Boolean).map(function(x){var s=doc.createElement("span");s.className="tag";s.textContent=x;return s}));ch();
    }),
    rows("Label atas gambar",[].slice.call(top.children),function(p){
      return h("div",{className:"line"},h("input",{value:p.textContent,"aria-label":"Teks label",oninput:function(){p.textContent=this.value;ch()}}),
        pick("",["red","blue","dark"].filter(function(x){return p.classList.contains(x)})[0]||"",COLORS,function(v){p.className=("pill "+v).trim();ch()}),
        h("button",{type:"button",className:"sm",onclick:function(){p.remove();ch();draw()}},"Buang"));
    },function(){var p=doc.createElement("span");p.className="pill";p.textContent="New";top.append(p);ch();draw()}),
    rows("Butang: teks dan pautan",[].slice.call(acts.children),function(a){
      return h("div",{className:"line"},h("input",{value:a.textContent.trim(),"aria-label":"Teks butang",oninput:function(){a.textContent=this.value;ch()}}),
        h("input",{value:a.getAttribute("href"),"aria-label":"Pautan butang",oninput:function(){var v=this.value.trim(),ok=goodUrl(v);this.setCustomValidity(ok?"":"Pautan mesti bermula dengan https://");this.reportValidity();link(a,ok?v:"#");ch()}}),
        h("button",{type:"button",className:"sm",onclick:function(){a.remove();ch();draw()}},"Buang"));
    },function(){var a=doc.createElement("a");a.className="btn small "+(acts.children.length?"ghost":"primary");a.textContent=acts.children.length?"Ask on Discord":"Buy on Tebex";link(a,q(doc,acts.children.length?'[data-link="discord"]':'[data-link="store"]').getAttribute("href"));acts.append(a);ch();draw()}),
    urlField("Pautan video preview",note&&q(note,"a")?q(note,"a").getAttribute("href"):"",function(v){
      var n=q(c,".card-note");if(!v){if(n)n.remove()}else{
        if(!n){n=doc.createElement("p");n.className="card-note";var a=doc.createElement("a");a.textContent="Watch the preview";n.append(a);acts.before(n)}
        link(q(n,"a"),v);
      }ch();
    },{ph:"https://youtu.be/…",help:"Kosongkan kalau tiada video."}),
    h("fieldset",{},h("legend",{},"Gambar"),img?h("img",{className:"thumb",src:uploads[img.getAttribute("src")]?uploads[img.getAttribute("src")].url:"../"+img.getAttribute("src"),alt:""}):h("p",{className:"help"},demo?"Sekarang menggunakan demo interaktif. Pilih gambar untuk menggantikannya.":"Belum ada gambar."),file,
      img?h("div",{},h("button",{type:"button",className:"sm",onclick:function(){q(m,".card-img").remove();m.removeAttribute("data-media");ch();draw()}},demo?"Guna semula demo":"Buang gambar")):null),
    h("fieldset",{},h("legend",{},"Penapis"),h("div",{className:"row"},[["pvp","PvP"],["vip","VIP"],["free","Free"]].map(function(x){return tick(x[1],cats.indexOf(x[0])>-1,function(on){cats=cats.filter(function(y){return y!==x[0]});if(on)cats.push(x[0]);c.dataset.cat=cats.join(" ");ch()})}))),
    pick("Saiz kad",c.classList.contains("full")?"full":c.classList.contains("featured")?"featured":"",[["","Biasa"],["featured","Lebar"],["full","Penuh satu baris"]],function(v){c.className=("card "+v).trim();ch()}),
    tick("Sembunyikan dari laman",c.hidden,function(on){c.hidden=on;ch();draw()}),
    h("div",{className:"row"},moveButtons(c,draw,old,"skrip"))
  ];
}
function addCard(){
  var c=doc.createElement("article"),k="s"+Date.now();c.className="card";c.dataset.cat="pvp";c.dataset.key=k;
  c.innerHTML='<div class="card-media" style="background:var(--blue);"><div class="media-top"><span class="pill red">New</span></div></div><div class="card-body"><div class="card-head"><h3>Skrip baharu</h3><p class="price">$15</p></div><p class="card-desc"></p><div class="tag-row"></div><div class="card-actions"><a class="btn primary small" rel="noopener" target="_blank">Buy on Tebex</a></div></div>';
  q(c,"a").setAttribute("href",q(doc,'[data-link="store"]').getAttribute("href"));
  $doc("productGrid").append(c);openBoxes["c"+k]=true;changed("Skrip baharu",k);draw();seeCard(c);
  var last=$("panel").querySelectorAll("details.box");last[last.length-1].scrollIntoView();
}
function $doc(i){return doc.getElementById(i)}
function addImage(f,name){
  if(!/^image\/(png|jpeg|webp)$/.test(f.type))return Promise.reject(new Error("Guna fail PNG, JPG atau WebP."));
  return createImageBitmap(f).catch(function(){throw new Error("Fail ini rosak atau bukan gambar.")}).then(function(b){
    var k=Math.min(1,1280/b.width),c=h("canvas",{width:Math.round(b.width*k),height:Math.round(b.height*k)});c.getContext("2d").drawImage(b,0,0,c.width,c.height);
    var url=c.toDataURL("image/webp",.86),ext="webp";if(url.indexOf("data:image/webp")!==0){url=c.toDataURL("image/jpeg",.88);ext="jpg"}
    var p="assets/uploads/"+(name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"gambar")+"-"+Date.now().toString(36)+"."+ext;
    uploads[p]={url:url,b64:url.split(",")[1]};return p;
  });
}

/* ---------- tab: text ---------- */
function tabText(){
  var groups={};
  [].forEach.call(doc.querySelectorAll("[data-edit]"),function(el){var p=el.dataset.edit.split(": ");(groups[p[0]]=groups[p[0]]||[]).push([p.slice(1).join(": ")||p[0],el])});
  return [h("p",{className:"help"},"Tulis **teks** untuk huruf tebal, `kod` untuk nama fail, dan [teks](https://pautan) untuk pautan."),
    Object.keys(groups).map(function(g){return box("t"+g,g,"",function(){return groups[g].map(function(x){
      var f=field(x[0],toMd(x[1]).trim(),function(v){putMd(x[1],v);changed("Teks "+g)},{area:1,rows:1});
      f.addEventListener("focusin",function(){show('[data-edit="'+x[1].dataset.edit+'"]')});return f;
    })})})];
}

/* ---------- tab: questions ---------- */
function tabFaq(){
  var l=q(doc,".faq-list");
  return [[].map.call(l.children,function(d){
    if(!d.dataset.key)d.dataset.key="f"+Math.random().toString(36).slice(2,8);
    var s=q(d,"summary"),a=q(d,".answer"),name=s.textContent.trim()||"Soalan baharu";
    return box(d.dataset.key,name,"",function(){return [
      field("Soalan",s.textContent.trim(),function(v){s.textContent=v;changed("Soalan lazim")}),
      field("Jawapan",toMd(a).trim(),function(v){putMd(a,v);changed("Soalan lazim")},{area:1,rows:4,help:"Pautan: [teks](https://pautan)"}),
      h("div",{className:"row"},moveButtons(d,draw,name,"soalan"))]});
  }),h("div",{},h("button",{type:"button",className:"main",onclick:function(){
    var d=doc.createElement("details"),k="f"+Date.now();d.className="faq";d.dataset.key=k;d.innerHTML='<summary></summary><div class="answer"></div>';l.append(d);openBoxes[k]=true;changed("Soalan lazim");draw();
  }},"Tambah soalan"))];
}

/* ---------- tab: versions ---------- */
function hiddenList(){return (q(doc,"#pick").getAttribute("data-hide")||"").split(",").filter(Boolean)}
function setHidden(k,on){var l=hiddenList().filter(function(x){return x!==k});if(on)l.push(k);q(doc,"#pick").setAttribute("data-hide",l.join(","));changed("Paparan versi "+k)}
function tabVersions(){
  if(!vers)return [h("p",{className:"warn"},versError||"Senarai versi tidak dapat dibuka.")];
  var nk=h("input",{placeholder:"contoh: x_garages","aria-label":"Nama folder skrip"});
  return [h("p",{className:"help"},"Ini mengubah repo script_versions. Skrip di server pelanggan yang menyemak repo ini akan nampak nombor baharu, jadi naikkan versi hanya selepas fail siap di Tebex."),
    Object.keys(vers).map(function(k){var v=vers[k];return box("v"+k,k,v.version+(hiddenList().indexOf(k)>-1?", tidak dipaparkan":""),function(){
      var w=h("span",{className:"warn"});
      var f=field("Versi terkini",v.version,function(x){v.version=x.trim();w.textContent=okVer(v.version)?(versOld[k]&&cmp(v.version,versOld[k].version)<0?"Lebih rendah daripada versi sekarang ("+versOld[k].version+").":""):"Guna nombor dan titik, contohnya 4.2.1";versChanged(k)});f.append(w);
      return [f,field("Apa yang berubah, satu baris setiap satu",String(v.changelog||"").replace(/^\s*-\s*/gm,""),function(x){
        v.changelog=x.split("\n").map(function(t){return t.trim().replace(/^-\s*/,"")}).filter(Boolean).map(function(t){return "- "+t}).join("\n");versChanged(k);
      },{area:1,rows:5,help:"Tulis dalam bahasa Inggeris kerana pelanggan membacanya."}),
      tick("Papar dalam semakan versi di laman",hiddenList().indexOf(k)<0,function(on){setHidden(k,!on)})];
    })}),
    h("fieldset",{},h("legend",{},"Skrip baharu"),h("div",{className:"row"},nk,h("button",{type:"button",onclick:function(){
      var k=nk.value.trim();if(!/^[a-z0-9_-]+$/i.test(k))return tell("Nama tidak sah","Guna nama folder skrip: huruf, nombor dan _ sahaja.");
      if(vers[k])return tell("Sudah ada",k+" sudah ada dalam senarai.");
      vers[k]={version:"1.0.0",changelog:"- Initial Release"};openBoxes["v"+k]=true;versChanged(k);draw();
    }},"Tambah")))];
}
function okVer(v){return /^\d+(\.\d+){1,3}$/.test(v)}
function cmp(a,b){a=a.split(".");b=b.split(".");for(var i=0;i<4;i++){var d=(+a[i]||0)-(+b[i]||0);if(d)return d}return 0}

/* ---------- tab: settings ---------- */
function lum(x){var c=[1,3,5].map(function(i){var v=parseInt(x.substr(i,2),16)/255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*c[0]+.7152*c[1]+.0722*c[2]}
function ratio(a,b){a=lum(a);b=lum(b);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}
function tabSettings(){
  var n=$doc("notice"),th=$doc("theme"),meta=function(s){return q(doc,s)};
  function linkSet(key){return function(v){
    var a=q(doc,'[data-link="'+key+'"]'),old=a.getAttribute("href");if(!v)return;
    [].forEach.call(doc.querySelectorAll("a[href]"),function(x){if(x.getAttribute("href")===old)x.setAttribute("href",v)});changed("Pautan "+key);
  }}
  function color(name,label,other){
    var w=h("span",{className:"warn"}),cur=(th.textContent.match(new RegExp("--"+name+":(#[0-9a-f]{6})","i"))||[])[1]||"#000000";
    var f=field(label,cur,function(v){th.textContent=th.textContent.replace(new RegExp("(--"+name+":)#[0-9a-f]{6}","i"),"$1"+v);if(name==="blue")meta('meta[name="theme-color"]').setAttribute("content",v);
      w.textContent=ratio(v,other)<4.5?"Teks sukar dibaca atas warna ini.":"";changed("Warna")},{type:"color"});f.append(w);return f;
  }
  return [
    h("div",{className:"box in"},h("h2",{},"Pengumuman"),tick("Papar jalur pengumuman di atas laman",!n.hidden,function(on){n.hidden=!on;changed("Pengumuman");show("#notice")}),
      field("Teks",toMd(n).trim(),function(v){putMd(n,v);changed("Pengumuman")},{area:1,rows:2,ph:"20% off this week. [Open the store](https://acid.tebex.io/)"})),
    h("div",{className:"box in"},h("h2",{},"Pautan utama"),h("p",{className:"help"},"Menukar semua butang yang menggunakan pautan ini."),
      urlField("Discord",q(doc,'[data-link="discord"]').getAttribute("href"),linkSet("discord")),urlField("Kedai Tebex",q(doc,'[data-link="store"]').getAttribute("href"),linkSet("store"))),
    h("div",{className:"box in"},h("h2",{},"Google dan perkongsian"),
      field("Tajuk laman",doc.title,function(v){doc.title=v;meta('meta[property="og:title"]').setAttribute("content",v);changed("Tajuk laman")}),
      field("Penerangan",meta('meta[name="description"]').getAttribute("content"),function(v){meta('meta[name="description"]').setAttribute("content",v);meta('meta[property="og:description"]').setAttribute("content",v);changed("Penerangan laman")},{area:1,rows:3})),
    h("div",{className:"box in"},h("h2",{},"Warna"),h("div",{className:"pair"},color("blue","Biru utama","#ffffff"),color("red","Merah","#ffffff"),color("yellow","Kuning","#171c45")))
  ];
}

/* ---------- tab: history ---------- */
function tabHistory(){
  var out=h("div",{className:"in box"},"Memuatkan…");
  api(SITE.repo+"/commits?path=index.html&per_page=20&sha="+SITE.branch).then(function(l){
    out.replaceChildren.apply(out,l.map(function(c,i){
      return h("div",{className:"row"},h("div",{style:""},h("b",{},c.commit.message.split("\n")[0]),h("br"),h("span",{className:"help"},new Date(c.commit.author.date).toLocaleString("ms-MY",{dateStyle:"medium",timeStyle:"short"}))),
        i?h("button",{type:"button",className:"sm",onclick:function(){
          readFile(SITE,"index.html",c.sha).then(function(f){var d=parse(f.text);return ask("Muat versi ini?",h("p",{},"Pratonton akan menunjukkan versi lama. Laman sebenar hanya berubah selepas awak tekan Terbitkan. Perubahan yang belum diterbitkan akan hilang."),"Muat").then(function(y){
            if(!y)return;doc=d;siteChanges=new Map([["lama","Kembali ke versi "+new Date(c.commit.author.date).toLocaleDateString("ms-MY")]]);after();
          })}).catch(function(e){tell("Versi ini tidak boleh dimuat",e.message)});
        }},"Muat"):h("span",{className:"help"},"Sekarang"));
    }));
  }).catch(function(e){out.textContent=e.message});
  return [h("p",{className:"help"},"Tersilap? Muat versi lama, semak pratonton, kemudian terbitkan."),out];
}

/* ---------- drawing ---------- */
var TABS=[["skrip","Skrip",tabScripts],["teks","Teks",tabText],["soalan","Soalan",tabFaq],["versi","Versi",tabVersions],["tetapan","Tetapan",tabSettings],["sejarah","Sejarah",tabHistory]];
function draw(){
  $("tabs").replaceChildren.apply($("tabs"),TABS.map(function(t){return h("button",{type:"button","aria-current":String(t[0]===tab),onclick:function(){tab=t[0];draw();$("panel").scrollTop=0}},t[1])}));
  var p=$("panel"),y=p.scrollTop,t=TABS.filter(function(x){return x[0]===tab})[0];
  p.replaceChildren();t[2]().flat().forEach(function(e){if(e)p.append(e)});p.scrollTop=y;
}

/* ---------- preview ---------- */
var pvY=0,pvW=1280,pvGo="",frame=$("frame");
var HELPER='<script>(function(){var s=function(q){var e=q&&document.querySelector(q);if(e)e.scrollIntoView({block:"center",behavior:"instant"})};addEventListener("scroll",function(){parent.postMessage({y:scrollY},"*")});addEventListener("message",function(e){if(e.source===parent&&e.data.go)s(e.data.go)});var f=function(){var g=GO;g?s(g):scrollTo({top:TOP,behavior:"instant"})};f();addEventListener("load",f)})()<\/script>';
function preview(){frame.src="preview.html?"+Date.now()}
addEventListener("message",function(e){
  if(e.source!==frame.contentWindow||!e.data)return;
  if(e.data.ready){
    var t=html().replace(/(src|href)="assets\/([^"]*)"/g,function(_,a,p){var u=uploads["assets/"+p];return a+'="'+(u?u.url:"../assets/"+p)+'"'}).replace(/url\(assets\//g,"url(../assets/");
    var s=HELPER.replace("GO",function(){return JSON.stringify(pvGo).replace(/</g,"\\u003c")}).replace("TOP",String(+pvY||0)),i=t.lastIndexOf("</body>");
    pvGo="";frame.contentWindow.postMessage({html:t.slice(0,i)+s+t.slice(i)},"*");
  }else if(typeof e.data.y==="number")pvY=e.data.y;
});
function show(sel){pvGo=sel;if(frame.contentWindow)frame.contentWindow.postMessage({go:sel},"*");setTimeout(function(){if(pvGo===sel)pvGo=""},900)}
function fit(){
  var r=$("stage").getBoundingClientRect(),k=Math.min(1,r.width/pvW);if(!r.width)return;
  frame.style.width=pvW+"px";frame.style.height=r.height/k+"px";frame.style.transform="scale("+k+")";frame.style.left=Math.max(0,(r.width-pvW*k)/2)+"px";
}
new ResizeObserver(fit).observe($("stage"));
document.querySelector(".viewbar").addEventListener("click",function(e){
  var b=e.target.closest("[data-w]");if(!b)return;pvW=+b.dataset.w;[].forEach.call(this.querySelectorAll("[data-w]"),function(x){x.setAttribute("aria-pressed",x===b)});fit();
});

/* ---------- publish ---------- */
function problems(){
  var l=[];
  if(siteChanges.size){
    cards().forEach(function(c){
      if(c.hidden)return;var n=nameOf(c);
      if(!q(c,"h3").textContent.trim())l.push("Ada skrip tanpa nama.");
      if(!q(c,".price").textContent.trim())l.push(n+": harga kosong.");
      if(!toMd(q(c,".card-desc")).trim())l.push(n+": penerangan kosong.");
      [].forEach.call(c.querySelectorAll(".card-actions a"),function(a){if(!a.textContent.trim())l.push(n+": ada butang tanpa teks.");if(!goodUrl(a.getAttribute("href"))||a.getAttribute("href")==="#")l.push(n+": pautan butang tidak sah.")});
    });
    [].forEach.call(doc.querySelectorAll(".faq"),function(d){if(!q(d,"summary").textContent.trim()||!toMd(q(d,".answer")).trim())l.push("Ada soalan atau jawapan kosong.")});
    if(!doc.title.trim())l.push("Tajuk laman kosong.");
    if(!$doc("notice").hidden&&!$doc("notice").textContent.trim())l.push("Pengumuman dihidupkan tetapi teksnya kosong.");
  }
  versChanges.forEach(function(k){if(!okVer(vers[k].version))l.push(k+": nombor versi tidak sah.")});
  return l;
}
function publish(){
  var bad=problems();if(bad.length)return ask("Betulkan ini dahulu",h("ul",{},bad.map(function(x){return h("li",{},x)})),"OK");
  var low=[];versChanges.forEach(function(k){if(versOld[k]&&cmp(vers[k].version,versOld[k].version)<0)low.push(k+" turun dari "+versOld[k].version+" ke "+vers[k].version)});
  ask("Terbitkan perubahan ini?",[h("ul",{},Array.from(siteChanges.values()).map(function(x){return h("li",{},x)}),Array.from(versChanges).map(function(x){return h("li",{},"Versi "+x+": "+vers[x].version)})),low.length?h("p",{className:"warn"},"Semak semula: "+low.join("; ")+"."):null].filter(Boolean),"Terbitkan").then(function(y){
    if(!y)return;busy=true;mark();say("Menerbitkan…");$("app").inert=true;
    var sent="",p=Promise.resolve();
    if(versChanges.size)p=p.then(function(){
      var files=[{path:"version.json",text:JSON.stringify(vers,null,2)+"\n"}],expect={"version.json":versSha};
      if(versTxt!==null){
        var t=versTxt;versChanges.forEach(function(k){t=t.replace(new RegExp("^("+k+":).*$","m"),function(_,a){return a+vers[k].version})});
        if(t!==versTxt){files.push({path:"version.txt",text:t});expect["version.txt"]=versTxtSha}
      }
      return commit(VERS,files,expect,"Update "+Array.from(versChanges).map(function(k){return k+" "+vers[k].version}).join(", ")).then(function(){
        versSha=files[0].sha;if(files[1]){versTxt=files[1].text;versTxtSha=files[1].sha}
        versOld=JSON.parse(JSON.stringify(vers));versChanges.clear();
      });
    });
    if(siteChanges.size)p=p.then(function(){
      sent=html();
      var files=[{path:"index.html",text:sent}];Object.keys(uploads).forEach(function(u){if(!uploads[u].done&&sent.indexOf('"'+u+'"')>-1)files.push({path:u,b64:uploads[u].b64,up:u})});
      return commit(SITE,files,{"index.html":siteSha},"Update site from admin").then(function(){
        siteSha=files[0].sha;files.forEach(function(f){if(f.up)uploads[f.up].done=true});siteChanges.clear();
      });
    });
    p.then(function(){busy=false;mark();draw();if(sent)waitLive(sent);else say("Versi sudah dikemas kini")}).catch(function(e){
      busy=false;mark();say("Belum diterbitkan");
      if(e.conflict)return ask("Laman sudah berubah di GitHub",h("p",{},"Awak atau program lain sudah push perubahan baharu. Muat semula untuk mendapat versi terkini. Perubahan dalam tab ini yang belum diterbitkan akan hilang."),"Muat semula").then(function(y){if(y){siteChanges.clear();versChanges.clear();location.reload()}});
      tell("Tidak dapat menerbitkan",e.message+" Perubahan awak masih ada di sini.");
    }).finally(function(){$("app").inert=false});
  });
}
function waitLive(sent){
  var n=0;say("Diterbitkan. Menunggu laman dikemas kini…");
  (function look(){
    fetch("../index.html?"+Date.now(),{cache:"no-store"}).then(function(r){return r.text()}).catch(function(){return ""}).then(function(t){
      if(siteChanges.size||versChanges.size||busy)return;
      if(t===sent)say("Laman sudah live dengan perubahan awak");
      else if(++n<30)setTimeout(look,8000);else say("Sudah disimpan di GitHub. Laman mungkin mengambil beberapa minit lagi.");
    });
  })();
}
$("publish").addEventListener("click",publish);

/* ---------- sign in ---------- */
function start(){
  return Promise.all([readFile(SITE,"index.html"),canWrite(SITE)]).then(function(r){
    doc=parse(r[0].text);siteSha=r[0].sha;
    return Promise.all([readFile(VERS,"version.json"),readFile(VERS,"version.txt").catch(function(e){if(e.status===404)return null;throw e}),canWrite(VERS)]).then(function(v){
      vers=JSON.parse(v[0].text);versOld=JSON.parse(v[0].text);versSha=v[0].sha;if(v[1]){versTxt=v[1].text;versTxtSha=v[1].sha}
    }).catch(function(e){vers=null;versError=e.message});
  }).then(function(){store(token);$("token").value="";$("login").hidden=true;$("app").hidden=false;say("Semua sudah disimpan");draw();fit();preview()});
}
$("loginForm").addEventListener("submit",function(e){
  e.preventDefault();var b=this.querySelector("button");token=$("token").value.trim();if(!token)return;
  b.disabled=true;$("loginMsg").textContent="";
  start().catch(function(x){token="";store(null);$("loginMsg").textContent=x.message}).finally(function(){b.disabled=false});
});
$("logout").addEventListener("click",function(){
  (siteChanges.size||versChanges.size?ask("Keluar tanpa menerbitkan?",h("p",{},"Perubahan yang belum diterbitkan akan hilang."),"Keluar"):Promise.resolve(true)).then(function(y){if(y){siteChanges.clear();versChanges.clear();store(null);location.reload()}});
});
token=stored();
if(token)start().catch(function(x){token="";store(null);$("loginMsg").textContent=x.message});
})();
