(function(){
"use strict";
const KEY="nchu-ge-self-learning-v1";
const SELF_LEARNING_SOURCE_URL="https://oaa.nchu.edu.tw/_run.php?file=acb7e83a6a0cd381b9ede1c597b45665e7429e6b.pdf&name=L6-02%E5%9C%8B%E7%AB%8B%E4%B8%AD%E8%88%88%E5%A4%A7%E5%AD%B8%E9%80%9A%E8%AD%98%E6%95%99%E8%82%B2%E8%87%AA%E4%B8%BB%E5%AD%B8%E7%BF%92%E5%AD%B8%E5%88%86%E5%AF%A6%E6%96%BD%E8%A6%81%E9%BB%9E%EF%BC%881150331%EF%BC%89.pdf&work=down";
const SELF_LEARNING_OVERVIEW_URL="https://oaa.nchu.edu.tw/zh-tw/unit-page-p.299/page-detail.1481";
const MICRO_SOURCE_URL="https://oaa.nchu.edu.tw/upfile/file/c9c2d0722771698fbd6938c60769ddaecf81b6b0.pdf";
const methods=[
 {id:"micro",title:"通識微型課程",tag:"18小時1學分・上限3",cap:3,sourceUrl:MICRO_SOURCE_URL,sourceLabel:"微型課程實施要點（115.06.09）",desc:"分為一般通識微型課程及募課通識微型課程。每門課程以6小時為原則，累計每滿18小時得認列1學分，最多3學分。",how:"每學期最多選修3門；同一門課無論通過與否都不得重複選修。須全程參與、完成作業或作品、通過考評及按時完成問卷。募課須有本校專任或兼任教師指導、至少15人連署，並經通識中心課程委員會審查。"},
 {id:"practice",title:"實作專題",tag:"事前申請・成果報告・上限2",cap:2,sourceUrl:SELF_LEARNING_SOURCE_URL,sourceLabel:"自主學習學分實施要點（115.03.31）",desc:"以具通識精神的專題製作為主，原則個人申請；確有合作必要時才以小組申請。每案經通識中心審查通過得認列1學分，最多2學分。",how:"須事前申請並記錄執行過程，完成後1個月內繳交成果報告。第12週前完成學習計畫及成果報告，通過者可登錄當學期；超過第12週原則上次學期登錄。成果可採3至5分鐘影片，或書面報告；個人書面至少3,000字、心得至少1,000字並附至少10張照片，小組報告依人數提高字數並附至少15張照片。"},
 {id:"online",title:"興通識 online",tag:"50分鐘1點・18點1學分・上限4",cap:4,sourceUrl:SELF_LEARNING_SOURCE_URL,sourceLabel:"自主學習學分實施要點（115.03.31）",desc:"僅限通識中心認可的線上通識課程。依實際學習時數計點，每50分鐘得核予1點；各課程可核點數另行公告。累計18點得認列1學分，最多4學分。",how:"先確認課程列於通識中心認可範圍，並依課程公告記錄可核點數。自115年1月31日起，興通識online點數不得再與自主學習系統點數合併申請，須分開追蹤；最終點數由通識中心學期末審查核發。"},
 {id:"cross",title:"跨域自主學習",tag:"18點1學分・每學分含1場惠蓀講座・上限2",cap:2,sourceUrl:SELF_LEARNING_SOURCE_URL,sourceLabel:"自主學習學分實施要點（115.03.31）",desc:"透過自主學習系統報名參與合格跨域活動。累計18點得認列1學分，最多2學分；每一學分至少須包含一場惠蓀講座的自主學習點數。",how:"惠蓀講座須於演講日起兩週內提交500至1,000字心得，審查通過基本核予2點，並可能依評分加點。其他活動須電子簽到及全程參與；遲到超過活動三分之一時間不予計點，點數由通識中心依活動核定。"},
 {id:"life",title:"生活實踐",tag:"18點1學分・分項採點・上限2",cap:2,sourceUrl:SELF_LEARNING_SOURCE_URL,sourceLabel:"自主學習學分實施要點（115.03.31）",desc:"生活實踐點數來自要點列明的工作學習、兵役訓練、競賽、職業證照、遊歷學習及志工服務；累計18點得認列1學分，最多2學分。",how:"工作學習限在學期間校外全職工讀：滿1個月4點、逾15日未滿1個月2點，本類最多12點；兵役滿2個月1點。競賽須獲獎並依附錄標準計點；職業證照依類別核予4、8或12點。遊歷學習每次最高6點，須附出入境證明及至少1,000字心得。志工須先完成校內單位培訓（4點），之後每服務2小時1點、每學期最多10點。各項均有資格、證明及不得重複採計限制，仍須通識中心審查。"}
];
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let state={};
try{state=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){state={}}
const defaults={
 micro:{courseType:"一般通識微型課程",semesterCourses:0,hours:0,approved:0,note:""},
 practice:{application:"未申請",mode:"個人",report:false,approved:0,note:""},
 online:{recognized:false,points:0,approved:0,courses:""},
 cross:{points:0,huisunSessions:0,approved:0,note:""},
 life:{points:0,review:"未送審",evidence:false,approved:0,note:""}
};
function n(v,max){return Math.max(0,Math.min(max,Number(v)||0))}
function get(id){
 const saved=state[id]||{},merged={...defaults[id],...saved};
 if(id==="cross"&&saved.huisunSessions===undefined&&saved.huisun!==undefined&&!saved.legacyHuisunReview){
  merged.legacyHuisunReview=true;
  const warning="舊版惠蓀欄位原值 "+saved.huisun+"；舊欄未區分點數與場次，請重新核對後填入新欄位。";
  merged.note=[merged.note,warning].filter(Boolean).join("\n");
  state[id]=merged;
 }
 return merged;
}
function save(id,patch){state[id]={...get(id),...patch};localStorage.setItem(KEY,JSON.stringify(state));renderSummary();renderCardStatus(id)}
function estimateHours(hours){return Math.min(3,Math.floor(n(hours,100000)/18))}
function estimatePoints(points,cap){return Math.min(cap,Math.floor(n(points,100000)/18))}
function estimateCrossCredits(points,huisunSessions){return Math.min(2,estimatePoints(points,2),n(huisunSessions,100000))}
function estimateCredits(id,s){
 if(id==="micro")return estimateHours(s.hours);
 if(id==="online")return s.recognized?estimatePoints(s.points,4):null;
 if(id==="cross")return estimateCrossCredits(s.points,s.huisunSessions);
 if(id==="life")return estimatePoints(s.points,2);
 return null;
}
function estimateDisplay(id,s){
 if(id==="micro")return {value:estimateHours(s.hours)+" 學分",detail:"依18小時換算的個人估算，上限3；正式學分由通識中心核發。"};
 if(id==="practice")return {value:"依審查核定",detail:"沒有固定點數換算；事前申請、成果報告及通識中心審查是必要條件。"};
 if(id==="online"){
  if(!s.recognized)return {value:"先確認認可資格",detail:"未確認為通識中心認可課程前，不估算可換學分。"};
  return {value:estimatePoints(s.points,4)+" 學分",detail:"依已記錄點數每18點估算1學分，上限4；點數仍以中心核發為準。"};
 }
 if(id==="cross")return {value:estimateCrossCredits(s.points,s.huisunSessions)+" 學分",detail:"取18點門檻與惠蓀講座場次可支持的較低值；每學分仍須實際包含一場合格講座點數。"};
 if(id==="life")return {value:estimatePoints(s.points,2)+" 學分",detail:"依已記錄點數每18點估算1學分，上限2；各活動資格與分項上限另行審查。"};
 return {value:"待確認",detail:"請依通識中心規定確認。"};
}
if(typeof window!=="undefined")window.nchuGeSelfLearningRules=Object.freeze({estimateHours,estimatePoints,estimateCrossCredits,estimateCredits});
function totalApproved(){return methods.reduce((sum,m)=>sum+n(get(m.id).approved,m.cap),0)}
function totalEstimated(){return methods.reduce((sum,m)=>{const value=estimateCredits(m.id,get(m.id));return sum+(value===null?0:value)},0)}
function renderSummary(){
 const host=$("geSelfLearningSummary");if(!host)return;
 host.innerHTML='<div class="ge-self-stat"><b>'+totalApproved()+'</b><span>自行登錄的通識中心核定學分</span></div><div class="ge-self-stat"><b>'+totalEstimated()+'</b><span>依目前時數／點數估算的學分上限</span></div><p>兩個數字都只是個人紀錄：估算值不是核定結果，登錄值也須以通識中心正式核發及成績登錄為準。</p>';
}
function renderCardStatus(id){
 const el=document.querySelector('[data-ge-method="'+id+'"]');if(!el)return;
 const m=methods.find(x=>x.id===id),s=get(id);
 const badge=el.querySelector(".ge-self-approved");if(badge)badge.textContent="自行登錄核定 "+n(s.approved,m.cap)+" / "+m.cap+" 學分";
}
function renderEstimate(card,id){
 const target=card.querySelector("[data-ge-estimate]");if(!target)return;
 const result=estimateDisplay(id,get(id));
 const title=target.querySelector("b"),detail=target.querySelector("span");
 if(title)title.textContent=result.value;
 if(detail)detail.textContent=result.detail;
}
function render(){
 const host=$("geSelfLearningCards");if(!host)return;
 host.innerHTML=methods.map(m=>{
  const s=get(m.id);
  let controls="";
  if(m.id==="micro")controls='<div class="ge-self-fields"><label>課程類型<select data-ge-field="courseType"><option value="一般通識微型課程" '+(s.courseType==="一般通識微型課程"?"selected":"")+' >一般通識微型課程</option><option value="募課通識微型課程" '+(s.courseType==="募課通識微型課程"?"selected":"")+' >募課通識微型課程</option></select></label><label>本學期選修門數（最多3門）<input type="number" min="0" max="3" step="1" data-ge-field="semesterCourses" value="'+n(s.semesterCourses,3)+'"></label><div class="ge-self-calc wide" data-ge-estimate><b>'+estimateDisplay("micro",s).value+'</b><span>'+estimateDisplay("micro",s).detail+'</span></div><label>已累積學習時數（小時）<input type="number" min="0" step="1" data-ge-field="hours" value="'+n(s.hours,100000)+'"></label><label>通識中心核定學分<input type="number" min="0" max="3" step="1" data-ge-field="approved" value="'+n(s.approved,3)+'"></label><label class="wide">課程／參與紀錄<textarea data-ge-field="note" rows="2" placeholder="記錄課程名稱、學期、出席、作業／作品、考評及問卷完成情形">'+esc(s.note)+'</textarea></label></div>';
  if(m.id==="practice")controls='<div class="ge-self-fields"><label>申請方式<select data-ge-field="mode"><option '+(s.mode==="個人"?"selected":"")+' value="個人">個人</option><option '+(s.mode==="小組"?"selected":"")+' value="小組">小組（內容確實需要合作時）</option></select></label><label>申請進度<select data-ge-field="application">'+["未申請","已事前申請","審查通過","未通過"].map(x=>'<option '+(s.application===x?"selected":"")+'>'+x+'</option>').join("")+'</select></label><label class="ge-self-check"><input type="checkbox" data-ge-field="report" '+(s.report?"checked":"")+'> 已完成並繳交成果報告</label><label>通識中心核定學分<input type="number" min="0" max="2" step="1" data-ge-field="approved" value="'+n(s.approved,2)+'"></label><div class="ge-self-calc wide" data-ge-estimate><b>依審查核定</b><span>沒有固定點數換算；事前申請、成果報告及通識中心審查是必要條件。</span></div><label class="wide">專題名稱／申請紀錄<textarea data-ge-field="note" rows="2" placeholder="記錄申請內容、核准日期或成果">'+esc(s.note)+'</textarea></label></div>';
  if(m.id==="online")controls='<div class="ge-self-fields"><label class="ge-self-check"><input type="checkbox" data-ge-field="recognized" '+(s.recognized?"checked":"")+'> 已確認為通識中心認可課程</label><label>通識中心核定學分<input type="number" min="0" max="4" step="1" data-ge-field="approved" value="'+n(s.approved,4)+'"></label><label>已記錄自主學習點數<input type="number" min="0" step="1" data-ge-field="points" value="'+n(s.points,100000)+'"></label><div class="ge-self-calc" data-ge-estimate><b>'+estimateDisplay("online",s).value+'</b><span>'+estimateDisplay("online",s).detail+'</span></div><label class="wide">認可線上課程名稱／修課紀錄<textarea data-ge-field="courses" rows="3" placeholder="逐項記錄課程名稱、課程公告點數與學期">'+esc(s.courses)+'</textarea></label></div>';
  if(m.id==="cross")controls='<div class="ge-self-fields"><label>已記錄跨域自主學習點數<input type="number" min="0" step="1" data-ge-field="points" value="'+n(s.points,100000)+'"></label><label>已提交心得的惠蓀講座場次<input type="number" min="0" step="1" data-ge-field="huisunSessions" value="'+n(s.huisunSessions,100000)+'"></label><div class="ge-self-calc wide" data-ge-estimate><b>'+estimateDisplay("cross",s).value+'</b><span>'+estimateDisplay("cross",s).detail+'</span></div><label>通識中心核定學分<input type="number" min="0" max="2" step="1" data-ge-field="approved" value="'+n(s.approved,2)+'"></label><label class="wide">活動／點數紀錄<textarea data-ge-field="note" rows="2" placeholder="記錄活動名稱、日期、惠蓀講座心得提交日期及核定點數">'+esc(s.note)+'</textarea></label></div>';
  if(m.id==="life")controls='<div class="ge-self-fields"><label>已記錄生活實踐點數<input type="number" min="0" step="1" data-ge-field="points" value="'+n(s.points,100000)+'"></label><label>通識中心核定學分<input type="number" min="0" max="2" step="1" data-ge-field="approved" value="'+n(s.approved,2)+'"></label><div class="ge-self-calc wide" data-ge-estimate><b>'+estimateDisplay("life",s).value+'</b><span>'+estimateDisplay("life",s).detail+'</span></div><label>審查進度<select data-ge-field="review">'+["未送審","審查中","通過","未通過"].map(x=>'<option '+(s.review===x?"selected":"")+'>'+x+'</option>').join("")+'</select></label><label class="ge-self-check"><input type="checkbox" data-ge-field="evidence" '+(s.evidence?"checked":"")+'> 已整理並提交相關證明</label><label class="wide">生活實踐內容／證明紀錄<textarea data-ge-field="note" rows="2" placeholder="記錄實踐類型、期間、點數計算與證明">'+esc(s.note)+'</textarea></label></div>';
  return '<details class="ge-self-card" data-ge-method="'+m.id+'"><summary><span class="ge-self-title"><b>'+m.title+'</b><small>'+m.tag+'</small></span><span class="ge-self-approved">自行登錄核定 '+n(s.approved,m.cap)+' / '+m.cap+' 學分</span></summary><div class="ge-self-content"><p>'+m.desc+'</p><div class="ge-self-how"><b>取得方式與限制</b>'+m.how+'</div>'+controls+'<div class="detail-links"><a href="'+esc(m.sourceUrl)+'" target="_blank" rel="noopener">'+esc(m.sourceLabel)+' ↗</a><a href="'+SELF_LEARNING_OVERVIEW_URL+'" target="_blank" rel="noopener">通識中心成效評量與學分轉換說明 ↗</a></div></div></details>';
 }).join("");
 host.querySelectorAll("[data-ge-field]").forEach(input=>{
  const handler=()=>{
   const card=input.closest("[data-ge-method]"),id=card.dataset.geMethod,field=input.dataset.geField;
   const value=input.type==="checkbox"?input.checked:input.type==="number"?n(input.value,field==="approved"?methods.find(m=>m.id===id).cap:field==="semesterCourses"?3:100000):input.value;
   save(id,{[field]:value});
   renderEstimate(card,id);
  };
  input.addEventListener("change",handler);
 });
 renderSummary();
}
function reset(){if(!confirm("確定清除此裝置上的五種通識自主學習紀錄？"))return;state={};localStorage.removeItem(KEY);render()}
document.addEventListener("DOMContentLoaded",()=>{
 if(!$("geSelfLearningCards"))return;
 render();
 const resetButton=$("geSelfLearningReset");if(resetButton)resetButton.addEventListener("click",reset);
});
})();