const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const data = JSON.parse(fs.readFileSync("data/course-map/ee-undergraduate-114.json", "utf8"));

class MockElement {
  constructor(id = "") {
    this.id = id;
    this._innerHTML = "";
    Object.defineProperty(this, "innerHTML", {
      get() { return this._innerHTML; },
      set(value) { this._innerHTML = value; this._cacheHTML = null; this._cache = {}; }
    });
    this.textContent = "";
    this.value = "";
    this.dataset = {};
    this.listeners = {};
    this.className = "";
    this.classes = new Set();
    this.classList = {
      add: name => this.classes.add(name),
      remove: name => this.classes.delete(name),
      contains: name => this.classes.has(name),
      toggle: (name, force) => {
        const on = force === undefined ? !this.classes.has(name) : !!force;
        if (on) this.classes.add(name); else this.classes.delete(name);
        return on;
      }
    };
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  dispatch(type, event = {}) {
    for (const fn of this.listeners[type] || []) fn({ target: this, stopPropagation: () => {}, ...event });
  }
  click() { this.dispatch("click"); }
  insertAdjacentHTML(position, html) { this.innerHTML += html; }
  querySelector() { return null; }
  querySelectorAll(selector) {
    const attr = selector === "[data-plan]" ? "plan" : selector === "[data-course]" ? "course" : selector === "[data-toggle-course]" ? "toggleCourse" : null;
    if (!attr) return [];
    if (this._cacheHTML !== this.innerHTML) {
      this._cacheHTML = this.innerHTML;
      this._cache = {};
    }
    if (!this._cache[selector]) {
      const re = new RegExp('data-' + (attr === 'toggleCourse' ? 'toggle-course' : attr) + '="([^"]+)"', "g");
      this._cache[selector] = [...this.innerHTML.matchAll(re)].map(match => {
        const el = new MockElement();
        el.dataset[attr] = match[1];
        return el;
      });
    }
    return this._cache[selector];
  }
}
const ids = ["searchCourse","planTiles","courseGroups","courseCount","detailBody","yearNotice","dataLoadStatus","admissionYear","importStatus","myCourseCount","myCourseCredits","showMyCourses","clearMyCourses","catalogProgress","departmentFilter","geCategoryFilter","geCourseGroups","geCourseCount","pathwayGroups"];
const elements = Object.fromEntries(ids.map(id => [id, new MockElement(id)]));
elements.admissionYear.value = "114";
const filters = ["all","required","program","lab","project","external","catalog-ee1151","catalog-domain","catalog-cross","catalog-credit"].map(value => {
  const el = new MockElement();
  el.dataset.filter = value;
  return el;
});
const document = {
  getElementById: id => elements[id] || null,
  querySelectorAll: selector => selector === "[data-filter]" ? filters : []
};
const windowListeners = {};
const window = {
  addEventListener: (type, fn) => (windowListeners[type] ||= []).push(fn),
  dispatchEvent: event => (windowListeners[event.type] || []).forEach(fn => fn(event))
};
const context = {
  document, window, localStorageData: {}, localStorage: { getItem: key => context.localStorageData[key] || "[]", setItem: (key,value) => { context.localStorageData[key] = value; } },
  CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
  fetch: async url => {
    const path = String(url).split("?")[0];
    try {
      const json = JSON.parse(fs.readFileSync(path, "utf8"));
      return { ok: true, status: 200, json: async () => json };
    } catch (e) {
      return { ok: false, status: 404, json: async () => ({}) };
    }
  },
  console, Set, Map, Promise
};
vm.runInNewContext(fs.readFileSync("src/catalog-data.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("src/course-map.js", "utf8"), context);
const tick = () => new Promise(resolve => setImmediate(resolve));

(async () => {
  for (let i = 0; i < 20; i++) await tick();
  assert(elements.dataLoadStatus.textContent.includes("資料載入成功"), "data should load");
  assert(elements.planTiles.querySelectorAll("[data-plan]").length === data.requirements.length, "all plan tiles should render");
  assert(elements.courseGroups.innerHTML.includes("本系電機學士班必修"), "course eligibility label should render");
  assert(elements.courseGroups.querySelectorAll("[data-course]").length === 240, "initial render should be capped at 240 cards for mobile performance");
  assert(elements.courseGroups.innerHTML.includes("本系電機學士班必修"), "course eligibility label should render");
  assert(elements.courseCount.textContent === "1113 / 1113 項", "initial course count should include catalog courses");
  assert(elements.catalogProgress.innerHTML.includes("候選"), "catalog progress should render as unrecognized candidates");
  assert(elements.courseGroups.innerHTML.includes("本系電機學士班必修"), "course eligibility should be visible");

  const requiredPlan = elements.planTiles.querySelectorAll("[data-plan]").find(x => x.dataset.plan === "ee-required");
  requiredPlan.click();
  assert(elements.detailBody.innerHTML.includes("電機系專業必修"), "plan detail should render");
  const generalPlan=elements.planTiles.querySelectorAll("[data-plan]").find(x=>x.dataset.plan==="general");
  generalPlan.click();
  assert(elements.detailBody.innerHTML.includes("人文領域") && elements.detailBody.innerHTML.includes("統合領域至少4學分"), "detailed general education categories should render");
  assert(elements.detailBody.innerHTML.includes("工程科技") && elements.detailBody.innerHTML.includes("至多採計 1 門"), "EE affiliated GE group and one-course cap should render");
  assert(elements.detailBody.innerHTML.includes("不是完全禁止修習"), "affiliated-group cap must not be misrepresented as a ban");
  assert(elements.detailBody.innerHTML.includes("外校通識抵免流程（115-1公告）") && elements.detailBody.innerHTML.includes("申請期限已過"), "expired 115-1 GE transfer process should be visible as historical guidance");
  assert(elements.detailBody.innerHTML.includes("2026-09-04"), "GE transfer announcement date should render");
  requiredPlan.click();
  assert(elements.courseGroups.innerHTML.includes('class="course-tile lit'), "selecting a plan should highlight related courses");
  assert(elements.courseGroups.innerHTML.includes('class="course-tile dim'), "unrelated courses should be dimmed");

  const calculus = elements.courseGroups.querySelectorAll("[data-course]").find(x => x.dataset.course === "req-0");
  calculus.click();
  assert(elements.detailBody.innerHTML.includes("微積分(一)"), "course detail should render");
  assert(elements.planTiles.innerHTML.includes('class="plan-tile related"'), "selecting a course should highlight related plans");

  elements.searchCourse.value = "微積分(一)";
  elements.searchCourse.dispatch("input");
  assert(/^\d+ \/ 1113/.test(elements.courseCount.textContent) && !elements.courseCount.textContent.startsWith("1113"), "course search should filter the tile list");

  filters.find(x => x.dataset.filter === "required").click();
  assert(elements.courseCount.textContent.startsWith("1 / 1113"), "category filter should combine with search to the required calculus course");
  elements.searchCourse.value = "";
  elements.searchCourse.dispatch("input");
  assert(elements.courseCount.textContent.startsWith("20 / 1113"), "required filter should show 20 courses");

  elements.searchCourse.value = "";
  elements.searchCourse.dispatch("input");
  filters.find(x => x.dataset.filter === "all").click();
  const addButtons = elements.courseGroups.querySelectorAll("[data-toggle-course]");
  addButtons.find(x => x.dataset.toggleCourse === "req-0").dispatch("change");
  elements.courseGroups.querySelectorAll("[data-toggle-course]").find(x => x.dataset.toggleCourse === "req-1").dispatch("change");
  assert(elements.myCourseCount.textContent === "2 門", "multiple courses should be selectable");
  assert(elements.myCourseCredits.textContent.startsWith("6 學分"), "selected course credits should be summed");
  assert(context.localStorageData["nchu-my-courses-v1"].includes("req-0") && context.localStorageData["nchu-my-courses-v1"].includes("req-1"), "selected courses should persist");
  elements.showMyCourses.click();
  assert(elements.courseCount.textContent.startsWith("2 / 1113"), "my-course filter should show selected courses only");
  elements.showMyCourses.click();
  elements.admissionYear.value = "115";
  elements.admissionYear.dispatch("change");
  assert(elements.yearNotice.textContent.includes("115入學適用性尚待系辦確認"), "115 year should show applicability warning");
  assert(elements.planTiles.innerHTML.includes("115適用性待確認"), "115 year status should be visible");

  window.dispatchEvent({type:"nchu-import-courses",detail:[{id:"external-test",name:"外系測試課",credits:2,dept:"資訊工程學系",externalSeats:"5",eligibilityStatus:"has-external-quota",group:"當期開課（官方匯入）",plans:[],status:"pending"}]});
  filters.find(x => x.dataset.filter === "external").click();
  assert(elements.courseGroups.innerHTML.includes("外系名額 5"), "external course quota should be visible");
  assert(elements.courseCount.textContent.startsWith("1 / 1114"), "external filter should show outside-department courses");
  filters.find(x => x.dataset.filter === "catalog-domain").click();
  assert(elements.courseCount.textContent.startsWith("781 / 1114"), "domain-module filter should show 781 catalog courses");
  filters.find(x => x.dataset.filter === "catalog-ee1151").click();
  assert(elements.courseCount.textContent.startsWith("46 / 1114"), "ee1151 filter should show 46 offerings");
  console.log("Course-map interaction smoke test passed: load, plan → courses, course → plans, search, filters, and admission-year warning.");
})().catch(error => { console.error(error); process.exitCode = 1; });
