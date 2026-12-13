// Node test for src/catalog-data.js (no external dependencies).
// Usage: node scripts/test-catalog-data.js
// Verifies normalization counts/ids, conservative recognition fields,
// computeProgress de-duplication / percent / remaining, project-section
// single selection, equivalenceGroup handling, and loadCatalog degradation
// when a single data file fails to load.
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.join(__dirname, "..");
const catalogApi = require(path.join(root, "src", "catalog-data.js"));
const readJson = (name) =>
  JSON.parse(fs.readFileSync(path.join(root, "data", "course-catalog", name), "utf8"));

const raw = {
  eeOfferings: readJson("ee-offerings-1151.json"),
  domainModules: readJson("domain-modules.json"),
  crossDomain: readJson("cross-domain-specialties.json"),
  creditPrograms: readJson("credit-programs.json"),
};

function groupByIdPart(groups, part) {
  return groups.find((g) => String(g.id).includes(part));
}

(async () => {
  // --- API surface -------------------------------------------------------
  for (const key of ["eeOfferings", "domainModules", "crossDomain", "creditPrograms"]) {
    assert(catalogApi.urls && typeof catalogApi.urls[key] === "string" && catalogApi.urls[key].includes(".json"),
      "urls." + key + " must be a JSON path");
  }
  for (const fn of ["loadCatalog", "normalizeCatalog", "computeProgress", "isProjectSection", "enforceProjectSingleSelection"]) {
    assert.strictEqual(typeof catalogApi[fn], "function", fn + " must be exported");
  }

  // --- Normalization counts and ids --------------------------------------
  const catalog = catalogApi.normalizeCatalog(raw);
  const { courses, groups } = catalog;
  assert(Array.isArray(courses) && Array.isArray(groups), "normalizeCatalog returns {courses, groups}");
  assert.strictEqual(courses.length, 46 + 781 + 187 + 30, "normalized course count should be 1044");
  const byPrefix = (prefix) => courses.filter((c) => String(c.id).startsWith(prefix));
  assert.strictEqual(byPrefix("ee1151-").length, 46, "ee1151 offerings keep their ids (46)");
  assert.strictEqual(byPrefix("dm-").length, 781, "domain-module courses are prefixed dm- (781)");
  assert.strictEqual(byPrefix("xd-").length, 187, "cross-domain courses are prefixed xd- (187)");
  assert.strictEqual(byPrefix("cp-").length, 30, "credit-program courses are prefixed cp- (30)");
  assert.strictEqual(new Set(courses.map((c) => c.id)).size, courses.length, "normalized course ids must be unique");
  assert(courses.every((c) => Array.isArray(c.plans) && c.plans.length === 0),
    "normalized courses must not link straight to graduation plans (plans = [])");
  assert(courses.every((c) => c.creditRecognitionStatus === "pending-verification"),
    "credit recognition must stay pending-verification until course-number mapping is verified");
  assert(courses.every((c) => c.name), "every normalized course needs a name");

  // Groups: 98 domain modules + 41 cross-domain + 39 credit programs,
  // plus at least one group for the 115-1 EE offerings.
  assert(groups.length >= 98 + 41 + 39 + 1, "groups should cover 98 modules + 41 cross-domain + 39 credit programs + ee1151 group(s)");
  for (const m of raw.domainModules.modules) assert(groupByIdPart(groups, m.id), "missing domain-module group " + m.id);
  for (const p of raw.crossDomain.programs) assert(groupByIdPart(groups, p.id), "missing cross-domain group " + p.id);
  for (const p of raw.creditPrograms.programs) assert(groupByIdPart(groups, p.id), "missing credit-program group " + p.id);
  const knownIds = [
    ...raw.domainModules.modules.map((m) => m.id),
    ...raw.crossDomain.programs.map((p) => p.id),
    ...raw.creditPrograms.programs.map((p) => p.id),
  ];
  assert(groups.some((g) => !knownIds.some((id) => String(g.id).includes(id))),
    "an ee1151 offerings group should exist besides module/program groups");
  assert.strictEqual(new Set(groups.map((g) => g.id)).size, groups.length, "group ids must be unique");

  // Missing datasets are tolerated (single-file failure degradation path).
  const partial = catalogApi.normalizeCatalog({ eeOfferings: raw.eeOfferings, domainModules: null, crossDomain: null, creditPrograms: null });
  assert.strictEqual(partial.courses.length, 46, "normalizeCatalog tolerates missing datasets");

  // --- computeProgress: empty selection ----------------------------------
  const empty = catalogApi.computeProgress([], catalog);
  assert.strictEqual(empty.totalCredits, 0, "empty selection totals 0 credits");
  assert.strictEqual(empty.totalCourseCount, 0, "empty selection totals 0 courses");
  assert(empty.groups.every((g) => !g.earnedCredits), "empty selection earns nothing in any group");

  // --- computeProgress: de-duplication across groups ----------------------
  // 資料結構 (3 credits, 電機工程學系) exists both as a 115-1 EE offering and
  // in the EE information cross-domain specialty. Total credits count it
  // once, while each group counts it toward its own progress.
  const dupIds = ["ee1151-g2-02", "xd-cross-domain-38-c03"];
  for (const id of dupIds) assert(courses.some((c) => c.id === id), "expected normalized course " + id);
  const dup = catalogApi.computeProgress(dupIds, catalog);
  assert.strictEqual(dup.totalCredits, 3, "same name+credits+unit must count once toward total credits");
  const dupGroups = dup.groups.filter((g) => g.earnedCredits >= 3);
  assert(dupGroups.length >= 2, "each group containing the duplicated course counts it separately");
  assert(groupByIdPart(dup.groups, "cross-domain-38").earnedCredits >= 3,
    "cross-domain-38 counts 資料結構 toward its progress");

  // --- computeProgress: percent / remaining -------------------------------
  // U64-E01 通訊工程 requires 13 credits / 5 courses (3+3+3+3+1).
  const moduleIds = ["dm-U64-E01-01", "dm-U64-E01-02", "dm-U64-E01-03", "dm-U64-E01-04"];
  const almost = catalogApi.computeProgress(moduleIds, catalog);
  const moduleGroup = groupByIdPart(almost.groups, "U64-E01");
  assert(moduleGroup, "computeProgress returns the U64-E01 group");
  assert.strictEqual(moduleGroup.earnedCredits, 12, "four 3-credit courses earn 12 credits");
  assert.strictEqual(moduleGroup.requiredCredits, 13, "U64-E01 requires 13 credits");
  assert.strictEqual(moduleGroup.remainingCredits, 1, "12 of 13 credits leaves 1 remaining");
  assert(moduleGroup.percent > 90 && moduleGroup.percent < 100,
    "percent for 12/13 should be between 90 and 100, got " + moduleGroup.percent);
  const complete = catalogApi.computeProgress([...moduleIds, "dm-U64-E01-05"], catalog);
  const completeGroup = groupByIdPart(complete.groups, "U64-E01");
  assert.strictEqual(completeGroup.remainingCredits, 0, "completing the module leaves 0 remaining");
  assert(completeGroup.percent >= 100, "completing the module reaches 100 percent");

  // Candidate categories are reported separately (unrecognized).
  const candidate = catalogApi.computeProgress(["ee1151-g1-01"], catalog);
  assert(Array.isArray(candidate.categories), "computeProgress returns candidate categories");
  assert(candidate.categories.some((c) => c.earnedCredits >= 3 &&
    (String(c.id).includes("ee-required-candidate") || String(c.name || "").includes("必修"))),
    "selecting a required-candidate offering shows in candidate categories");

  // Unknown credits are flagged, never estimated.
  const unknown = catalogApi.computeProgress(["xd-cross-domain-31-c02"], catalog);
  assert(unknown.unknownCreditCount >= 1, "course with unknown credits increments unknownCreditCount");
  assert.strictEqual(unknown.totalCredits, 0, "unknown credits must not be estimated into the total");

  // --- equivalenceGroup: only one course per group counts -----------------
  // 半導體元件整合: 電子學(一) and 應用電子學(一) share equivalenceGroup
  // semi-foundation-electronics ("同組僅認定一門課").
  const equiv = catalogApi.computeProgress(
    ["cp-credit-program-17-c01", "cp-credit-program-17-c02"], catalog);
  const equivGroup = groupByIdPart(equiv.groups, "credit-program-17");
  assert(equivGroup, "computeProgress returns the credit-program-17 group");
  assert.strictEqual(equivGroup.earnedCredits, 3,
    "two courses in one equivalenceGroup count as one course (3 credits) in that program");
  assert.strictEqual(equivGroup.earnedCourseCount, 1,
    "two courses in one equivalenceGroup count as one course in that program");

  // --- Project sections: single selection ---------------------------------
  assert.strictEqual(catalogApi.isProjectSection("ee1151-g4-01"), true, "ee1151-g4-* is a project section");
  assert.strictEqual(catalogApi.isProjectSection("ee1151-g4-17"), true, "ee1151-g4-17 is a project section");
  assert.strictEqual(catalogApi.isProjectSection("ee1151-g3-01"), false, "non-g4 offering is not a project section");
  assert.strictEqual(catalogApi.isProjectSection("dm-U64-E01-01"), false, "module course is not a project section");
  const swapped = catalogApi.enforceProjectSingleSelection(
    ["ee1151-g4-01", "ee1151-g2-02"], "ee1151-g4-02");
  assert(swapped.includes("ee1151-g4-02") && swapped.includes("ee1151-g2-02") && !swapped.includes("ee1151-g4-01"),
    "adding a project section removes other project sections only");
  const kept = catalogApi.enforceProjectSingleSelection(["ee1151-g4-01", "ee1151-g2-02"], "ee1151-g2-02");
  assert(kept.includes("ee1151-g4-01") && kept.includes("ee1151-g2-02"),
    "adding a non-project course keeps the chosen project section");

  // --- loadCatalog: single-file failure degradation -----------------------
  const rawByUrl = new Map([
    [catalogApi.urls.eeOfferings, raw.eeOfferings],
    [catalogApi.urls.domainModules, raw.domainModules],
    [catalogApi.urls.crossDomain, raw.crossDomain],
    [catalogApi.urls.creditPrograms, raw.creditPrograms],
  ]);
  const fakeFetch = (failUrl) => async (url) => {
    if (url === failUrl) throw new Error("simulated load failure");
    const data = rawByUrl.get(url) ||
      [...rawByUrl.entries()].find(([u]) => String(url).includes(path.basename(u)))?.[1];
    assert(data, "loadCatalog fetched an unexpected url: " + url);
    return { ok: true, status: 200, json: async () => data };
  };
  const loaded = await catalogApi.loadCatalog(fakeFetch(null));
  assert.strictEqual(loaded.courses.length, 1044, "loadCatalog loads all four datasets");
  assert(!loaded.failures || loaded.failures.length === 0, "no failures when every file loads");

  const degraded = await catalogApi.loadCatalog(fakeFetch(catalogApi.urls.domainModules));
  assert.strictEqual(degraded.failures.length, 1, "one failed file is reported in failures");
  assert.strictEqual(degraded.courses.length, 1044 - 781,
    "other datasets still load when domain-modules.json fails");
  assert(degraded.courses.some((c) => c.id === "ee1151-g1-01"), "EE offerings survive a module-file failure");

  const allFailed = await catalogApi.loadCatalog(async () => { throw new Error("offline"); });
  assert.strictEqual(allFailed.courses.length, 0, "all files failing resolves with no courses instead of rejecting");
  assert.strictEqual(allFailed.failures.length, 4, "all four failures are reported");

  console.log(
    "Catalog data test passed: " + courses.length + " courses, " + groups.length +
    " groups, de-duplication, percent/remaining, equivalenceGroup, project single-selection, load degradation.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
