// Validator for data/course-catalog/ee-offerings-1151.json.
// Usage: node validate-ee-offerings-1151.js [path-to-json]
// Default path assumes the file lands at data/course-catalog/ee-offerings-1151.json
// and this script at scripts/validate-ee-offerings-1151.js in the repo root.
const fs = require("fs");
const assert = require("assert");
const file = process.argv[2] || "data/course-catalog/ee-offerings-1151.json";
const data = JSON.parse(fs.readFileSync(file, "utf8"));

assert.strictEqual(data.datasetId, "ee-offerings-1151");
assert.strictEqual(data.term, "115-1");
assert(/^\d{4}-\d{2}-\d{2}$/.test(data.verifiedAt), "verifiedAt must be YYYY-MM-DD");
assert(Array.isArray(data.sources) && data.sources.length > 0, "sources required");
for (const s of data.sources) assert(s.title && /^https:\/\//.test(s.url), "source needs title + https url: " + s.id);
assert(Array.isArray(data.limitations) && data.limitations.length >= 3, "limitations must stay explicit");

const candidateIds = new Set((data.candidateCategories || []).map((x) => x.id));
assert(candidateIds.has("ee-required-candidate") && candidateIds.has("ee-elective-candidate"));
// Conservative-recognition guard: candidate plans must never point straight at
// real requirement ids until a course-number-level mapping is verified
// (see data/course-catalog/ee-course-mapping.json principle).
const forbiddenPlans = new Set(["ee-required", "ee-elective", "project", "general"]);

const ids = new Set();
for (const c of data.courses) {
  assert(c.id && !ids.has(c.id), "duplicate or missing course id: " + c.id);
  ids.add(c.id);
  assert(c.name && c.group && c.status, "incomplete course record: " + c.id);
  assert(Number.isFinite(c.credits) && c.credits > 0, "credits must be a positive number: " + c.id);
  assert(["必修", "選修"].includes(c.requirement), "requirement must be 必修/選修: " + c.id);
  assert([1, 2, 3, 4].includes(c.gradeLevel), "gradeLevel must be 1-4: " + c.id);
  assert.strictEqual(c.status, "verified-offering", "offering status must stay verified-offering: " + c.id);
  assert.strictEqual(c.creditRecognitionStatus, "pending-verification",
    "credit recognition must stay pending until mapping_verified: " + c.id);
  assert(Array.isArray(c.plans) && c.plans.length > 0, "candidate plans required: " + c.id);
  for (const p of c.plans) {
    assert(candidateIds.has(p), "plan is not a declared candidate category: " + p + " in " + c.id);
    assert(!forbiddenPlans.has(p), "candidate course must not link directly to requirement: " + p + " in " + c.id);
  }
  assert.strictEqual(c.plans[0], c.requirement === "必修" ? "ee-required-candidate" : "ee-elective-candidate",
    "first candidate plan must match 必選別: " + c.id);
  assert(!("teacher" in c), "teacher names must not be added without verified source: " + c.id);
}

const by = (fn) => data.courses.filter(fn);
assert.strictEqual(data.courses.length, 46, "115-1 EE offerings should be 46 entries");
assert.deepStrictEqual([1, 2, 3, 4].map((g) => by((c) => c.gradeLevel === g).length), [6, 8, 15, 17],
  "grade-level entry counts should be 6/8/15/17");
assert.deepStrictEqual([1, 2, 3, 4].map((g) => by((c) => c.gradeLevel === g).reduce((n, c) => n + c.credits, 0)),
  [13, 20, 31, 34], "grade-level catalog credits should be 13/20/31/34");
assert.strictEqual(by((c) => c.requirement === "必修").length, 20);
assert.strictEqual(by((c) => c.requirement === "必修").reduce((n, c) => n + c.credits, 0), 47);
assert.strictEqual(by((c) => c.requirement === "選修").length, 26);
assert.strictEqual(by((c) => c.requirement === "選修").reduce((n, c) => n + c.credits, 0), 51);
assert.strictEqual(data.courses.reduce((n, c) => n + c.credits, 0), 98,
  "catalog credits (incl. all 17 project sections) should be 98");

const project = by((c) => c.name === "專題（二）");
assert.strictEqual(project.length, 17, "專題（二） must remain 17 section entries");
assert(project.every((c) => c.credits === 2 && c.requirement === "選修" && c.gradeLevel === 4));
assert.deepStrictEqual(project.map((c) => c.sectionIndex).sort((a, b) => a - b),
  Array.from({ length: 17 }, (_, i) => i + 1), "project sectionIndex must be 1..17, each once");
assert(project.every((c) => c.plans.includes("project-candidate")));

console.log("EE 115-1 offerings validation passed: 46 entries, catalog 98 credits " +
  "(66 counting one 專題（二） section), all credit recognition pending-verification.");
