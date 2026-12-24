/* Chance thresholds are intentionally easy to find and edit. */
const CHANCE_THRESHOLDS = Object.freeze({ safe: 2, target: -1, dream: -5, trendShift: 2 });
const FILES = {
  cutoffs: "cutoffs_2026_by_category.csv",
  previous: "cutoffs_2025_by_category.csv",
  trends: "oc_trend_2017_2025.csv",
  colleges: "tn_engineering_colleges_master.csv"
};
const ALIASES = [
  { keys: ["ssn"], test: (n) => /sivasubramaniya nadar/.test(n), warning: "SSN and SSM are different colleges. / SSN மற்றும் SSM வெவ்வேறு கல்லூரிகள்." },
  { keys: ["ssm"], test: (n) => /\bssm\b/.test(n), warning: "SSN and SSM are different colleges. / SSN மற்றும் SSM வெவ்வேறு கல்லூரிகள்." },
  { keys: ["svce", "svce college"], test: (n) => /sri venkateswara college of engineering\b/.test(n) && !/and technology/.test(n) },
  { keys: ["svct"], test: (n) => /sri venkateswaraa college of technology/.test(n) },
  { keys: ["skct"], test: (n) => /sri krishna college of technology/.test(n) && !/engineering/.test(n) },
  { keys: ["skcet"], test: (n) => /sri krishna college of engineering and technology/.test(n) },
  { keys: ["rec"], test: (n) => /rajalakshmi engineering college/.test(n) },
  { keys: ["rit"], test: (n) => /rajalakshmi institute of technology/.test(n) },
  { keys: ["rmk"], test: (n) => /\br m [kd]\b/.test(n) },
  { keys: ["rmd"], test: (n) => /\br m d\b/.test(n) },
  { keys: ["st joseph"], test: (n) => /st joseph/.test(n) },
  { keys: ["jeppiaar"], test: (n) => /jeppiaar/.test(n) },
  { keys: ["sns"], test: (n) => /\bsns\b/.test(n) },
  { keys: ["psg"], test: (n) => /\bpsg\b/.test(n) },
  { keys: ["psn"], test: (n) => /\bpsn\b/.test(n) && !/\bpsna\b/.test(n) },
  { keys: ["hindusthan"], test: (n) => /hindusthan/.test(n) },
  { keys: ["mahendra"], test: (n) => /mahendra/.test(n) },
  { keys: ["jaya"], test: (n) => /\bjaya\b/.test(n) },
  { keys: ["loyola"], test: (n) => /loyola/.test(n) },
  { keys: ["meenakshi"], test: (n) => /meenakshi/.test(n) },
  { keys: ["velammal"], test: (n) => /velammal/.test(n) },
  { keys: ["ceg"], test: (n, college) => college.code === "1" },
  { keys: ["act"], test: (n, college) => college.code === "2" },
  { keys: ["mit"], test: (n, college) => college.code === "4" },
  { keys: ["anna university"], test: (n) => /anna university/.test(n) || /university college of engineering/.test(n) }
];
const $ = (selector) => document.querySelector(selector);
const state = {
  language: "ta",
  colleges: [],
  rows: [],
  listedNow: new Set(),
  trends: new Map(),
  list: [],
  score: null,
  category: "BC",
  visibleCount: 48,
  pendingEntry: null,
  displayedEntries: []
};
// Some Tamil strings carry an English copy after " / "; show only the chosen language.
const text = (ta, en) => state.language === "ta" ? ta.split(" / ")[0] : en;
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
const norm = (value) => String(value ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
const slugFromUrl = (url) => {
  try { return new URL(url).pathname.replace(/\/+$/, "").split("/").pop() || ""; }
  catch { return ""; }
};
const parseNumber = (value) => {
  if (value == null || String(value).trim() === "" || String(value).trim() === "-") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const formatNumber = (value) => Number.isInteger(value) ? String(value) : Number(value).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
const rowSlug = (row) => row.slug || slugFromUrl(row.source_url);
const linkedNumber = (value, url) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(value)}</a>`;
// Some source names end in a full postal address; keep just the college name for display.
const tidyName = (name) => {
  const value = String(name ?? "");
  const end = value.match(/^.*?(\(Autonomous[^)]*\)|\b(CEG|ACT|MIT) Campus)/i);
  return end ? end[0] : value.replace(/,.*$|\s+\S+\s+District\b.*$/i, "").trim() || value;
};
// Names the source files run together with the street address, by college code or slug.
const NAME_FIXES = {
  "ariyalur-engineering-college-nh-227-trichy-chithambaram": "Ariyalur Engineering College",
  "3016": "University College of Engineering Ariyalur",
  "shree-motilal-kanhaiyalal-fomra-institute-of-technology": "Shree Motilal Kanhaiyalal Fomra Institute of Technology",
  "1321": "Central Institute of Petrochemicals Engineering and Technology (CIPET)",
  "chennai-institute-of-technology-and-applied-research": "Chennai Institute of Technology and Applied Research",
  "s-k-r-engineering-college-poonamallee-chennai": "S K R Engineering College",
  "3": "School of Architecture and Planning, Anna University",
  "2025": "Anna University Regional Campus - Coimbatore",
  "5": "Annamalai University Faculty of Engineering and Technology",
  "3019": "University College of Engineering Panruti",
  "2369": "Government College of Engineering Dharmapuri",
  "5022": "University College of Engineering Dindigul",
  "2709": "Government College of Engineering Erode (formerly IRTT)",
  "1026": "University College of Engineering Kancheepuram",
  "amrita-college-of-engineering-and-technology-erachakulam": "Amrita College of Engineering and Technology",
  "4023": "University College of Engineering Nagercoil",
  "5010": "Anna University Regional Campus - Madurai",
  "sembodai-rukmani-varatharajan-engineering-college-sembodai": "Sembodai Rukmani Varatharajan Engineering College",
  "muthayammal-college-of-engineering-kakkaveri": "Muthayammal College of Engineering",
  "vivekanandha-college-of-technology-for-women-sathinaickenpalayam": "Vivekanandha College of Technology for Women",
  "2343": "Indian Institute of Handloom Technology",
  "3464": "Government College of Engineering Sengipatti, Thanjavur",
  "3021": "University College of Engineering Pattukkottai",
  "5009": "Government College of Engineering Bodinayakanur",
  "1015": "University College of Engineering Arni",
  "4024": "University V.O.C. College of Engineering Thoothukudi",
  "3795": "SRM TRP Engineering College",
  "4020": "Anna University Regional Campus - Tirunelveli",
  "sri-nandhanam-college-of-engineering-and-technology": "Sri Nandhanam College of Engineering and Technology",
  "1014": "University College of Engineering Tindivanam"
};
const collegeName = (college) => college?.name || "College name not available in master file";
const firstAddress = (college) => {
  if (!college?.address) return "Area not listed";
  const address = college.address;
  const at = address.indexOf(",");
  const afterName = at < 0 ? address : address.slice(at + 1).trim();
  const area = afterName.replace(/,?\s*(?:\w+\s+)?District[-\s].*$/i, "").replace(/\b\d{6}\b/g, "").replace(/[,\s.-]+$/, "").trim() || address;
  return norm(area).startsWith(norm(college.name).slice(0, 20)) ? college.district || "Area not listed" : area;
};
// A college with no row at all in the 2026 allotment lists cannot be chosen in the list below.
const notListed = (code) => Boolean(code) && !state.listedNow.has(code);
const notListedText = () => text("2026 TNEA பட்டியலில் இல்லை / Not in 2026 TNEA list", "Not in 2026 TNEA list");
const categoryLabel = (category) => category === "MBC" ? "MBC/DNC" : category;
const chanceLabel = (label) => {
  const values = {
    Safe: ["பாதுகாப்பான / Safe", "Safe"],
    Target: ["இலக்கு / Target", "Target"],
    Dream: ["கனவு / Dream", "Dream"],
    Unlikely: ["வாய்ப்பு குறைவு / Unlikely", "Unlikely"],
    "No data": ["தரவு இல்லை / No data", "No data"]
  };
  return values[label] ? text(...values[label]) : label;
};

async function loadCsv(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  const csv = await response.text();
  const parsed = Papa.parse(csv, { header: true, skipEmptyLines: "greedy", dynamicTyping: false });
  if (parsed.errors.length) throw new Error(`${path}: ${parsed.errors[0].message}`);
  return { rows: parsed.data, columns: parsed.meta.fields || [] };
}

function createCollegeIndex(masterRows, cutoffRows) {
  const codeBySlug = new Map();
  const nameBySlug = new Map();
  cutoffRows.forEach((row) => {
    const slug = rowSlug(row);
    if (slug && row.college_code) {
      codeBySlug.set(slug, row.college_code);
      if (!nameBySlug.has(slug)) nameBySlug.set(slug, row.college);
    }
  });
  const master = masterRows.map((row) => ({
    code: codeBySlug.get(row.tneahelp_slug) || "",
    slug: row.tneahelp_slug,
    name: NAME_FIXES[codeBySlug.get(row.tneahelp_slug)] || NAME_FIXES[row.tneahelp_slug] || tidyName(nameBySlug.get(row.tneahelp_slug) || row.college_name_short || row.full_name_and_address),
    shortName: row.college_name_short,
    address: row.full_name_and_address,
    sourceUrl: row.tneahelp_url,
    district: row.district,
    autonomous: row.autonomous === "Y",
    hasAutonomousValue: row.autonomous === "Y" || row.autonomous === "N",
    government: row.govt_or_university_hint === "Y",
    hasGovernmentValue: row.govt_or_university_hint === "Y" || row.govt_or_university_hint === "N"
  }));
  const bySlug = new Map(master.map((college) => [college.slug, college]));
  const byCode = new Map(master.filter((college) => college.code).map((college) => [college.code, college]));
  const cutoffColleges = new Map();
  cutoffRows.forEach((row) => {
    const slug = rowSlug(row);
    const known = bySlug.get(slug) || byCode.get(row.college_code);
    if (!cutoffColleges.has(row.college_code)) {
      cutoffColleges.set(row.college_code, known || {
        code: row.college_code, slug, name: row.college, shortName: row.college,
        address: "", district: "", autonomous: false, hasAutonomousValue: false,
        government: false, hasGovernmentValue: false
      });
    }
  });
  const enrichedMaster = master.map((college) => ({
    ...college,
    code: college.code || "",
    hasCutoffs: Boolean(college.code && cutoffColleges.has(college.code))
  }));
  return { master: enrichedMaster, cutoffColleges };
}

function branchOptions(rows) {
  const branches = new Map();
  rows.forEach((row) => branches.set(row.branch_code, row.branch_name));
  return [...branches].sort((a, b) => a[1].localeCompare(b[1]));
}
function setSelectOptions(select, options, firstText, keepValue = true) {
  const prior = keepValue ? select.value : "";
  select.replaceChildren(new Option(firstText, ""));
  options.forEach(([value, label]) => select.add(new Option(`${value} · ${label}`, value)));
  if ([...select.options].some((option) => option.value === prior)) select.value = prior;
}

function prepareData(cutoffRows, previousRows, trendRows, masterRows, headers) {
  // 2025 comes first so college names stay the same across years.
  const allRows = [...previousRows, ...cutoffRows];
  const { master, cutoffColleges } = createCollegeIndex(masterRows, allRows);
  const masterByCode = new Map(master.filter((college) => college.code).map((college) => [college.code, college]));
  state.colleges = master;
  const keyOf = (row) => `${row.college_code}|${row.branch_code}|${row.category}`;
  const current = new Map(cutoffRows.map((row) => [keyOf(row), row]));
  const previous = new Map(previousRows.map((row) => [keyOf(row), row]));
  state.rows = [...new Set([...current.keys(), ...previous.keys()])].map((key) => {
    const last = previous.get(key);
    const row = current.get(key) || { ...last, closing_mark: "" };
    const url = row.source_url;
    const college = masterByCode.get(row.college_code) || cutoffColleges.get(row.college_code);
    return {
      ...row,
      closing: parseNumber(row.closing_mark),
      previous: parseNumber(last?.closing_mark),
      previousUrl: last?.source_url || "",
      filled: parseNumber(last?.seats_filled),
      total: parseNumber(last?.seats_total),
      url,
      college: college || { code: row.college_code, slug: rowSlug(row), name: row.college, shortName: row.college, address: "", district: "", autonomous: false, hasAutonomousValue: false, government: false, hasGovernmentValue: false }
    };
  });
  const byTrendKey = new Map();
  trendRows.forEach((row) => {
    const year = Number(row.year), mark = parseNumber(row.oc_closing_mark);
    if (mark == null) return;
    const key = `${row.college_code}|${row.branch_code}`;
    if (!byTrendKey.has(key)) byTrendKey.set(key, new Map());
    byTrendKey.get(key).set(year, mark);
  });
  state.trends = byTrendKey;
  state.listedNow = new Set(cutoffRows.map((row) => row.college_code));
  const missing = master.filter((college) => !college.hasCutoffs);
  renderDataCheck(cutoffRows.length, previousRows.length, trendRows.length, masterRows.length, headers, missing);
  const districts = [...new Set(state.rows.map((row) => row.college.district).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const districtOptions = districts.map((district) => [district, district]);
  const branches = branchOptions(state.rows);
  setSelectOptions($("#district-select"), districtOptions, "எல்லா மாவட்டங்களும் / All districts", false);
  setSelectOptions($("#filter-district"), districtOptions, "எல்லா மாவட்டங்களும் / All districts", false);
  setSelectOptions($("#branch-select"), branches, "எல்லா கிளைகளும் / All branches", false);
  setSelectOptions($("#filter-branch"), branches, "எல்லா கிளைகளும் / All branches", false);
  state.defaultBranch = branches.some(([code]) => code === "CS") ? "CS" : "";
}

function renderDataCheck(cutoffCount, previousCount, trendCount, collegeCount, headers, missing) {
  $("#data-check-badge").textContent = text("சரிபார்க்கப்பட்டது", "Files checked");
  $("#data-check-badge").classList.remove("muted");
  $("#data-check-content").innerHTML = [
    ["cutoffs_2026_by_category.csv", cutoffCount, "2026 closing marks / cutoff மதிப்பெண்கள்"],
    ["cutoffs_2025_by_category.csv", previousCount, "2025 closing marks and seats"],
    ["oc_trend_2017_2025.csv", trendCount, "OC branch-year rows / ஆண்டு வரிசைகள்"],
    ["tn_engineering_colleges_master.csv", collegeCount, "college identities / கல்லூரிகள்"]
  ].map(([name, count, note]) => `<div class="data-card"><b>${escapeHtml(name)}</b><span class="data-count">${count.toLocaleString("en-IN")}</span><small>${escapeHtml(note)}</small></div>`).join("");
  $("#detected-columns").innerHTML = Object.entries(headers).map(([name, columns]) =>
    `<div><b>${escapeHtml(name)}</b><div class="column-wrap">${columns.map((column) => `<span class="column-chip">${escapeHtml(column)}</span>`).join("")}</div></div>`
  ).join("");
  if (missing.length) {
    $("#missing-colleges").hidden = false;
    $("#missing-colleges").innerHTML = `<b>${missing.length} colleges have no matching cutoff/source code in the supplied files.</b> / ${missing.slice(0, 27).map((college) => escapeHtml(college.shortName)).join(" · ")}`;
  }
  $("#data-status").classList.add("ready");
  $("#status-label").textContent = text("தரவு தயார்", "Data ready");
}

function trendFor(row) {
  const series = state.trends.get(`${row.college_code}|${row.branch_code}`);
  if (!series) return { delta: null, text: text("போக்கு இல்லை", "No trend") };
  const latestYear = Math.max(...series.keys());
  const latest = series.get(latestYear);
  const previous = series.get(latestYear - 3);
  if (previous == null || latestYear !== 2026) return { delta: null, text: text("போக்கு இல்லை", "No trend") };
  const delta = latest - previous;
  if (delta > CHANCE_THRESHOLDS.trendShift) return { delta, text: text("உயர்வு", "Rising") };
  if (delta < -CHANCE_THRESHOLDS.trendShift) return { delta, text: text("குறைவு", "Falling") };
  return { delta, text: text("நிலையானது", "Steady") };
}
function baseChance(margin) {
  if (margin >= CHANCE_THRESHOLDS.safe) return "Safe";
  if (margin >= CHANCE_THRESHOLDS.target) return "Target";
  if (margin >= CHANCE_THRESHOLDS.dream) return "Dream";
  return "Unlikely";
}
function chanceFor(row, score) {
  if (row.closing == null || score == null) return { label: "No data", margin: null, trend: trendFor(row), reason: "" };
  const margin = score - row.closing;
  const trend = trendFor(row);
  const order = ["Safe", "Target", "Dream", "Unlikely"];
  let index = order.indexOf(baseChance(margin));
  let reason = "";
  if (trend.delta > CHANCE_THRESHOLDS.trendShift) {
    index = Math.min(order.length - 1, index + 1);
    reason = text(`கடந்த 3 ஆண்டுகளில் cutoff ${formatNumber(trend.delta)} மதிப்பெண் உயர்ந்தது`, `Cutoff has gone up ${formatNumber(trend.delta)} marks in 3 years`);
  } else if (trend.delta < -CHANCE_THRESHOLDS.trendShift) {
    index = Math.max(0, index - 1);
    reason = text(`கடந்த 3 ஆண்டுகளில் cutoff ${formatNumber(Math.abs(trend.delta))} மதிப்பெண் குறைந்தது`, `Cutoff has fallen ${formatNumber(Math.abs(trend.delta))} marks in 3 years`);
  }
  return { label: order[index], margin, trend, reason };
}

function normalizedCollegeName(college) {
  return norm(`${college.name} ${college.shortName}`);
}
function aliasMatches(query) {
  const q = norm(query);
  return ALIASES.find((alias) => alias.keys.includes(q)) || null;
}
function getAliasCandidates(alias) {
  if (!alias) return [];
  return state.colleges.filter((college) => alias.test(normalizedCollegeName(college), college));
}
function autoLookalikes(college) {
  const significant = (value) => norm(value).split(" ").filter((word) =>
    !["college", "of", "institute", "engineering", "technology", "autonomous", "and", "the", "university"].includes(word)
  );
  const parts = significant(college.name);
  const prefix = parts.slice(0, 2).join(" ");
  if (!prefix) return [];
  const identity = parts.join(" ");
  const closeName = (candidateName) => {
    const other = significant(candidateName).join(" ");
    if (Math.abs(identity.length - other.length) > 2 || Math.min(identity.length, other.length) < 9) return false;
    let previous = Array.from({ length: other.length + 1 }, (_, index) => index);
    for (let i = 1; i <= identity.length; i++) {
      const current = [i];
      for (let j = 1; j <= other.length; j++) {
        current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (identity[i - 1] === other[j - 1] ? 0 : 1));
      }
      if (Math.min(...current) > 2) return false;
      previous = current;
    }
    return previous[other.length] <= 2;
  };
  return state.colleges.filter((candidate) => {
    if (candidate.slug === college.slug) return false;
    const candidatePrefix = significant(candidate.name).slice(0, 2).join(" ");
    return candidatePrefix === prefix || closeName(candidate.name);
  });
}
// Search looks at names, district, code and branch, never at street addresses:
// "Chennai-Kumbakonam Highway" must not put a Cuddalore college under Chennai.
const districtFor = (query) => state.colleges.map((college) => college.district).find((name) => name && norm(name) === norm(query)) || "";
function matchesQuery(college, query, extra = "") {
  const district = districtFor(query);
  if (district) return college.district === district;
  const haystack = norm(`${college.name} ${college.district} ${college.code} ${extra}`);
  return haystack.includes(norm(query)) || haystack.replace(/\s/g, "").includes(norm(query).replace(/\s/g, ""));
}
function lookalikeMembers(college) {
  const curated = ALIASES.flatMap((alias) => getAliasCandidates(alias));
  const automatic = autoLookalikes(college);
  const members = [...new Map([college, ...curated.filter((item) => {
    const key = norm(item.name);
    return key.startsWith(norm(college.name).split(" ").slice(0, 2).join(" "));
  }), ...automatic].map((item) => [item.code || item.slug, item])).values()];
  return members.length > 1 ? members : [];
}
function findRow(college, branchCode, category) {
  return state.rows.find((row) => row.college_code === college.code && row.branch_code === branchCode && row.category === category);
}
function renderDisambiguation(query, candidates) {
  const target = candidates[0];
  if (!target) {
    $("#disambiguation").hidden = true;
    return;
  }
  const alias = aliasMatches(query);
  let members;
  if (alias && ["ssn", "ssm"].includes(norm(query))) {
    members = getAliasCandidates({ test: (name) => /sivasubramaniya nadar|\bssm\b/.test(name) });
  } else if (alias && ["svce", "svct"].includes(norm(query))) {
    members = getAliasCandidates({ test: (name) => /sri venkateswara/.test(name) });
  } else {
    members = lookalikeMembers(target);
  }
  const unique = [...new Map([...(members.length ? members : candidates)].map((item) => [item.code || item.slug, item])).values()];
  if (unique.length < 2) {
    $("#disambiguation").hidden = true;
    $("#disambiguation").replaceChildren();
    return;
  }
  const branch = $("#branch-select").value || $("#filter-branch").value || state.defaultBranch;
  const category = state.category;
  const cards = unique.slice(0, 12).map((college) => {
    const row = findRow(college, branch, category);
    const identity = row?.url || college.sourceUrl || "#";
    const info = row ? chanceFor(row, state.score) : null;
    const mark = notListed(college.code) ? `${notListedText()}${row?.previous == null ? "" : ` · 2025: ${linkedNumber(formatNumber(row.previous), row.previousUrl)}`}`
      : row?.closing == null ? text("தரவு இல்லை", "No data") : linkedNumber(`${formatNumber(row.closing)} / 200`, row.url);
    const seats = row?.total != null ? escapeHtml(`${row.filled ?? "—"} / ${row.total}`) : "—";
    const collegeCode = college.code ? `<a href="${escapeHtml(identity)}" target="_blank" rel="noopener">${escapeHtml(college.code)}</a>` : escapeHtml(text("குறியீடு தரவில் இல்லை", "Code not in supplied data"));
    return `<article class="lookalike-card"><h4>${escapeHtml(college.name)}</h4><p>📍 ${escapeHtml(firstAddress(college))}</p><p>${escapeHtml(college.district || text("மாவட்டம் இல்லை", "District not listed"))} · ${text("கல்லூரி குறியீடு / College code", "College code")} ${collegeCode} ${college.autonomous ? `<span class="mini-badge">${text("தன்னாட்சி / Autonomous", "Autonomous")}</span>` : ""}</p><p class="lookalike-mark">${mark} <span>· ${escapeHtml(info?.trend.text || "No trend")}</span></p><p>${text("2025 இருக்கைகள் நிரம்பியது/மொத்தம்", "2025 seats filled / total")}: ${seats}</p></article>`;
  }).join("");
  $("#disambiguation").hidden = false;
  $("#disambiguation").innerHTML = `<p class="eyebrow">${text("ஒத்த பெயர் குழு · LOOK-ALIKE GROUP", "LOOK-ALIKE GROUP · SIMILAR NAMES")}</p><h3>${text("எந்தக் கல்லூரி? / Which one do you mean?", "Which one do you mean?")}</h3><p>${text("பெயரில் ஒரே சொற்கள் இருந்தாலும், வேறு கல்லூரி. ஊர், மாவட்டம், code சரிபார்க்கவும்.", "Same words in the name, but a different college. Area and district may differ; always check the code.")}</p><div class="lookalike-grid">${cards}</div>`;
}

function updateResults() {
  if (state.score == null) return;
  const query = $("#search-input").value.trim();
  const alias = aliasMatches(query);
  const aliasCandidates = getAliasCandidates(alias);
  const aliasCodes = new Set(aliasCandidates.map((college) => college.code).filter(Boolean));
  const district = $("#filter-district").value;
  const branch = $("#filter-branch").value;
  const type = $("#filter-type").value;
  const chanceFilter = $("#filter-chance").value;
  const q = norm(query);
  let rows = state.rows.filter((row) => {
    if (row.category !== state.category) return false;
    if (district && row.college.district !== district) return false;
    if (branch && row.branch_code !== branch) return false;
    if (type === "government" && !row.college.government) return false;
    if (type === "autonomous" && !row.college.autonomous) return false;
    if (type === "non-autonomous" && row.college.autonomous) return false;
    if (alias) return aliasCodes.has(row.college_code);
    if (q && !matchesQuery(row.college, query, `${row.branch_code} ${row.branch_name}`)) return false;
    return true;
  }).map((row) => ({ row, ...chanceFor(row, state.score) }));
  if (alias) {
    const present = new Set(rows.map((entry) => entry.row.college_code).filter(Boolean));
    const branchCode = branch || state.defaultBranch;
    const branchName = branchOptions(state.rows).find(([code]) => code === branchCode)?.[1] || "";
    aliasCandidates.forEach((college) => {
      if (college.code && present.has(college.code)) return;
      const missingRow = {
        college_code: college.code || "", branch_code: branchCode, branch_name: branchName,
        category: state.category, closing: null, filled: null, total: null,
        url: college.sourceUrl || "#", college
      };
      rows.push({ row: missingRow, ...chanceFor(missingRow, state.score) });
    });
  }
  const counts = {};
  rows.forEach((entry) => { counts[entry.label] = (counts[entry.label] || 0) + 1; });
  renderTiles(counts);
  if (chanceFilter) rows = rows.filter((entry) => entry.label === chanceFilter);
  const sortBy = $("#sort-select").value;
  const reachable = (entry) => ["Safe", "Target", "Dream"].includes(entry.label) ? 0 : entry.label === "Unlikely" ? 1 : 2;
  const byClosing = (a, b) => (b.row.closing ?? -Infinity) - (a.row.closing ?? -Infinity);
  rows.sort(sortBy === "closing" ? byClosing
    : sortBy === "margin" ? (a, b) => (b.margin ?? -Infinity) - (a.margin ?? -Infinity)
    : (a, b) => reachable(a) - reachable(b) || byClosing(a, b));
  state.displayedEntries = rows;
  $("#results-summary").textContent = `${text("உங்கள் cutoff", "Your cutoff")}: ${formatNumber(state.score)} / 200 · ${categoryLabel(state.category)}`;
  $("#result-count").textContent = `${rows.length.toLocaleString("en-IN")} ${text("கல்லூரி + கிளை", "college + branch options")}`;
  renderDistrictNote(districtFor(query));
  $("#alias-warning").hidden = !(alias && alias.warning);
  $("#alias-warning").innerHTML = alias?.warning ? `<span class="callout-icon">!</span><span>${escapeHtml(alias.warning.split(" / ")[state.language === "ta" ? 1 : 0])}</span>` : "";
  const nameMatches = rows.map((entry) => entry.row.college)
    .filter((college) => alias || (q.length >= 3 && !districtFor(query) && norm(college.name).includes(q)));
  if (nameMatches.length) renderDisambiguation(query, nameMatches);
  else $("#disambiguation").hidden = true;
  renderCards(rows.slice(0, state.visibleCount));
  $("#load-more").hidden = rows.length <= state.visibleCount;
}
function renderCards(entries) {
  if (!entries.length) {
    $("#results-list").innerHTML = `<p class="empty-state">${text("இந்த வடிகட்டிக்கு பொருத்தம் இல்லை. / No matches for these filters.", "No matches for these filters.")}</p>`;
    return;
  }
  $("#results-list").innerHTML = entries.map(({ row, label, margin, trend, reason }) => {
    const url = row.url || "#";
    const college = row.college;
    const code = row.college_code;
    const isAdded = state.list.some((item) => item.college_code === code && item.branch_code === row.branch_code);
    const listFull = state.list.length >= 25;
    const tone = label.toLowerCase().replace(" ", "-");
    const closing = notListed(code) ? `<span class="not-listed">${notListedText()}</span>` : row.closing == null ? "—" : linkedNumber(formatNumber(row.closing), url);
    const seats = row.filled == null && row.total == null ? "—" : escapeHtml(`${row.filled ?? "—"}/${row.total ?? "—"}`);
    return `<article class="college-card ${tone}" data-college-code="${escapeHtml(code)}" data-branch-code="${escapeHtml(row.branch_code)}">
      <div class="card-top"><span class="chance ${tone}">${escapeHtml(chanceLabel(label))}</span><span class="code">${text("குறியீடு", "Code")} ${code ? linkedNumber(code, url) : "—"}</span></div>
      <div><h3 class="college-name">${escapeHtml(collegeName(college))}</h3><span class="college-place">📍 ${escapeHtml(college.district || firstAddress(college))}${college.autonomous ? ` · ${text("தன்னாட்சி", "Autonomous")}` : ""}</span></div>
      <div class="branch-title">${escapeHtml(row.branch_name === row.branch_name.toUpperCase() ? row.branch_name.toLowerCase() : row.branch_name)} · ${escapeHtml(row.branch_code)}</div>
      <dl class="numbers">
        <div><dt>2026 cutoff</dt><dd>${closing}${row.previous == null ? "" : `<small>2025: ${formatNumber(row.previous)}</small>`}</dd></div>
        <div><dt>${text("உங்கள் வித்தியாசம்", "Your margin")}</dt><dd>${margin == null ? "—" : `${margin >= 0 ? "+" : ""}${formatNumber(margin)}`}</dd></div>
        <div><dt>${text("2025 இருக்கைகள்", "2025 seats filled")}</dt><dd>${seats}</dd></div>
      </dl>
      <div class="trend-reason">${escapeHtml(trend.text)}${reason ? ` · ${escapeHtml(reason)}` : ""}</div>
      <div class="card-actions"><button class="button secondary" type="button" data-open="${escapeHtml(code)}">${text("விவரம்", "Explore")}</button>
      <button class="button primary" type="button" data-add-code="${escapeHtml(code)}" data-add-branch="${escapeHtml(row.branch_code)}"${isAdded || !code || listFull || notListed(code) ? " disabled" : ""}>${isAdded ? text("✓ சேர்ந்தது", "✓ Added") : notListed(code) ? text("சேர்க்க முடியாது", "Unavailable") : listFull ? text("பட்டியல் நிறைந்தது", "List full") : text("+ சேர்", "+ Add")}</button></div>
    </article>`;
  }).join("");
}

function openList() {
  $("#my-list-section").hidden = false;
  renderMyList();
  $("#my-list-section").scrollIntoView({ behavior: "smooth", block: "start" });
}
function renderMyList() {
  state.list.forEach((entry) => { entry.chance = chanceFor(entry.row, state.score).label; });
  $("#my-list-count").textContent = state.list.length;
  $("#list-empty").hidden = state.list.length > 0;
  $("#my-list-items").innerHTML = state.list.map((entry, index) => {
    const url = entry.url || "#";
    return `<li class="my-list-item" data-index="${index}"><div class="list-item-main"><b>${index + 1}. ${escapeHtml(entry.college_name)}</b><small>${escapeHtml(entry.address)} · ${escapeHtml(entry.district)} · ${text("கல்லூரி குறியீடு / College code", "College code")} ${linkedNumber(entry.college_code, url)} · ${text("கிளை குறியீடு / Branch code", "Branch code")} ${escapeHtml(entry.branch_code)} · ${escapeHtml(entry.branch_name)} · ${escapeHtml(categoryLabel(entry.row.category))} · ${entry.closing == null ? text("தரவு இல்லை", "No data") : linkedNumber(formatNumber(entry.closing), url)} · ${escapeHtml(chanceLabel(entry.chance))}</small></div><div class="list-item-controls"><button type="button" data-move="${index}" data-direction="-1" aria-label="Move up"${index === 0 ? " disabled" : ""}>↑</button><button type="button" data-move="${index}" data-direction="1" aria-label="Move down"${index === state.list.length - 1 ? " disabled" : ""}>↓</button><button class="remove" type="button" data-remove="${index}" aria-label="Remove from list">×</button></div></li>`;
  }).join("");
  const safeCount = state.list.filter((item) => item.chance === "Safe").length;
  const allDream = state.list.length > 0 && state.list.every((item) => item.chance === "Dream");
  const warning = allDream
    ? text("எச்சரிக்கை: எல்லா தேர்வுகளும் Dream. Safe மற்றும் Target தேர்வுகளையும் சேர்க்கவும்.", "Warning: every choice is Dream. Add Safe and Target options too.")
    : state.list.length && !safeCount ? text("எச்சரிக்கை: பட்டியலில் Safe தேர்வு இல்லை. சில பாதுகாப்பான தேர்வுகளைச் சேர்க்கவும்.", "Warning: your list has no Safe option. Add a few safer choices.")
      : "";
  $("#list-warning").hidden = !warning;
  $("#list-warning").innerHTML = warning ? `<span class="callout-icon">!</span><span>${escapeHtml(warning)}</span>` : "";
  onListChange();
}
function addToList(row) {
  if (state.list.length >= 25 || state.list.some((entry) => entry.college_code === row.college_code && entry.branch_code === row.branch_code)) return;
  state.list.push({
    college_code: row.college_code, college_name: collegeName(row.college), district: row.college.district || "",
    address: firstAddress(row.college), branch_code: row.branch_code, branch_name: row.branch_name,
    closing: row.closing, url: row.url, row
  });
  renderMyList();
  updateResults();
}
function requestAdd(row) {
  if (!row) return;
  if (lookalikeMembers(row.college).length < 2) { addToList(row); return; }
  state.pendingEntry = row;
  $("#confirm-message").textContent = text(
    `நீங்கள் ${collegeName(row.college)}, ${firstAddress(row.college)}, code ${row.college_code} சேர்க்கிறீர்கள். இதுதானா?`,
    `You are adding ${collegeName(row.college)}, ${firstAddress(row.college)}, code ${row.college_code}. Is this the one you meant?`
  );
  $("#confirm-dialog").hidden = false;
}
function downloadCsv() {
  if (!state.list.length) return;
  const records = [
    ["TNEA Compass — என் விருப்பங்கள் / My choices"],
    ["கல்லூரி குறியீடு / College code", "கல்லூரி பெயர் / College name", "ஊர் / Area", "மாவட்டம் / District", "கிளை குறியீடு / Branch code", "கிளை பெயர் / Branch name", "2026 cutoff / closing mark", "பிரிவு / Category", "வாய்ப்பு / Chance", "source_url"],
    ...state.list.map((item) => [
      item.college_code, item.college_name, item.address, item.district, item.branch_code, item.branch_name,
      item.closing == null ? "No data" : formatNumber(item.closing), categoryLabel(item.row.category), item.chance, item.url
    ]),
    [],
    ["TNEA choice filling: always check the college code. / கல்லூரி குறியீட்டை எப்போதும் சரிபார்க்கவும்."]
  ];
  const csv = "\uFEFF" + records.map((record) => record.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "tnea-compass-my-list.csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function addChatMessage(message, type) {
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${type}-bubble`;
  bubble.textContent = message;
  $("#chat-messages").append(bubble);
  $("#chat-messages").scrollTop = $("#chat-messages").scrollHeight;
  return bubble;
}
function makeAiContext(question) {
  const query = norm(question);
  // "IT" must be typed in capitals so the English word "it" is not read as a branch.
  const named = /\bcse\b/.test(query) ? "CS" : /\bIT\b/.test(question) ? "IT" : branchOptions(state.rows)
    .find(([, name]) => query.includes(norm(name)))?.[0];
  const branch = named || $("#branch-select").value || state.defaultBranch;
  const mentionedAliases = ALIASES.filter((alias) => alias.keys.some((key) => {
    const aliasKey = norm(key);
    return new RegExp(`(^| )${aliasKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`).test(query);
  }));
  const aliasCodes = new Set(mentionedAliases.flatMap((alias) => getAliasCandidates(alias).map((college) => college.code)));
  const category = ["BCM", "MBC", "SCA", "SC", "ST", "OC", "BC"].find((item) => new RegExp(`(^| )${item}( |$)`).test(query)) || state.category;
  const scoreMention = question.match(/\b(1\d{2}(?:\.\d+)?|200(?:\.0+)?)\b/);
  const score = scoreMention ? Number(scoreMention[1]) : state.score;
  const district = [...new Set(state.rows.map((row) => row.college.district).filter(Boolean))]
    .find((name) => query.includes(norm(name)));
  const nameTerms = query.split(" ").filter((word) => word.length > 3 &&
    !["with", "marks", "near", "which", "college", "cutoff", "cse", "ssn", "svce", "svct", "ssm"].includes(word));
  const relevant = state.rows.filter((row) => {
    if (row.category !== category) return false;
    if (branch && row.branch_code !== branch) return false;
    if (mentionedAliases.length && !aliasCodes.has(row.college_code)) return false;
    if (district && row.college.district !== district) return false;
    if (!mentionedAliases.length && !district && nameTerms.some((term) => /[a-z]/.test(term)) &&
        !nameTerms.some((term) => norm(row.college.name).includes(term))) return false;
    return true;
  }).slice(0, 30);
  return relevant.map((row) => {
    const chance = chanceFor(row, score);
    return {
      college_code: row.college_code, college_name: collegeName(row.college),
      area: firstAddress(row.college), district: row.college.district || null,
      autonomous: row.college.hasAutonomousValue ? row.college.autonomous : null,
      branch_code: row.branch_code, branch_name: row.branch_name, category: row.category,
      year: 2026, in_2026_tnea_list: !notListed(row.college_code), closing_mark: row.closing, closing_mark_2025: row.previous, source_url_2025: row.previousUrl || null, chance: chance.label, trend: chance.trend.text,
      seats_filled_2025: row.filled, seats_total_2025: row.total, source_url: row.url
    };
  });
}
async function askGemini(question, apiKey, context) {
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";
  const system = "Answer only from the provided CSV rows. Quote closing marks exactly, with the year and source_url. If the data does not contain the answer, say so and tell the student to check tneaonline.org. Never predict that a student will definitely get a seat. Do not comment on college quality, placements or fees; say the data is not available here. Reply in the language the student writes in (Tamil or English), in short simple sentences. If names are ambiguous, ask which college, listing options with area and college code. The Chance label is provided and must never be recalculated by you.";
  const response = await fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ system_instruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: `Question: ${question}\nRelevant rows (JSON): ${JSON.stringify(context)}` }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 550 } })
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Gemini request failed (${response.status}): ${detail.slice(0, 300)}`);
  }
  const payload = await response.json();
  const answer = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!answer) throw new Error("Gemini returned no answer.");
  return answer;
}

function updateCalculator() {
  const inputs = ["math-input", "physics-input", "chemistry-input"].map((id) => parseNumber($(`#${id}`).value));
  const any = inputs.some((value) => value != null);
  const all = inputs.every((value) => value != null);
  const value = all ? inputs[0] + inputs[1] / 2 + inputs[2] / 2 : null;
  $("#calculated-cutoff").textContent = `${text("கணக்கீடு", "Calculated")}: ${value == null ? any ? text("மூன்று மதிப்பெண்களையும் உள்ளிடுங்கள்", "Enter all three marks") : "—" : formatNumber(value)}`;
  if (all) $("#cutoff-input").value = formatNumber(value);
}
function readStudentScore() {
  const raw = $("#cutoff-input").value.trim();
  const score = parseNumber(raw);
  if (score == null || score < 0 || score > 200) {
    $("#input-message").textContent = text("0 முதல் 200 வரை cutoff உள்ளிடுங்கள் அல்லது மூன்று பாட மதிப்பெண்களையும் நிரப்புங்கள்.", "Enter a cutoff from 0 to 200, or fill in all three subject marks.");
    return false;
  }
  state.score = score;
  state.category = $("#category-select").value;
  $("#filter-chance").value = "";
  $("#input-message").textContent = "";
  $("#results-section").hidden = false;
  $("#my-list-section").hidden = true;
  $("#filter-district").value = $("#district-select").value;
  $("#filter-branch").value = $("#branch-select").value;
  $("#filter-type").value = $("#type-select").value;
  state.visibleCount = 48;
  renderMyList();
  updateResults();
  $("#results-section").scrollIntoView({ behavior: "smooth", block: "start" });
  return true;
}

