/* Exploration features: language, namesake explorer, college look-up, detail drawer and saved progress. */
const STORE = "tnea-compass-v1";
const NAMESAKES = [
  ["SSN · SSM", /sivasubramaniya nadar|\bssm\b/],
  ["SVCE · SVCT", /sri venkateswara/],
  ["REC · RIT", /rajalakshmi (engineering college|institute of technology)/],
  ["RMK · RMD", /\br m [kd]\b/],
  ["SKCT · SKCET", /sri krishna college of (technology|engineering and technology)/],
  ["PSG", /\bpsg\b/],
  ["PSN · PSNA", /\bpsna?\b/],
  ["St. Joseph", /st joseph/],
  ["CEG · ACT · MIT", /university departments of anna university/]
];
let namesake = 0;
let drawerCollege = null;
let drawerOpener = null;

function applyLanguage() {
  const lang = state.language;
  document.documentElement.lang = lang;
  document.querySelectorAll(`[data-${lang}]`).forEach((el) => { el.textContent = el.dataset[lang]; });
  document.querySelectorAll(`[data-ph-${lang}]`).forEach((el) => { el.placeholder = el.getAttribute(`data-ph-${lang}`); });
  ["district-select", "filter-district"].forEach((id) => { $(`#${id}`).options[0].text = text("எல்லா மாவட்டங்களும்", "All districts"); });
  ["branch-select", "filter-branch"].forEach((id) => { $(`#${id}`).options[0].text = text("எல்லா கிளைகளும்", "All branches"); });
  $("#language-toggle").textContent = lang === "ta" ? "English" : "தமிழ்";
  updateCalculator();
}

function save() {
  if (!state.rows.length) return;
  try {
    localStorage.setItem(STORE, JSON.stringify({
      language: state.language, score: state.score, category: $("#category-select").value,
      list: state.list.map((item) => [item.college_code, item.branch_code, item.row.category])
    }));
  } catch { /* private browsing: nothing is saved */ }
}
function restore() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(STORE)); } catch { return; }
  if (!saved) return;
  state.language = saved.language === "en" ? "en" : "ta";
  if (saved.category) { $("#category-select").value = saved.category; state.category = $("#category-select").value; }
  if (typeof saved.score === "number") { $("#cutoff-input").value = saved.score; state.score = saved.score; }
  state.list = (saved.list || []).flatMap(([code, branch, category]) => {
    const row = state.rows.find((r) => r.college_code === code && r.branch_code === branch && r.category === category);
    return row ? [{
      college_code: code, college_name: collegeName(row.college), district: row.college.district || "",
      address: firstAddress(row.college), branch_code: branch, branch_name: row.branch_name,
      closing: row.closing, url: row.url, row
    }] : [];
  });
}

const collegesWithData = () => {
  const seen = new Map();
  state.rows.forEach((row) => { if (!seen.has(row.college_code)) seen.set(row.college_code, row.college); });
  return [...seen].map(([code, college]) => ({ ...college, code }));
};

function collegeTile(college) {
  const row = findRow(college, state.defaultBranch, state.category);
  const mark = notListed(college.code) ? notListedText()
    : row?.closing == null ? "" : `CSE ${categoryLabel(state.category)} 2026: ${formatNumber(row.closing)}`;
  return `<button type="button" class="college-tile" data-open="${escapeHtml(college.code)}">
    <span class="big-code">${escapeHtml(college.code)}</span><strong>${escapeHtml(college.name)}</strong>
    <span>📍 ${escapeHtml(college.district || firstAddress(college))}</span><span>${escapeHtml(mark)}</span>
    <span class="go">${text("அனைத்துக் கிளைகள்", "All branches")} →</span></button>`;
}

function renderNamesakes() {
  $("#namesake-tabs").innerHTML = NAMESAKES.map(([label], i) =>
    `<button type="button" class="chip" data-group="${i}" aria-pressed="${i === namesake}">${escapeHtml(label)}</button>`).join("");
  $("#namesake-cards").innerHTML = collegesWithData()
    .filter((college) => NAMESAKES[namesake][1].test(normalizedCollegeName(college))).map(collegeTile).join("");
}

function renderLookup() {
  const q = norm($("#lookup-input").value);
  if (q.length < 2) { $("#lookup-results").innerHTML = ""; return; }
  const alias = aliasMatches(q);
  const found = collegesWithData().filter((college) => alias
    ? alias.test(normalizedCollegeName(college), college)
    : matchesQuery(college, q));
  const district = districtFor(q);
  $("#lookup-results").innerHTML = found.slice(0, district ? 100 : 12).map(collegeTile).join("")
    || `<p class="empty-state">${text("பொருத்தம் இல்லை.", "No college found.")}</p>`;
}

