(function(){
"use strict";
const KEY="nchu-graduation-audit-v1", $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const criteria=[
{id:"ge-domain-total",name:"通識｜人文＋社會＋自然合計",target:6,scope:"ge-aggregate",note:"三個領域各至少1門，三領域合計至少6學分。"},
{id:"required",name:"電機系專業必修",target:55,scope:"course",note:"依適用年度必修課程核對；跨系開課課程仍須正式對照。"},
{id:"elective",name:"電機系專業選修",target:27,scope:"course",note:"外系課程是否採計，依系上規定與核准結果。"},
{id:"ge-core",name:"通識｜核心素養",target:3,scope:"ge",note:"至少3學分；電機系免修的資訊素養課不採計。"},
{id:"ge-language",name:"通識｜語文素養",target:10,scope:"ge",note:"本國語文4＋外國語文6，共10學分。"},
{id:"ge-humanities",name:"通識｜人文領域",target:1,unit:"course",scope:"ge",note:"至少1門；與社會、自然領域合計至少6學分。"},
{id:"ge-social",name:"通識｜社會領域",target:1,unit:"course",scope:"ge",note:"至少1門；與人文、自然領域合計至少6學分。"},
{id:"ge-natural",name:"通識｜自然領域",target:1,unit:"course",scope:"ge",note:"至少1門；工程科技最多採計1門。"},
{id:"ge-integrated",name:"通識｜統合領域",target:4,scope:"ge",note:"至少4學分；依通識中心及系所認定。"},
{id:"ge-extra",name:"通識｜總額補足",target:5,scope:"ge",note:"核心3＋語文10＋領域10合計23，至少再補5學分至28。"},
{id:"ge-exempt",name:"資訊素養：程式設計與AI應用",target:0,scope:"exempt",note:"電機系依畢業條件免修；即使修習也不得採計通識畢業學分。"},
{id:"project",name:"畢業專題（一）（二）",target:4,scope:"project",note:"兩科各2學分；獨立檢查，不重複加進系必修／選修。"},
{id:"pe",name:"體育必修",target:2,scope:"pe",note:"必修2學分，不計入128畢業總學分。"}
];
let allocations={};try{allocations=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){}
// Detailed catalog (115-1 EE offerings / domain modules / cross-domain
// specialties / credit programs) is loaded through src/catalog-data.js when
// present. Its courses join "我的修課" so they can be allocated by hand to a
// graduation criterion, but candidate categories and module/program progress
// stay explicitly unrecognized: they never feed progress() or the
// requirement satisfaction rate below.
let catalog={courses:[],groups:[]},catalogFailures=[],catalogState="loading",catalogLoadTried=false,baseLoadFailed=false,baseSettled=false;
function selectedIds(){try{const ids=JSON.parse(localStorage.getItem("nchu-my-courses-v1")||"[]");return Array.isArray(ids)?ids:[]}catch(e){return[]}}
function allCourses(){let imp=[];try{imp=JSON.parse(localStorage.getItem("nchu-course-map-imports-v1")||"[]")}catch(e){}const ids=selectedIds(),seen=new Set(),out=[];for(const c of (window.nchuCourseMapData?.courses||[]).concat(Array.isArray(imp)?imp:[],catalog.courses||[])){if(!c||!c.id||seen.has(c.id))continue;seen.add(c.id);if(ids.includes(c.id))out.push(c)}return out}
function assigned(){return Object.values(allocations).flat().map(x=>x.courseId)}
function amount(id){return (allocations[id]||[]).filter(x=>x.state==="done").reduce((n,a)=>n+(Number(allCourses().find(c=>c.id===a.courseId)?.credits)||0),0)}
function count(id,state){return (allocations[id]||[]).filter(a=>!state||a.state===state).length}
function geAmount(){return criteria.filter(c=>c.scope==="ge").reduce((n,c)=>n+amount(c.id),0)}
function totalAmount(){return amount("required")+amount("elective")+geAmount()}
function domainTotal(){return amount("ge-humanities")+amount("ge-social")+amount("ge-natural")}
function domainReady(){return ["ge-humanities","ge-social","ge-natural"].every(id=>count(id,"done")>0)&&domainTotal()>=6}
function progress(c){if(c.id==="total")return {value:totalAmount(),target:128,done:totalAmount()>=128};if(c.id==="ge-total")return {value:geAmount(),target:28,done:geAmount()>=28};if(c.id==="ge-domain-total")return {value:domainTotal(),target:6,done:domainReady()};if(c.scope==="exempt")return {value:0,target:0,done:false};if(c.id==="project")return {value:amount(c.id),target:4,done:amount(c.id)>=4&&count(c.id,"done")>=2};if(c.unit==="course"){let n=count(c.id,"done");return {value:n,target:1,done:n>0}}let v=amount(c.id);return {value:v,target:c.target,done:v>=c.target}}
function hasFuture(c){if(c.id==="total")return Object.values(allocations).flat().some(x=>x.state==="planned");if(c.id==="ge-total")return criteria.filter(x=>x.scope==="ge").some(x=>count(x.id,"planned")>0);if(c.id==="ge-domain-total")return ["ge-humanities","ge-social","ge-natural"].some(id=>count(id,"planned")>0);return count(c.id,"planned")>0}
function state(c,p){if(c.scope==="exempt")return "gray";return p.done?"green":hasFuture(c)?"both":"red"}
const kindLabels={"domain-module":"領域模組","domainModules":"領域模組","module":"領域模組","cross-domain":"跨域專長","crossDomain":"跨域專長","credit-program":"學分學程","creditPrograms":"學分學程","ee-offerings":"115-1 電機開課","ee-offerings-1151":"115-1 電機開課","ee1151":"115-1 電機開課","candidate":"候選類別"};
const num=v=>(v===null||v===undefined||v===""||!Number.isFinite(Number(v)))?null:Number(v);
const fmt=v=>{const n=num(v);return n===null?"待確認":(Math.round(n*10)/10).toString()};
function catalogNotice(){
 if(catalogState==="loading")return '<p class="audit-footnote">詳細課程目錄（115-1 開課／領域模組／跨域專長／學分學程）載入中…</p>';
 if(catalogState==="unavailable")return '<p class="audit-footnote">詳細課程目錄模組（src/catalog-data.js）尚未載入，以下候選進度暫時無法顯示；上方畢業條件與手動配置不受影響。</p>';
 if(catalogState==="failed")return '<p class="audit-footnote">詳細課程目錄載入失敗，以下候選進度暫時無法顯示；上方畢業條件與手動配置不受影響，請稍後重新整理。</p>';
 if(catalogState==="partial")return '<p class="audit-footnote">詳細課程目錄有 '+(catalogFailures.length||1)+' 份資料載入失敗，已載入的部分照常顯示，未載入的模組／學程進度暫缺。</p>';
 return "";
}
function catalogProgressHtml(){
 const head='<div class="audit-top" style="margin-top:18px"><div><span class="eyebrow">CANDIDATE PROGRESS · UNRECOGNIZED</span><h2>候選類別／模組學程進度（未認列）</h2><p>依「我的修課」勾選自動計算各領域模組、跨域專長、學分學程與候選類別的已勾學分、還差學分與完成比例。全部為候選／待確認，尚未經課號級對照與校方認列，<b>不計入上方畢業條件符合率，也不自動配置到必修／選修等畢業條件</b>；要計入畢業條件，仍須在上方手動配置，正式採計以學校及系所審核為準。總學分以課名＋學分＋開課單位去重、只算一次；同一門課可同時計入多個模組／學程的進度。</p></div></div>';
 const notice=catalogNotice();
 const api=window.NchuCatalog;
 if(!api||typeof api.computeProgress!=="function"||!(catalog.courses||[]).length)return head+notice;
 let result;try{result=api.computeProgress(selectedIds(),catalog)}catch(e){return head+'<p class="audit-footnote">候選進度計算失敗，上方畢業條件與手動配置不受影響。</p>'}
 if(!result)return head+notice;
 const groups=(Array.isArray(result.groups)?result.groups:[]).filter(g=>g&&(num(g.earnedCourseCount)>0||num(g.earnedCredits)>0)).sort((a,b)=>(num(b.percent)||0)-(num(a.percent)||0)||(num(b.earnedCredits)||0)-(num(a.earnedCredits)||0));
 const groupIds=new Set((Array.isArray(result.groups)?result.groups:[]).map(g=>g&&g.id));
 const categories=(Array.isArray(result.categories)?result.categories:[]).filter(c=>c&&!groupIds.has(c.id)&&(num(c.earnedCourseCount)>0||num(c.earnedCredits)>0));
 const summary='<div class="audit-meter"><b>已勾詳細目錄課程（去重）：'+fmt(result.totalCourseCount)+' 門 · '+fmt(result.totalCredits)+' 學分</b><span>未認列／待確認'+(num(result.unknownCreditCount)>0?' · 另有 '+fmt(result.unknownCreditCount)+' 門學分待確認，未估算':'')+'</span></div>';
 const categoryHtml=categories.length?'<div class="audit-grid">'+categories.map(c=>'<article class="audit-card"><div class="audit-card-head"><div><h3>'+esc(c.name||c.id||"候選類別")+'</h3><small>候選類別小計（未認列）</small></div></div><div class="audit-meter"><b>已勾 '+fmt(c.earnedCredits)+' 學分 · '+fmt(c.earnedCourseCount)+' 門</b><span>待確認</span></div></article>').join("")+'</div>':"";
 const groupHtml=groups.length?'<div class="audit-grid" style="margin-top:10px">'+groups.map(g=>{
  const pct=num(g.percent),bar=pct===null?0:Math.max(0,Math.min(100,pct));
  const required=num(g.requiredCredits)===null?"門檻待確認":"要求：至少"+fmt(g.requiredCredits)+"學分"+(num(g.requiredCourseCount)?" · "+fmt(g.requiredCourseCount)+"門":"");
  const remaining=num(g.remainingCredits)===null?"還差：待確認":(num(g.remainingCredits)>0?"還差 "+fmt(g.remainingCredits)+" 學分"+(num(g.remainingCourseCount)>0?" · "+fmt(g.remainingCourseCount)+" 門":""):"已達門檻學分（未認列）");
  const source=typeof g.sourceUrl==="string"&&/^https:\/\//.test(g.sourceUrl)?' · <a href="'+esc(g.sourceUrl)+'" target="_blank" rel="noopener">官方來源 ↗</a>':"";
  return '<article class="audit-card"><div class="audit-card-head"><div><h3>'+esc(g.name||g.id||"未命名")+'</h3><small>'+esc(kindLabels[g.kind]||g.kind||"模組／學程")+' · 未認列／待確認'+(g.status==="complete"?' · 已達門檻（未認列）':g.status==="pending"?' · 逐門課程待轉錄':"")+source+'</small></div></div><div class="audit-meter"><b>'+required+'</b><span>'+(pct===null?"完成比例待確認":"完成 "+fmt(pct)+"%")+'</span></div><div class="audit-progress"><i style="width:'+bar+'%"></i></div><small class="audit-empty">已勾 '+fmt(g.earnedCredits)+' 學分 · '+fmt(g.earnedCourseCount)+' 門；'+remaining+'</small></article>';
 }).join("")+'</div>':'<p class="audit-footnote">尚未勾選詳細目錄課程，或已勾課程不屬於任何已收錄模組／學程。從下方課程清單搜尋並勾選 115-1 開課、領域模組、跨域專長或學分學程課程後，這裡會自動顯示進度。</p>';
 return head+notice+summary+categoryHtml+groupHtml;
}
function render(){
 const host=$("graduationAudit");if(!host||!baseSettled)return;
 const list=allCourses(),items=[{id:"total",name:"畢業總學分",target:128,scope:"total",note:"至少128學分，不含體育；已明列的系必修55、系選修27、通識28合計110，另有18學分分類待系辦確認。"},{id:"ge-total",name:"通識總額",target:28,scope:"total",note:"通識至少28學分；由下方通識分類配置加總，不重複配置。"},...criteria];
 const eligible=items.filter(c=>!["total","ge-total","ge-exempt"].includes(c.id));
 const satisfied=eligible.filter(c=>progress(c).done).length,pct=Math.round(satisfied/eligible.length*100);
 host.innerHTML='<div class="audit-top"><div><span class="eyebrow">GRADUATION REQUIREMENT CHECK</span><h2>畢業條件總覽</h2><p>全部條件同時展開。綠燈＝目前符合；紅燈＝尚未符合；黃燈＝已安排未來課程，可與紅燈並存。未來安排不會增加符合率。</p></div><div class="audit-percent"><strong>'+pct+'%</strong><span>條件符合率</span><div class="audit-progress"><i style="width:'+pct+'%"></i></div><small>'+satisfied+' / '+eligible.length+' 項條件符合</small></div></div><div class="audit-legend"><span><i class="lamp green"></i>已符合</span><span><i class="lamp red"></i>尚未符合</span><span><i class="lamp gray"></i>不適用／不列入</span><span><i class="lamp yellow"></i>未來安排</span></div>'+(baseLoadFailed?'<p class="audit-footnote">畢業條件資料載入失敗，請重新整理；已載入的詳細課程目錄仍可勾選與查看候選進度。</p>':"")+'<div class="audit-grid">'+items.map(c=>{
 const p=progress(c),st=state(c,p),future=hasFuture(c),lights=st==="both"?'<i class="lamp red"></i><i class="lamp yellow"></i>':st==="green"?'<i class="lamp green"></i>':st==="gray"?'<i class="lamp gray"></i>':'<i class="lamp red"></i>';
 const shown=st==="gray"?"免修":(c.unit==="course"?"要求：至少1門":"要求：至少"+p.target+"學分");
 const rows=(allocations[c.id]||[]).map(a=>{let x=list.find(y=>y.id===a.courseId);return x?'<div class="audit-assigned"><span>'+esc(x.name)+'<small>'+(x.credits??"?")+'學分 · '+(a.state==="done"?"已修畢":"未來安排")+'</small></span><button type="button" data-remove="'+c.id+'" data-id="'+esc(a.courseId)+'">移除</button></div>':""}).join("");
 const opts=list.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' · '+(x.credits??"?")+'學分 · '+esc(x.dept||x.offeringUnit||x.group||"")+'</option>').join("");
 const aggregate=c.scope==="total"||c.id==="ge-total"||c.id==="ge-domain-total"||c.scope==="exempt";
 return '<article class="audit-card '+(p.done?"is-done":"")+'"><div class="audit-card-head"><div><h3>'+esc(c.name)+'</h3><small>'+esc(c.note)+'</small></div><div class="audit-lights">'+lights+'</div></div><div class="audit-meter"><b>'+shown+'</b><span>'+(st==="gray"?"免修／不採計":p.done?"已符合":future?"尚未符合 · 已安排":"尚未符合")+'</span></div><div class="audit-assigned-list">'+(rows||'<small class="audit-empty">'+(aggregate?"由下方分類自動彙總":"尚未配置課程")+'</small>')+'</div>'+(aggregate?'':'<div class="audit-add-row"><select data-choice="'+c.id+'"><option value="">從「我的修課」選擇課程</option>'+opts+'</select><button type="button" data-add-done="'+c.id+'">加入已修</button><button type="button" data-add-plan="'+c.id+'">安排未來</button></div>')+'</article>';
 }).join("")+'</div>'+catalogProgressHtml()+'<p class="audit-footnote">從「我的修課」清單配置課程，並手動標記已修或未來安排。每門課只可配置一次，避免重複計算；通識總額與畢業總學分自動彙總。未知學分不估算。這是個人規劃工具，正式採計仍以學校及系所認定為準。</p>';
 host.querySelectorAll("[data-add-done],[data-add-plan]").forEach(b=>b.addEventListener("click",()=>{let id=b.dataset.addDone||b.dataset.addPlan,sel=host.querySelector('[data-choice="'+id+'"]'),courseId=sel?.value;if(!courseId)return;if(assigned().includes(courseId)){alert("這門課已配置到其他條件，避免重複採計。");return}allocations[id]=allocations[id]||[];allocations[id].push({courseId,state:b.dataset.addDone?"done":"planned"});save()}));
 host.querySelectorAll("[data-remove]").forEach(b=>b.addEventListener("click",()=>{allocations[b.dataset.remove]=(allocations[b.dataset.remove]||[]).filter(a=>a.courseId!==b.dataset.id);save()}));
}
function save(){localStorage.setItem(KEY,JSON.stringify(allocations));render()}
function loadCatalogData(){
 const api=window.NchuCatalog;
 if(!api||typeof api.loadCatalog!=="function"){catalogState="unavailable";return}
 if(catalogLoadTried)return;catalogLoadTried=true;catalogState="loading";
 try{
  Promise.resolve(api.loadCatalog()).then(result=>{
   catalog={courses:Array.isArray(result?.courses)?result.courses:[],groups:Array.isArray(result?.groups)?result.groups:[]};
   catalogFailures=Array.isArray(result?.failures)?result.failures:[];
   catalogState=catalogFailures.length?(catalog.courses.length?"partial":"failed"):"ready";
   render();
  }).catch(()=>{catalogState="failed";render()});
 }catch(e){catalogState="failed"}
}
window.addEventListener("nchu-import-courses",render);
window.addEventListener("nchu-my-courses-changed",()=>setTimeout(render,0));
window.addEventListener("nchu-catalog-loaded",()=>{loadCatalogData();setTimeout(render,0)});
window.addEventListener("load",()=>{if(catalogState==="unavailable"){loadCatalogData();render()}});
window.addEventListener("storage",e=>{if(!e||e.key==="nchu-my-courses-v1"||e.key===KEY){try{allocations=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(err){}render()}});
const toggleSelector="#showMyCourses,#clearMyCourses,[data-toggle-course],[data-ge-toggle-course],[data-catalog-toggle-course],[data-toggle-catalog-course],[data-my-course-toggle]";
document.addEventListener("click",e=>{const t=e.target?.closest?e.target.closest(toggleSelector):e.target;if(t&&(t.id==="showMyCourses"||t.id==="clearMyCourses"||t.hasAttribute?.("data-toggle-course")||t.hasAttribute?.("data-ge-toggle-course")||t.hasAttribute?.("data-catalog-toggle-course")||t.hasAttribute?.("data-toggle-catalog-course")||t.hasAttribute?.("data-my-course-toggle")))setTimeout(render,0)});
document.addEventListener("change",e=>{const t=e.target;if(t?.hasAttribute&&(t.hasAttribute("data-toggle-course")||t.hasAttribute("data-ge-toggle-course")||t.hasAttribute("data-catalog-toggle-course")||t.hasAttribute("data-toggle-catalog-course")||t.hasAttribute("data-my-course-toggle")))setTimeout(render,0)});
loadCatalogData();
fetch("data/course-map/ee-undergraduate-114.json").then(r=>r.json()).then(d=>{window.nchuCourseMapData=d;baseSettled=true;render()}).catch(()=>{baseLoadFailed=true;baseSettled=true;render()});
})();