function installEvents() {
  ["math-input", "physics-input", "chemistry-input"].forEach((id) => $(`#${id}`).addEventListener("input", updateCalculator));
  $("#show-results").addEventListener("click", readStudentScore);
  $("#edit-details").addEventListener("click", () => $("#student-panel").scrollIntoView({ behavior: "smooth", block: "center" }));
  ["search-input", "filter-district", "filter-branch", "filter-type", "filter-chance", "sort-select"].forEach((id) =>
    $(`#${id}`).addEventListener(id === "search-input" ? "input" : "change", () => { state.visibleCount = 48; updateResults(); })
  );
  $("#district-select").addEventListener("change", () => {
    $("#filter-district").value = $("#district-select").value;
    updateResults();
  });
  $("#branch-select").addEventListener("change", () => {
    $("#filter-branch").value = $("#branch-select").value;
    updateResults();
  });
  $("#type-select").addEventListener("change", () => {
    $("#filter-type").value = $("#type-select").value;
    updateResults();
  });
  $("#category-select").addEventListener("change", () => {
    state.category = $("#category-select").value;
    updateResults();
  });
  $("#load-more").addEventListener("click", () => {
    state.visibleCount += 48;
    updateResults();
  });
  $("#results-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-add-code]");
    if (!button || button.disabled) return;
    const row = state.rows.find((item) => item.college_code === button.dataset.addCode && item.branch_code === button.dataset.addBranch && item.category === state.category);
    if (!row) return;
    requestAdd(row);
  });
  $("#confirm-cancel").addEventListener("click", () => { $("#confirm-dialog").hidden = true; state.pendingEntry = null; });
  $("#confirm-add").addEventListener("click", () => {
    if (state.pendingEntry) addToList(state.pendingEntry);
    $("#confirm-dialog").hidden = true;
    state.pendingEntry = null;
  });
  $("#list-toggle").addEventListener("click", openList);
  $("#close-my-list").addEventListener("click", () => { $("#my-list-section").hidden = true; });
  $("#my-list-items").addEventListener("click", (event) => {
    const move = event.target.closest("[data-move]");
    const remove = event.target.closest("[data-remove]");
    if (move) {
      const index = Number(move.dataset.move), target = index + Number(move.dataset.direction);
      if (target >= 0 && target < state.list.length) [state.list[index], state.list[target]] = [state.list[target], state.list[index]];
      renderMyList();
    } else if (remove) {
      state.list.splice(Number(remove.dataset.remove), 1);
      renderMyList();
      updateResults();
    }
  });
  $("#export-csv").addEventListener("click", downloadCsv);
  $("#print-list").addEventListener("click", () => window.print());
  $("#language-toggle").addEventListener("click", () => {
    state.language = state.language === "ta" ? "en" : "ta";
    $("#status-label").textContent = text("தரவு தயார்", "Data ready");
    updateResults();
  });
  $("#chat-launcher").addEventListener("click", () => { $("#chat-panel").hidden = false; $("#chat-input").focus(); });
  $("#close-chat").addEventListener("click", () => { $("#chat-panel").hidden = true; });
  $("#chat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const question = $("#chat-input").value.trim();
    const key = $("#api-key").value.trim();
    if (!question) return;
    if (!key) { addChatMessage(text("Gemini API key-ஐ உள்ளிடுங்கள். இது இந்த browser session-ல் மட்டும் இருக்கும்.", "Enter a Gemini API key. It stays only in this browser session."), "assistant"); return; }
    const context = makeAiContext(question);
    if (!context.length) {
      addChatMessage(text("இந்த கேள்விக்கு தேவையான cutoff வரிகள் தரவில் இல்லை. tneaonline.org-ல் சரிபார்க்கவும்.", "The supplied data has no matching cutoff rows. Please check tneaonline.org."), "assistant");
      return;
    }
    addChatMessage(question, "user");
    $("#chat-input").value = "";
    const loading = addChatMessage(text("சரிபார்க்கிறேன்…", "Checking the relevant rows…"), "assistant");
    $("#chat-form button").disabled = true;
    try { loading.textContent = await askGemini(question, key, context); }
    catch (error) { loading.textContent = `${text("பதில் பெற முடியவில்லை", "Could not get an answer")}: ${error.message}`; }
    finally { $("#chat-form button").disabled = false; }
  });
}

async function start() {
  installEvents();
  try {
    if (!window.Papa) throw new Error("PapaParse could not be loaded. Check your internet connection and reload.");
    const [cutoffs, previous, trends, colleges] = await Promise.all([
      loadCsv(FILES.cutoffs), loadCsv(FILES.previous), loadCsv(FILES.trends), loadCsv(FILES.colleges)
    ]);
    prepareData(cutoffs.rows, previous.rows, trends.rows, colleges.rows, {
      [FILES.cutoffs]: cutoffs.columns, [FILES.previous]: previous.columns, [FILES.trends]: trends.columns, [FILES.colleges]: colleges.columns
    });
    onDataReady();
  } catch (error) {
    $("#data-status").classList.add("error");
    $("#status-label").textContent = text("தரவு பிழை", "Data error");
    $("#data-check-badge").textContent = text("ஏற்ற முடியவில்லை", "Load failed");
    $("#load-error").hidden = false;
    $("#load-error").textContent = `${text("தரவை ஏற்ற முடியவில்லை", "Could not load data")}: ${error.message}`;
  }
}
start();