/* One series (OC closing mark by year), so no legend; hover reads a year and the table lists all. */
function sparkline(series) {
  const points = [...(series || [])].sort((a, b) => a[0] - b[0]);
  if (points.length < 2) return `<span class="spark-read">${text("போக்கு தரவு போதாது", "Not enough years for a trend")}</span>`;
  const marks = points.map((p) => p[1]);
  const low = Math.min(...marks), high = Math.max(...marks);
  const [first, last] = [points[0][0], points[points.length - 1][0]];
  const x = (year) => 4 + (year - first) / (last - first) * 232;
  const y = (mark) => high === low ? 28 : 46 - (mark - low) / (high - low) * 38;
  const read = (year, mark) => `${year} · OC ${formatNumber(mark)}`;
  return `<div><svg class="spark" viewBox="0 0 240 62" role="img" aria-label="${escapeHtml(points.map((p) => read(...p)).join(", "))}">
    <polyline points="${points.map(([yr, m]) => `${x(yr)},${y(m)}`).join(" ")}"/>
    <circle r="4" cx="${x(last)}" cy="${y(points[points.length - 1][1])}"/>
    ${points.map(([yr, m]) => `<circle class="hit" r="11" cx="${x(yr)}" cy="${y(m)}" data-read="${read(yr, m)}"><title>${read(yr, m)}</title></circle>`).join("")}
    <text x="0" y="60">${first}</text><text x="240" y="60" text-anchor="end">${last}</text></svg>
    <div class="spark-read">${read(...points[points.length - 1])}</div></div>`;
}

function renderDrawer() {
  if (!drawerCollege) return;
  const college = drawerCollege;
  const rows = state.rows.filter((row) => row.college_code === college.code && row.category === state.category)
    .sort((a, b) => (b.closing ?? -1) - (a.closing ?? -1));
  const similar = lookalikeMembers(college).filter((item) => item.code && item.code !== college.code
    && state.rows.some((row) => row.college_code === item.code)).slice(0, 6);
  const branches = rows.map((row) => {
    const chance = state.score == null || row.closing == null ? null : chanceFor(row, state.score);
    const series = state.trends.get(`${row.college_code}|${row.branch_code}`);
    const added = state.list.some((item) => item.college_code === row.college_code && item.branch_code === row.branch_code);
    const off = added || notListed(row.college_code) || state.list.length >= 25;
    return `<article class="branch-row"><h3>${escapeHtml(row.branch_name)} <span class="code">${escapeHtml(row.branch_code)}</span>
      ${chance ? `<span class="chance ${chance.label.toLowerCase().replace(" ", "-")}">${escapeHtml(chanceLabel(chance.label))}</span>` : ""}</h3>
      <div class="branch-grid"><div class="branch-mark"><small>2026 · ${categoryLabel(state.category)}</small>
        <b>${row.closing == null ? "—" : linkedNumber(formatNumber(row.closing), row.url)}</b>
        <small>2025: ${row.previous == null ? "—" : linkedNumber(formatNumber(row.previous), row.previousUrl)}</small></div>
        ${sparkline(series)}
        <button type="button" class="button secondary" data-drawer-add="${escapeHtml(row.branch_code)}"${off ? " disabled" : ""}>${added ? "✓" : "+"} ${text("பட்டியல்", "List")}</button></div>
      ${series ? `<details class="years"><summary>${text("ஆண்டு வாரியாக (OC)", "Year by year (OC)")}</summary><table><tr>${[...series.keys()].sort().map((yr) => `<th>${yr}</th>`).join("")}</tr><tr>${[...series.keys()].sort().map((yr) => `<td>${formatNumber(series.get(yr))}</td>`).join("")}</tr></table></details>` : ""}</article>`;
  }).join("");
  $("#drawer-body").innerHTML = `<p class="eyebrow">${text("கல்லூரி குறியீடு", "College code")} ${escapeHtml(college.code)}</p>
    <h2 id="drawer-title">${escapeHtml(college.name)}</h2>
    <p class="muted-copy">📍 ${escapeHtml(firstAddress(college))} · ${escapeHtml(college.district || "—")}${college.autonomous ? ` · ${text("தன்னாட்சி", "Autonomous")}` : ""}</p>
    ${notListed(college.code) ? `<div class="callout warning-callout"><span class="callout-icon">!</span><span>${notListedText()}</span></div>` : ""}
    ${similar.length ? `<p class="muted-copy"><b>${text("இவை வேறு கல்லூரிகள்:", "Not to be confused with:")}</b></p><div class="chips">${similar.map((item) => `<button type="button" class="chip" data-open="${escapeHtml(item.code)}">${escapeHtml(item.code)} · ${escapeHtml(item.name.slice(0, 34))}</button>`).join("")}</div>` : ""}
    <p class="muted-copy">${rows.length} ${text("கிளைகள்", "branches")} · ${categoryLabel(state.category)} · ${text("கோடு: OC cutoff போக்கு", "Line: OC cutoff trend")}</p>${branches}`;
}
function openDrawer(code) {
  const college = collegesWithData().find((item) => item.code === code);
  if (!college) return;
  if ($("#drawer").hidden) drawerOpener = document.activeElement;
  drawerCollege = college;
  renderDrawer();
  $("#drawer").hidden = false;
  document.body.style.overflow = "hidden";
  $(".drawer").scrollTop = 0;
  $("#drawer-close").focus();
}
function closeDrawer() {
  $("#drawer").hidden = true;
  document.body.style.overflow = "";
  drawerCollege = null;
  drawerOpener?.focus();
}

