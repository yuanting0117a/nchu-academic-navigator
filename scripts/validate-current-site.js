// Validate the current single-file site (index.html / courses.html).
//
// The current entry pages are self-contained: HTML, CSS, JS and the course
// DATA are all inline, and they do not load src/, styles*.css or data/.
// The legacy validate-*/test-* scripts only check the old v2.6.3 code and
// data, so this script is what actually guards the live site in CI.
//
// Checks:
//   1. index.html and courses.html exist and are byte-for-byte identical.
//   2. Key feature copy is present (path matching, no pre-checked courses,
//      future-course trial, useful/not-useful marking).
//   3. No checkbox is pre-checked in the static markup.
//   4. Inline <script> blocks parse as valid JavaScript.
//   5. Inline DATA parses; course names are deduplicated; counts are sane.
//   6. No local external references (src=/href= to repo files) sneak back in.
//   7. manifest.webmanifest parses and its icon file exists.
//
// No external dependencies; run with: node scripts/validate-current-site.js
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

// 1. Both entry pages exist and are identical.
const indexHtml = read("index.html");
const coursesHtml = read("courses.html");
assert.strictEqual(
  coursesHtml,
  indexHtml,
  "courses.html must be byte-for-byte identical to index.html; sync both copies"
);
const html = indexHtml;
console.log(`entry pages identical (${Buffer.byteLength(html, "utf8")} bytes)`);

// 2. Key feature copy.
const requiredCopy = [
  "中興電機課程地圖",
  "一門課只出現一次",
  "沒有預先勾任何課",
  "配對",
  "未來想修",
  "有用",
  "沒用",
  "0 / 128",
  "計算機概論",
];
for (const text of requiredCopy) {
  assert(html.includes(text), `index.html is missing key copy: ${text}`);
}
console.log(`key copy present (${requiredCopy.length} phrases)`);

// 3. Nothing pre-checked in static markup (before the inline script).
const markup = html.split("<script")[0];
assert(
  !/<input[^>]*\bchecked\b/i.test(markup),
  "static markup must not contain a pre-checked input"
);
console.log("no pre-checked inputs in static markup");

// 4. Inline scripts parse.
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(
  (m) => m[1]
);
assert(scripts.length >= 1, "index.html should contain an inline script");
for (const [i, code] of scripts.entries()) {
  new vm.Script(code, { filename: `index.html:inline-script-${i}` });
}
console.log(`inline scripts parse (${scripts.length} block(s))`);

// 5. Inline DATA parses, course names deduplicated, counts sane.
const dataMarker = "var DATA=";
const dataStart = html.indexOf(dataMarker);
assert(dataStart !== -1, "index.html is missing inline var DATA=");
// DATA is a single JSON object literal; find its end by brace matching,
// respecting strings, so trailing JS is not included.
let i = dataStart + dataMarker.length;
assert.strictEqual(html[i], "{", "DATA should start with {");
let depth = 0;
let inString = false;
let escaped = false;
for (; i < html.length; i++) {
  const ch = html[i];
  if (inString) {
    if (escaped) escaped = false;
    else if (ch === "\\") escaped = true;
    else if (ch === '"') inString = false;
  } else if (ch === '"') inString = true;
  else if (ch === "{") depth++;
  else if (ch === "}" && --depth === 0) break;
}
const data = JSON.parse(html.slice(dataStart + dataMarker.length, i + 1));
assert(Array.isArray(data.courses) && data.courses.length > 0, "DATA.courses missing");
assert(Array.isArray(data.groups) && data.groups.length > 0, "DATA.groups missing");
const names = data.courses.map((c) => c[0]);
assert.strictEqual(
  new Set(names).size,
  names.length,
  "DATA.courses must list each course once (duplicate course names found)"
);
const groupTypes = {};
for (const g of data.groups) groupTypes[g[0]] = (groupTypes[g[0]] || 0) + 1;
console.log(
  `DATA ok: ${data.courses.length} courses (deduplicated), ` +
    `${data.groups.length} groups ${JSON.stringify(groupTypes)}, ` +
    `${(data.progs || []).length} EE programs, ${(data.eemods || []).length} EE modules`
);

// 6. Single-file: no references to local repo files.
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
const localRefs = refs.filter(
  (r) => !/^(https?:|#|data:|mailto:)/.test(r)
);
assert.deepStrictEqual(
  localRefs,
  [],
  `current entry must stay single-file; local references found: ${localRefs.join(", ")}`
);
console.log("no local external references (single-file entry)");

// 7. Manifest parses and icon exists.
const manifest = JSON.parse(read("manifest.webmanifest"));
assert(manifest.name && manifest.short_name, "manifest needs name and short_name");
for (const icon of manifest.icons || []) {
  assert(
    fs.existsSync(path.join(root, icon.src)),
    `manifest icon missing: ${icon.src}`
  );
}
console.log("manifest.webmanifest parses; icons exist");

console.log("validate-current-site: OK");
