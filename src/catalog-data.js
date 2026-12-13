/*
 * NchuCatalog — 共用資料層（115-1 電機開課 / 領域模組 / 跨域專長 / 學分學程）
 *
 * 設計原則（保守認列）：
 * - 所有正規化課程的 plans 一律為 []，不直連畢業條件 id；categories 只放
 *   候選類別 id（kind）與所屬 group id。
 * - creditRecognitionStatus 一律 "pending-verification"：本層只證明課程
 *   出現在官方清單／模組／科目表，不證明畢業採計已核實。
 * - 同一門課出現在多個模組／學程時保留各筆（id 以 dm- / xd- / cp- 前綴
 *   區分，groupIds 各自對應），讓每個 group 的進度可同時認列計算；
 *   但 computeProgress 的 totalCredits 以「課名+學分+開課單位」正規化
 *   key 去重，同一門課只算一次。
 * - equivalenceGroup：同組課程在「同一 group 內」只計一門，取已勾選中
 *   學分最高者（學分未知視為最低），同分取勾選順序第一門。此規則只影響
 *   group／category 小計，不影響 totalCredits（不同課名視為不同課程）。
 * - 同一 group 內若出現相同「課名+學分+開課單位」（例如專題（二）17 個
 *   分班項目），group 小計也只計一門，避免分班灌水。
 * - 無逐門課程的目標（科目表待轉錄）仍建立 group：courseIds 為空、
 *   status "pending"、附 sourceUrl 與 pendingNote，前端可顯示待轉錄。
 *
 * 瀏覽器：window.NchuCatalog；Node 測試：module.exports = 同一物件。
 */