/* Many "Chennai" colleges sit in the neighbouring districts, so offer those too. */
const NEARBY = { Chennai: ["Chengalpattu", "Kancheepuram", "Thiruvallur"] };
function renderDistrictNote(district) {
  $("#district-note").hidden = !district;
  if (!district) return;
  $("#district-note").innerHTML = `<span>${text(`${escapeHtml(district)} மாவட்டக் கல்லூரிகள் மட்டும்.`, `Showing colleges in ${escapeHtml(district)} district only.`)}</span>
    ${(NEARBY[district] || []).map((name) => `<button type="button" class="chip" data-district="${name}">+ ${name}</button>`).join("")}`;
}

function renderTiles(counts) {
  const tiles = [["Safe", "+2 மேல்", "+2 or more"], ["Target", "−1 முதல் +2", "−1 to +2"], ["Dream", "−5 முதல் −1", "−5 to −1"], ["Unlikely", "−5 கீழ்", "below −5"]];
  $("#chance-tiles").innerHTML = tiles.map(([label, ta, en]) => `<button type="button" class="tile ${label.toLowerCase()}" data-chance-tile="${label}" aria-pressed="${$("#filter-chance").value === label}">
    <b>${(counts[label] || 0).toLocaleString("en-IN")}</b><span>${escapeHtml(chanceLabel(label))}</span><small>${text(ta, en)}</small></button>`).join("");
}

/* app.js calls these after its own renders. */
function onListChange() {
  $("#header-count").textContent = state.list.length;
  renderDrawer();
  save();
}
function onDataReady() {
  restore();
  applyLanguage();
  const colleges = new Set(state.rows.map((row) => row.college_code)).size;
  const branches = new Set(state.rows.map((row) => `${row.college_code}|${row.branch_code}`)).size;
  $("#hero-stats").innerHTML = [[colleges, "கல்லூரிகள்", "colleges"], [branches, "கல்லூரி + கிளை", "college + branch options"], ["2017–26", "cutoff போக்கு", "cutoff trends"]]
    .map(([n, ta, en]) => `<li><b>${n.toLocaleString("en-IN")}</b><span data-ta="${ta}" data-en="${en}">${text(ta, en)}</span></li>`).join("");
  renderNamesakes();
  renderMyList();
  if (state.score != null) { $("#results-section").hidden = false; updateResults(); }
}

document.addEventListener("click", (event) => {
  const open = event.target.closest("[data-open]");
  const group = event.target.closest("[data-group]");
  const tile = event.target.closest("[data-chance-tile]");
  const add = event.target.closest("[data-drawer-add]");
  const near = event.target.closest("[data-district]");
  if (near) { $("#search-input").value = near.dataset.district; state.visibleCount = 48; updateResults(); }
  if (open) openDrawer(open.dataset.open);
  if (group) { namesake = Number(group.dataset.group); renderNamesakes(); }
  if (tile) {
    $("#filter-chance").value = $("#filter-chance").value === tile.dataset.chanceTile ? "" : tile.dataset.chanceTile;
    state.visibleCount = 48;
    updateResults();
  }
  if (add && !add.disabled) requestAdd(state.rows.find((row) => row.college_code === drawerCollege.code
    && row.branch_code === add.dataset.drawerAdd && row.category === state.category));
});
document.addEventListener("pointerover", (event) => {
  const read = event.target.dataset?.read;
  if (read) event.target.closest("div").querySelector(".spark-read").textContent = read;
});
$("#lookup-input").addEventListener("input", renderLookup);
$("#drawer-close").addEventListener("click", closeDrawer);
$("#drawer").addEventListener("click", (event) => { if (event.target.id === "drawer") closeDrawer(); });
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!$("#confirm-dialog").hidden) $("#confirm-cancel").click();
  else if (!$("#drawer").hidden) closeDrawer();
});
$("#header-list").addEventListener("click", () => openList());
$("#language-toggle").addEventListener("click", () => { applyLanguage(); renderNamesakes(); renderLookup(); renderMyList(); });
$("#category-select").addEventListener("change", () => { renderNamesakes(); renderLookup(); save(); });
