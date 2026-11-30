const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const source = fs.readFileSync("src/ge-self-learning.js", "utf8");
const rules = fs.readFileSync("data/school-wide-rules.md", "utf8");

function boot(savedState = "{}") {
  const hosts = {
    geSelfLearningSummary: { innerHTML: "" },
    geSelfLearningCards: { innerHTML: "", querySelectorAll: () => [] }
  };
  const listeners = {};
  const window = {};
  const context = {
    window,
    document: {
      getElementById: id => hosts[id] || null,
      addEventListener: (type, callback) => { listeners[type] = callback; }
    },
    localStorage: {
      getItem: () => savedState,
      setItem: () => {},
      removeItem: () => {}
    },
    confirm: () => true
  };
  vm.runInNewContext(source, context);
  assert.strictEqual(typeof listeners.DOMContentLoaded, "function", "self-learning UI should register DOMContentLoaded");
  listeners.DOMContentLoaded();
  return { hosts, window };
}

const { hosts, window } = boot();
const html = hosts.geSelfLearningCards.innerHTML;
assert(html.includes("一般通識微型課程") && html.includes("募課通識微型課程"), "both official micro-course types should be shown");
assert(html.includes("每學期最多選修3門") && html.includes("不得重複選修"), "micro-course semester cap and no-repeat rule should be shown");
assert(html.includes("每門課程以6小時為原則") && html.includes("18小時") && html.includes("最多3學分"), "current micro-course conversion should be shown");
assert(html.includes("至少15人連署") && html.includes("通識中心課程委員會審查"), "student-proposed micro-course approval conditions should be shown");
assert(html.includes("50分鐘1點") && html.includes("已記錄自主學習點數"), "online course point conversion should be trackable");
assert(html.includes("不得再與自主學習系統點數合併申請"), "online points must be kept separate from self-study-system points");
assert(html.includes("已記錄跨域自主學習點數") && html.includes("已提交心得的惠蓀講座場次"), "cross-domain points and Hui-sun sessions should be tracked separately");
assert(html.includes("每一學分至少須包含一場惠蓀講座"), "each cross-domain credit must include a Hui-sun lecture");
assert(html.includes("已記錄生活實踐點數") && html.includes("職業證照"), "life-practice point tracking and categories should be shown");
assert(html.includes("第12週") && html.includes("成果報告") && html.includes("3至5分鐘影片"), "practical project timing and report formats should be shown");
assert(html.includes("115.03.31") && html.includes("通識中心成效評量與學分轉換說明"), "current official sources should be linked from the cards");
assert(hosts.geSelfLearningSummary.innerHTML.includes("估算的學分上限"), "summary should separate estimates from center-approved credits");

const api = window.nchuGeSelfLearningRules;
assert(api, "pure self-learning estimate helpers should be exposed for regression testing");
assert.strictEqual(api.estimateHours(54), 3, "micro-course hours should cap at three credits");
assert.strictEqual(api.estimatePoints(17, 4), 0, "17 points should not reach one credit");
assert.strictEqual(api.estimatePoints(18, 4), 1, "18 points should reach one credit");
assert.strictEqual(api.estimatePoints(72, 4), 4, "online points should cap at four credits");
assert.strictEqual(api.estimateCrossCredits(36, 1), 1, "cross-domain estimate should be limited by Hui-sun sessions");
assert.strictEqual(api.estimateCrossCredits(36, 2), 2, "two credits require at least two Hui-sun sessions");
assert.strictEqual(api.estimateCrossCredits(36, 0), 0, "cross-domain points without Hui-sun sessions should not estimate a credit");
assert.strictEqual(api.estimateCredits("online", { recognized: false, points: 36 }), null, "unverified online courses should not receive a credit estimate");
assert.strictEqual(api.estimateCredits("online", { recognized: true, points: 36 }), 2, "recognized online course points should convert at 18 points per credit");
assert.strictEqual(api.estimateCredits("life", { points: 54 }), 2, "life-practice estimate should cap at two credits");
assert.strictEqual(api.estimateCredits("practice", { approved: 2 }), null, "practical projects must remain review-based, not point-estimated");

const legacy = boot(JSON.stringify({ cross: { huisun: 2, approved: 0, note: "既有紀錄" } }));
assert(legacy.hosts.geSelfLearningCards.innerHTML.includes("舊版惠蓀欄位原值 2"), "ambiguous legacy Hui-sun values should be preserved as a review note");
assert(legacy.hosts.geSelfLearningCards.innerHTML.includes('data-ge-field="huisunSessions" value="0"'), "ambiguous legacy values must not be silently treated as sessions or points");

assert(rules.includes("115.03.31修訂版") && rules.includes("每50分鐘") && rules.includes("至少須包含一場惠蓀講座"), "school-wide rules should document the current official self-learning policy");
assert(rules.includes("115年1月31日") && rules.includes("取消興通識online合併自主學習系統點數的申請"), "school-wide rules should document the separate online point pool");
console.log("General-education self-learning test passed: official point rules, safe estimates, migration warning, and source links.");