(function (global) {
  "use strict";

  var urls = {
    eeOfferings: "data/course-catalog/ee-offerings-1151.json",
    domainModules: "data/course-catalog/domain-modules.json",
    crossDomain: "data/course-catalog/cross-domain-specialties.json",
    creditPrograms: "data/course-catalog/credit-programs.json"
  };

  var KIND_LABELS = {
    "ee1151": "115-1 電機開課（候選，未認列）",
    "domain-module": "領域模組（候選，未認列）",
    "cross-domain": "跨域專長（候選，未認列）",
    "credit-program": "學分學程（候選，未認列）"
  };

  function asArray(v) { return Array.isArray(v) ? v : []; }
  function numOrNull(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function strOrNull(v) { return v === null || v === undefined || v === "" ? null : String(v); }
  function uniq(list) {
    var seen = {}, out = [];
    asArray(list).forEach(function (x) {
      if (x === null || x === undefined || x === "" || seen[x]) return;
      seen[x] = true; out.push(x);
    });
    return out;
  }

  /* 課名正規化：去空白、全形括號轉半形、小寫。只做字面正規化，
   * 不做課名相似對應（課名相似不得自動認列）。 */
  function normalizeName(name) {
    return String(name == null ? "" : name)
      .replace(/（/g, "(").replace(/）/g, ")")
      .replace(/[\s　]+/g, "")
      .toLowerCase();
  }
  function normalizeUnit(unit) {
    return String(unit == null ? "" : unit).replace(/[\s　]+/g, "").toLowerCase();
  }
  function dedupeKey(course) {
    var credits = numOrNull(course && course.credits);
    var unit = (course && (course.offeringUnit || course.dept || course.department)) || "";
    return normalizeName(course && course.name) + "|" +
      (credits === null ? "?" : credits) + "|" + normalizeUnit(unit);
  }

  function isProjectSection(id) {
    return typeof id === "string" && /^ee1151-g4-/.test(id);
  }

  /* 勾選專題（二）分班項目時，移除其他分班項目（只能修一班）。
   * addedId 非 g4 時原樣回傳複本；為 g4 時確保 addedId 在結果中。 */
  function enforceProjectSingleSelection(selectedIds, addedId) {
    var list = uniq(asArray(selectedIds).filter(function (x) { return typeof x === "string"; }));
    if (!isProjectSection(addedId)) return list;
    var kept = list.filter(function (id) { return !isProjectSection(id) || id === addedId; });
    if (kept.indexOf(addedId) === -1) kept.push(addedId);
    return kept;
  }

  function baseCourse(fields) {
    return {
      id: fields.id,
      name: fields.name || "",
      displayName: fields.displayName || null,
      credits: numOrNull(fields.credits),
      creditsOptions: asArray(fields.creditsOptions).length ? fields.creditsOptions.slice() : null,
      plans: [],
      categories: uniq(fields.categories),
      tags: uniq(fields.tags),
      dept: fields.offeringUnit || "",
      department: fields.offeringUnit || "",
      offeringUnit: fields.offeringUnit || "",
      category: fields.category,
      categoryLabel: fields.categoryLabel,
      group: fields.group,
      groupIds: uniq(fields.groupIds),
      catalogKind: fields.catalogKind,
      courseNo: strOrNull(fields.courseNo),
      term: strOrNull(fields.term),
      termType: strOrNull(fields.termType),
      level: strOrNull(fields.level),
      degreeLevel: strOrNull(fields.degreeLevel),
      requirement: strOrNull(fields.requirement),
      subcategoryId: strOrNull(fields.subcategoryId),
      subcategoryName: strOrNull(fields.subcategoryName),
      equivalenceGroup: strOrNull(fields.equivalenceGroup),
      eligibility: fields.eligibility || "資格與採計待確認，請以官方規定及當期開課資料為準",
      status: fields.status || "pending-verification",
      creditRecognitionStatus: "pending-verification",
      aliases: uniq(fields.aliases),
      source: fields.source || "",
      sourceUrl: strOrNull(fields.sourceUrl),
      note: strOrNull(fields.note)
    };
  }

  function makeGroup(fields) {
    var courseIds = uniq(fields.courseIds);
    return {
      id: fields.id,
      kind: fields.kind,
      name: fields.name || fields.id,
      requiredCredits: numOrNull(fields.requiredCredits),
      requiredCourseCount: numOrNull(fields.requiredCourseCount),
      sourceUrl: strOrNull(fields.sourceUrl),
      /* 無逐門課程（待轉錄）一律 pending；其餘保留資料檔原始狀態 */
      status: courseIds.length ? (fields.status || "pending-verification") : "pending",
      courseIds: courseIds,
      department: strOrNull(fields.department),
      college: strOrNull(fields.college),
      offeringUnit: strOrNull(fields.offeringUnit),
      pendingNote: strOrNull(fields.pendingNote),
      note: strOrNull(fields.note),
      categories: asArray(fields.categories).slice()
    };
  }

  /* ---- 115-1 電機開課 ---- */
  function normalizeEeOfferings(raw, courses, groups) {
    var list = asArray(raw && raw.courses);
    if (!list.length) return;
    var sourceUrl = null;
    asArray(raw.sources).forEach(function (s) { if (!sourceUrl && s && s.url) sourceUrl = s.url; });

    var candidateNames = {};
    asArray(raw.candidateCategories).forEach(function (c) {
      if (c && c.id) candidateNames[c.id] = c.name;
    });

    var buckets = { "ee1151": [], "ee-required-candidate": [], "ee-elective-candidate": [], "project-candidate": [] };
    list.forEach(function (c) {
      if (!c || !c.id) return;
      var candidateIds = uniq(asArray(c.categories).filter(function (id) { return buckets[id]; }));
      var groupIds = ["ee1151"].concat(candidateIds);
      groupIds.forEach(function (gid) { buckets[gid].push(c.id); });
      var course = baseCourse({
        id: c.id, /* 沿用原 id：ee1151-g<年級>-<序號> */
        name: c.name,
        displayName: c.displayName,
        credits: c.credits,
        categories: groupIds,
        tags: asArray(c.tags).concat([KIND_LABELS.ee1151, c.offeringGroup]),
        offeringUnit: c.dept || c.department || raw.department || "電機工程學系",
        category: c.category || "department",
        categoryLabel: c.categoryLabel || "系所課程",
        group: c.group || "當期開課（官方匯入）",
        groupIds: groupIds,
        catalogKind: "ee1151",
        courseNo: c.courseNo,
        term: c.term || raw.term,
        level: c.gradeLevel != null ? c.gradeLevel + "年級" : null,
        requirement: c.requirement || c.requiredType,
        eligibility: c.eligibility,
        status: c.status || "verified-offering",
        aliases: c.aliases,
        source: c.source || "115-1 電機系學士班實際開課查證；畢業採計類別僅為候選，待核實",
        sourceUrl: sourceUrl,
        note: c.selectableNote || c.creditNote
      });
      course.gradeLevel = numOrNull(c.gradeLevel);
      course.offeringGroup = strOrNull(c.offeringGroup);
      course.offeringPeriod = strOrNull(c.offeringPeriod);
      course.requiredType = strOrNull(c.requiredType || c.requirement);
      course.section = strOrNull(c.section);
      course.sectionIndex = numOrNull(c.sectionIndex);
      course.creditNote = strOrNull(c.creditNote);
      courses.push(course);
    });

    /* requiredCredits 為本清單內候選小計的分母（非畢業門檻）：
     * 必修 47、選修含專題一班 19、專題一班 2、115-1 全清單可選上限 66。
     * 以實際課程學分加總計算，專題分班只計一班。 */
    function bucketCredits(ids, countProjectOnce) {
      var byId = {};
      courses.forEach(function (c) { byId[c.id] = c; });
      var seen = {}, total = 0, count = 0;
      ids.forEach(function (id) {
        var c = byId[id]; if (!c) return;
        if (countProjectOnce && isProjectSection(id)) {
          if (seen.project) return;
          seen.project = true;
        }
        total += numOrNull(c.credits) || 0; count += 1;
      });
      return { credits: total, count: count };
    }
    var all = bucketCredits(buckets.ee1151, true);
    var req = bucketCredits(buckets["ee-required-candidate"], true);
    var ele = bucketCredits(buckets["ee-elective-candidate"], true);
    var proj = bucketCredits(buckets["project-candidate"], true);
    var note = "候選（未認列）：分母為 115-1 開課清單內學分（專題分班只計一班），非畢業門檻；採計待核實，不自動判定畢業符合。";
    groups.push(makeGroup({
      id: "ee1151", kind: "ee1151",
      name: "115-1 電機系開課（候選，未認列）",
      requiredCredits: all.credits, requiredCourseCount: all.count,
      sourceUrl: sourceUrl, status: "pending-verification",
      courseIds: buckets.ee1151, department: raw.department, note: note
    }));
    if (buckets["ee-required-candidate"].length) groups.push(makeGroup({
      id: "ee-required-candidate", kind: "ee1151",
      name: candidateNames["ee-required-candidate"] || "電機系專業必修（候選，未認列）",
      requiredCredits: req.credits, requiredCourseCount: req.count,
      sourceUrl: sourceUrl, status: "pending-verification",
      courseIds: buckets["ee-required-candidate"], department: raw.department, note: note
    }));
    if (buckets["ee-elective-candidate"].length) groups.push(makeGroup({
      id: "ee-elective-candidate", kind: "ee1151",
      name: candidateNames["ee-elective-candidate"] || "電機系專業選修（候選，未認列）",
      requiredCredits: ele.credits, requiredCourseCount: ele.count,
      sourceUrl: sourceUrl, status: "pending-verification",
      courseIds: buckets["ee-elective-candidate"], department: raw.department, note: note
    }));
    if (buckets["project-candidate"].length) groups.push(makeGroup({
      id: "project-candidate", kind: "ee1151",
      name: candidateNames["project-candidate"] || "畢業專題（候選，未認列）",
      requiredCredits: proj.credits, requiredCourseCount: proj.count,
      sourceUrl: sourceUrl, status: "pending-verification",
      courseIds: buckets["project-candidate"], department: raw.department,
      note: "專題（二）共 17 個分班項目，只能修一班（2 學分）；候選（未認列），歸類待系辦確認。"
    }));
  }

  /* ---- 領域模組 ---- */
  function normalizeDomainModules(raw, courses, groups) {
    asArray(raw && raw.modules).forEach(function (m) {
      if (!m || !m.id) return;
      var courseIds = [];
      asArray(m.courses).forEach(function (c) {
        if (!c || !c.id) return;
        var id = "dm-" + c.id;
        courseIds.push(id);
        courses.push(baseCourse({
          id: id,
          name: c.name,
          credits: c.credits,
          categories: ["domain-module", m.id],
          tags: [KIND_LABELS["domain-module"], m.name, m.department, c.level],
          offeringUnit: c.offeringUnit || m.department || "",
          category: "domain-module",
          categoryLabel: "領域模組課程",
          group: "領域模組｜" + (m.name || m.id),
          groupIds: [m.id],
          catalogKind: "domain-module",
          termType: c.termType,
          level: c.level,
          degreeLevel: c.degreeLevel,
          requirement: c.requirement,
          equivalenceGroup: c.equivalenceGroup,
          eligibility: "領域模組課程池；實際開課、選課資格與認證採計待確認",
          status: m.status,
          source: "領域模組「" + (m.name || m.id) + "」（" + (m.department || "") + "）官方明細；候選（未認列）",
          sourceUrl: m.sourceUrl,
          note: c.remark
        }));
      });
      groups.push(makeGroup({
        id: m.id, kind: "domain-module", name: m.name,
        requiredCredits: m.requiredCredits,
        requiredCourseCount: m.requiredCourseCount,
        sourceUrl: m.sourceUrl, status: m.status,
        courseIds: courseIds, department: m.department, college: m.college,
        offeringUnit: m.department,
        pendingNote: courseIds.length ? null : "此模組尚無逐門課程資料，待轉錄；請查官方明細頁。",
        note: "候選（未認列）：各 Level 應修門數、多選一等細則未結構化，進度僅供規劃參考。"
      }));
    });
  }

  /* ---- 跨域專長 / 學分學程（結構相同，id 前綴不同） ---- */
  function normalizePrograms(raw, courses, groups, kind, prefix, groupPrefix, categoryLabel) {
    asArray(raw && raw.programs).forEach(function (p) {
      if (!p || !p.id) return;
      var subNames = {};
      asArray(p.categories).forEach(function (c) { if (c && c.id) subNames[c.id] = c.name; });
      var courseIds = [];
      asArray(p.courses).forEach(function (c) {
        if (!c || !c.id) return;
        var id = prefix + c.id;
        courseIds.push(id);
        courses.push(baseCourse({
          id: id,
          name: c.name,
          credits: c.credits,
          creditsOptions: c.creditsOptions,
          categories: [kind, p.id],
          tags: [KIND_LABELS[kind], p.name, subNames[c.category]],
          offeringUnit: c.offeringUnit || p.offeringUnit || "",
          category: kind,
          categoryLabel: categoryLabel,
          group: groupPrefix + (p.name || p.id),
          groupIds: [p.id],
          catalogKind: kind,
          level: c.level,
          degreeLevel: c.degreeLevel,
          requirement: subNames[c.category] || c.requirement || c.category,
          subcategoryId: c.category,
          subcategoryName: subNames[c.category],
          equivalenceGroup: c.equivalenceGroup,
          eligibility: p.eligibilityNote || "資格與採計待確認，請以官方科目表及申請規定為準",
          status: p.status,
          source: groupPrefix.replace("｜", "「") + (p.name || p.id) + "」官方科目表；候選（未認列）",
          sourceUrl: p.sourceUrl,
          note: c.note
        }));
      });
      groups.push(makeGroup({
        id: p.id, kind: kind, name: p.name,
        requiredCredits: p.requiredCredits,
        requiredCourseCount: p.requiredCourseCount,
        sourceUrl: p.sourceUrl, status: p.status,
        courseIds: courseIds,
        department: p.offeringUnit, offeringUnit: p.offeringUnit,
        pendingNote: courseIds.length ? null
          : (p.pendingNote || "官方科目表尚待逐門轉錄；名稱與學分門檻已收錄，課程明細請查官方來源。"),
        note: p.requirementNote || p.discrepancyNote ||
          "候選（未認列）：與原系／雙主修／輔系等重複課程之補足規則未自動判定。"
      }));
    });
  }

  function normalizeCatalog(rawByKey) {
    var raw = rawByKey || {};
    var courses = [], groups = [];
    if (raw.eeOfferings) normalizeEeOfferings(raw.eeOfferings, courses, groups);
    if (raw.domainModules) normalizeDomainModules(raw.domainModules, courses, groups);
    if (raw.crossDomain) {
      normalizePrograms(raw.crossDomain, courses, groups,
        "cross-domain", "xd-", "跨域專長｜", "跨域專長課程");
    }
    if (raw.creditPrograms) {
      normalizePrograms(raw.creditPrograms, courses, groups,
        "credit-program", "cp-", "學分學程｜", "學分學程課程");
    }
    return { courses: courses, groups: groups };
  }

  /* 每檔獨立降級：單檔失敗記入 failures，不拖垮其他檔案。
   * fetchImpl 可注入供測試（簽名同 fetch，回傳 Promise<Response-like>）。 */
  function loadCatalog(fetchImpl) {
    var doFetch = fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
    var keys = Object.keys(urls);
    if (!doFetch) {
      return Promise.resolve({
        courses: [], groups: [],
        failures: keys.map(function (k) { return { url: urls[k], message: "fetch 不可用" }; })
      });
    }
    var rawByKey = {}, failures = [];
    return Promise.all(keys.map(function (key) {
      var url = urls[key];
      return Promise.resolve()
        .then(function () { return doFetch(url); })
        .then(function (res) {
          if (!res || res.ok === false) {
            throw new Error("讀取失敗" + (res && res.status ? "（" + res.status + "）" : ""));
          }
          return res.json();
        })
        .then(function (json) { rawByKey[key] = json; })
        .catch(function (err) {
          failures.push({ url: url, message: String((err && err.message) || err) });
        });
    })).then(function () {
      var normalized = normalizeCatalog(rawByKey);
      return { courses: normalized.courses, groups: normalized.groups, failures: failures };
    });
  }

  /* 在一組已勾選課程內套用 equivalenceGroup 與同課去重，回傳實際計入清單。
   * equivalenceGroup 同組只留學分最高者（同分留勾選順序第一門）；
   * 其後再以「課名+學分+開課單位」去重（專題分班只計一班）。 */
  function countedWithin(selectedCourses) {
    var bestByEquiv = {};
    selectedCourses.forEach(function (c, i) {
      if (!c.equivalenceGroup) return;
      var cur = bestByEquiv[c.equivalenceGroup];
      var credits = numOrNull(c.credits);
      var curCredits = cur ? numOrNull(cur.course.credits) : null;
      if (!cur || (credits !== null && (curCredits === null || credits > curCredits))) {
        bestByEquiv[c.equivalenceGroup] = { course: c, index: i };
      }
    });
    var seenKey = {}, out = [];
    selectedCourses.forEach(function (c) {
      if (c.equivalenceGroup && bestByEquiv[c.equivalenceGroup].course !== c) return;
      var key = dedupeKey(c);
      if (seenKey[key]) return;
      seenKey[key] = true;
      out.push(c);
    });
    return out;
  }

  function sumCredits(list) {
    return list.reduce(function (n, c) { return n + (numOrNull(c.credits) || 0); }, 0);
  }

  /*
   * computeProgress(selectedIds, catalog)
   * - totalCredits / totalCourseCount：已勾選課程以「課名+學分+開課單位」
   *   去重後加總（同一門課在多個模組／學程勾選只算一次）。
   * - unknownCreditCount：去重後學分未知（null）的門數，不計入學分。
   * - groups：每個 group 各自計算（可同時認列多類別），含 equivalenceGroup
   *   與分班去重；percent = requiredCredits>0 時 min(100, earned/required*100)
   *   四捨五入整數，否則 0；remaining 不小於 0；requiredCourseCount 缺漏時
   *   remainingCourseCount 為 null。status 為進度狀態：
   *   pending（無逐門課程待轉錄）/ not-started / in-progress / complete；
   *   資料原始狀態另放在 dataStatus。
   * - categories：候選類別小計（kind 與 group id 類別），未認列。
   * catalog 可為 normalizeCatalog/loadCatalog 結果，或含 courses/groups 的物件；
   * selectedIds 中不在 catalog.courses 的 id 忽略。
   */
  function computeProgress(selectedIds, catalog) {
    var courses = asArray(catalog && catalog.courses);
    var groups = asArray(catalog && catalog.groups);
    var byId = {};
    courses.forEach(function (c) { if (c && c.id && !byId[c.id]) byId[c.id] = c; });

    var selected = [];
    uniq(asArray(selectedIds)).forEach(function (id) {
      if (byId[id]) selected.push(byId[id]);
    });

    var deduped = countedWithin(selected.map(function (c) {
      /* total 只以課名+學分+單位去重，不套 equivalenceGroup */
      return { id: c.id, name: c.name, credits: c.credits, offeringUnit: c.offeringUnit, dept: c.dept, department: c.department };
    }));
    var totalCredits = sumCredits(deduped);
    var unknownCreditCount = deduped.filter(function (c) { return numOrNull(c.credits) === null; }).length;

    var groupResults = groups.map(function (g) {
      var inGroup = selected.filter(function (c) {
        return asArray(c.groupIds).indexOf(g.id) !== -1 ||
          asArray(g.courseIds).indexOf(c.id) !== -1;
      });
      var counted = countedWithin(inGroup);
      var earnedCredits = sumCredits(counted);
      var requiredCredits = numOrNull(g.requiredCredits);
      var requiredCourseCount = numOrNull(g.requiredCourseCount);
      var percent = requiredCredits !== null && requiredCredits > 0
        ? Math.min(100, Math.round(earnedCredits / requiredCredits * 100)) : 0;
      var hasCourses = asArray(g.courseIds).length > 0;
      var complete = requiredCredits !== null && requiredCredits > 0 &&
        earnedCredits >= requiredCredits &&
        (requiredCourseCount === null || counted.length >= requiredCourseCount);
      return {
        id: g.id,
        kind: g.kind,
        name: g.name,
        requiredCredits: requiredCredits,
        requiredCourseCount: requiredCourseCount,
        earnedCredits: earnedCredits,
        earnedCourseCount: counted.length,
        remainingCredits: requiredCredits === null ? null
          : Math.max(0, requiredCredits - earnedCredits),
        remainingCourseCount: requiredCourseCount === null ? null
          : Math.max(0, requiredCourseCount - counted.length),
        percent: percent,
        status: !hasCourses ? "pending"
          : complete ? "complete"
          : counted.length ? "in-progress" : "not-started",
        sourceUrl: strOrNull(g.sourceUrl),
        dataStatus: g.status || null,
        courseIds: asArray(g.courseIds).slice(),
        earnedCourseIds: counted.map(function (c) { return c.id; }),
        pendingNote: strOrNull(g.pendingNote)
      };
    });

    var groupNameById = {};
    groups.forEach(function (g) { groupNameById[g.id] = g.name; });
    var categoryOrder = [], categoryCourses = {};
    selected.forEach(function (c) {
      uniq(asArray(c.categories)).forEach(function (catId) {
        if (!categoryCourses[catId]) { categoryCourses[catId] = []; categoryOrder.push(catId); }
        categoryCourses[catId].push(c);
      });
    });
    var categories = categoryOrder.map(function (catId) {
      var counted = countedWithin(categoryCourses[catId]);
      return {
        id: catId,
        name: KIND_LABELS[catId] || groupNameById[catId] || catId,
        earnedCredits: sumCredits(counted),
        earnedCourseCount: counted.length
      };
    });

    return {
      totalCredits: totalCredits,
      totalCourseCount: deduped.length,
      unknownCreditCount: unknownCreditCount,
      groups: groupResults,
      categories: categories
    };
  }

  var NchuCatalog = {
    urls: urls,
    loadCatalog: loadCatalog,
    normalizeCatalog: normalizeCatalog,
    computeProgress: computeProgress,
    isProjectSection: isProjectSection,
    enforceProjectSingleSelection: enforceProjectSingleSelection
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = NchuCatalog;
  }
  if (global) global.NchuCatalog = NchuCatalog;
})(typeof window !== "undefined" ? window : null);
