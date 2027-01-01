const USER = "adimixr";
const LINKEDIN = "https://www.linkedin.com/in/aditya-kumar-034886381/"; // full profile URL; the LinkedIn links stay hidden while this is empty
const FILTERS = [["all", "All"], ["ai-ml", "AI/ML"], ["systems", "Systems"], ["full-stack", "Full-Stack"]];
const ROLES = ["AI/ML engineer", "Full-stack builder", "Systems programmer", "Aiming for GSoC 2027"];
const CACHE = "github-live-v1";
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const $ = (selector, root = document) => root.querySelector(selector);
const labelOf = (category) => FILTERS.find(([id]) => id === category)[1];

// Text always goes in as text nodes, so nothing from the API can become markup.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== "list") node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

const response = await fetch("projects.json").catch(() => null);
if (!response?.ok) {
  $("#grid").append(el("p", {}, "Projects couldn't be loaded. Reload the page, or see them on ", el("a", { href: `https://github.com/${USER}` }, "GitHub"), "."));
  throw new Error("projects.json could not be loaded");
}
const { projects, skills } = await response.json();
const technologies = new Set(projects.flatMap(({ stack }) => stack.map((item) => item.toLowerCase())));
const state = { filter: "all", query: "", live: {} };

/* Projects */

function ago(date) {
  const days = Math.round((new Date(date) - Date.now()) / 864e5);
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (days > -31) return format.format(Math.min(days, 0), "day");
  if (days > -365) return format.format(Math.round(days / 30.4), "month");
  return format.format(Math.round(days / 365), "year");
}

function facts(project) {
  if (!project.repo) return null;
  const data = { ...project.snapshot, ...state.live[project.repo] };
  const total = Object.values(data.languages).reduce((sum, bytes) => sum + bytes, 0) || 1;
  const shares = Object.entries(data.languages).sort((a, b) => b[1] - a[1]).map(([name, bytes]) => [name, (bytes / total) * 100]);
  const parts = [`Updated ${ago(data.pushed)}`];
  if (data.release) parts.push(`Release ${data.release}`);
  if (data.stars) parts.push(`${data.stars} ${data.stars === 1 ? "star" : "stars"}`);
  return el("div", { className: "facts" },
    el("div", { className: "langs", role: "img", "aria-label": `Languages: ${shares.map(([name, share]) => `${name} ${share < 1 ? "under 1" : Math.round(share)}%`).join(", ")}` },
      ...shares.map(([name, share]) => el("i", { title: name, style: `flex:${share}` }))),
    parts.join(", "));
}

function card(project) {
  const [main] = project.categories;
  return el("article", { className: `card ${main}`, id: `card-${project.id}`, style: `view-transition-name:card-${project.id}` },
    el("p", { className: "kind" }, el("b", {}, labelOf(main)), el("span", {}, project.status)),
    el("h3", {}, project.title),
    el("p", { className: "tagline" }, project.tagline),
    el("p", { className: "summary" }, project.summary),
    el("ul", { className: "tags", "aria-label": "Built with" }, ...project.stack.map((item) => el("li", {}, item))),
    facts(project),
    el("p", { className: "card-actions" },
      el("button", { type: "button", "aria-label": `See how it works: ${project.title}`, onclick: () => { location.hash = `project/${project.id}`; } }, "See how it works"),
      project.repo ? el("a", { href: `https://github.com/${USER}/${project.repo}`, "aria-label": `Code on GitHub: ${project.title}` }, "Code on GitHub") : null));
}

function matches(project) {
  if (state.filter !== "all" && !project.categories.includes(state.filter)) return false;
  const query = state.query.toLowerCase();
  // A known technology means exactly that one, so "Go" doesn't find "Google".
  if (technologies.has(query)) return project.stack.some((item) => item.toLowerCase() === query);
  const words = [project.title, project.tagline, project.summary, ...project.stack].join(" ").toLowerCase().split(/[^a-z0-9]+/);
  return query.split(/[^a-z0-9]+/).every((part) => words.some((word) => word.startsWith(part)));
}

function renderProjects(animate = true) {
  const update = () => {
    const shown = projects.filter(matches);
    $("#grid").replaceChildren(...shown.map(card));
    $("#empty").hidden = shown.length > 0;
    $("#count").textContent = `${shown.length} ${shown.length === 1 ? "project" : "projects"} shown`;
    for (const button of $("#filters").children) button.setAttribute("aria-pressed", button.dataset.filter === state.filter);
    for (const button of document.querySelectorAll("#skill-groups button")) button.setAttribute("aria-pressed", button.textContent === state.query);
  };
  if (animate && document.startViewTransition && !calm.matches) document.startViewTransition(update);
  else update();
}

function show({ filter = "all", query = "", scroll = false }) {
  Object.assign(state, { filter, query });
  $("#search").value = query;
  renderProjects();
  if (scroll) $("#work").scrollIntoView();
}

$("#filters").append(...FILTERS.map(([id, label]) => el("button", {
  type: "button", "data-filter": id,
  onclick: () => {
    history.replaceState(null, "", id === "all" ? "#work" : `#${id}`);
    show({ filter: id, query: state.query });
  },
}, label)));
$("#search").addEventListener("input", (event) => { state.query = event.target.value.trim(); renderProjects(false); });
$("#reset").addEventListener("click", () => { history.replaceState(null, "", "#work"); show({}); $("#search").focus(); });

/* Skills */

$("#skill-groups").append(...skills.map(({ group, items }) => el("div", {},
  el("h3", {}, group),
  el("div", {}, ...items.map((item) => el("button", {
    type: "button", "aria-pressed": "false",
    onclick: () => { history.replaceState(null, "", "#work"); show({ query: item, scroll: true }); $("#work").focus({ preventScroll: true }); },
  }, item))))));

/* Walkthrough dialog */

const detail = $("#detail");
let moveStep = () => {};

function openProject(project) {
  let index = 0;
  const title = el("h3");
  const text = el("p");
  const steps = project.steps.map((step, i) => el("li", {}, el("button", { type: "button", onclick: () => go(i) }, step.name)));
  const back = el("button", { type: "button", className: "button", onclick: () => go(index - 1) }, "Back");
  const next = el("button", { type: "button", className: "button primary", onclick: () => go(index + 1) }, "Next step");

  function go(target) {
    index = Math.max(0, Math.min(target, steps.length - 1));
    steps.forEach((item, i) => {
      item.className = i < index ? "done" : i === index ? "now" : "";
      if (i === index) item.firstChild.setAttribute("aria-current", "step");
      else item.firstChild.removeAttribute("aria-current");
    });
    title.textContent = project.steps[index].title;
    text.textContent = project.steps[index].detail;
    const focused = document.activeElement;
    back.disabled = index === 0;
    next.disabled = index === steps.length - 1;
    if (focused === next && next.disabled) back.focus();
    if (focused === back && back.disabled) next.focus();
  }

  moveStep = (by) => go(index + by);
  detail.className = project.categories[0];
  detail.replaceChildren(el("div", {},
    el("div", { className: "detail-head" },
      el("h2", { id: "detail-title" }, project.title),
      el("button", { type: "button", className: "button", onclick: () => detail.close() }, "Close")),
    el("p", { className: "summary" }, project.summary),
    el("ol", { className: "stepper" }, ...steps),
    el("div", { className: "step", "aria-live": "polite" }, title, text),
    el("div", { className: "detail-foot" },
      project.repo ? el("a", { href: `https://github.com/${USER}/${project.repo}` }, "Code on GitHub") : el("span", { className: "facts" }, project.status),
      el("div", {}, back, next))));
  go(0);
  if (!detail.open) detail.showModal();
  next.focus();
}

detail.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight") moveStep(1);
  if (event.key === "ArrowLeft") moveStep(-1);
});
detail.addEventListener("close", () => {
  const id = location.hash.split("/")[1];
  if (!location.hash.startsWith("#project/")) return;
  history.replaceState(null, "", state.filter === "all" ? "#work" : `#${state.filter}`);
  $(`#card-${CSS.escape(id)} button`)?.focus();
});
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
}

/* Hero: the same steps, playing by themselves until someone takes over */

const trace = $("#trace");
let traceProject = projects[0];
let traceStep = 0;
let playing = !calm.matches;

function renderTrace() {
  trace.className = `trace ${traceProject.categories[0]}`;
  for (const button of tabs.children) button.setAttribute("aria-pressed", button.dataset.id === traceProject.id);
  route.replaceChildren(...traceProject.steps.map((step, i) => el("li", {},
    el("button", { type: "button", onclick: () => { playing = false; traceStep = i; markTrace(); } }, step.name),
    el("p", { className: "note" }, step.title))));
  markTrace();
}
function markTrace() {
  [...route.children].forEach((item, i) => {
    item.className = i < traceStep ? "done" : i === traceStep ? "now" : "";
    if (i === traceStep) item.firstChild.setAttribute("aria-current", "step");
    else item.firstChild.removeAttribute("aria-current");
  });
}
const tabs = el("div", { className: "trace-tabs" }, ...projects.map((project) => el("button", {
  type: "button", "data-id": project.id, className: project.categories[0],
  onclick: () => { playing = false; traceProject = project; traceStep = 0; renderTrace(); },
}, project.title)));
const route = el("ol", { className: "route" });
trace.append(tabs, route, el("button", { type: "button", className: "link", onclick: () => { location.hash = `project/${traceProject.id}`; } }, "Walk through it"));
renderTrace();

setInterval(() => {
  if (!playing || document.hidden || trace.matches(":hover, :focus-within") || $("dialog[open]")) return;
  traceStep += 1;
  if (traceStep < traceProject.steps.length) return markTrace();
  traceStep = 0;
  traceProject = projects[(projects.indexOf(traceProject) + 1) % projects.length];
  renderTrace();
}, 2400);

if (!calm.matches) {
  let role = 0;
  setInterval(() => {
    if (document.hidden) return;
    $("#role").classList.add("out");
    setTimeout(() => {
      role = (role + 1) % ROLES.length;
      $("#role").textContent = ROLES[role];
      $("#role").classList.remove("out");
    }, 260);
  }, 3200);
}

/* Command palette */

const palette = $("#palette");
const paletteInput = $("#palette-input");
const commands = [
  ...projects.map((project) => ({ name: project.title, kind: "Project", run: () => { location.hash = `project/${project.id}`; } })),
  ...FILTERS.map(([id, label]) => ({ name: `${label} projects`, kind: "Filter", run: () => { history.replaceState(null, "", id === "all" ? "#work" : `#${id}`); show({ filter: id, scroll: true }); } })),
  { name: "Skills", kind: "Section", run: () => $("#skills").scrollIntoView() },
  { name: "GitHub", kind: "Link", run: () => { location.href = `https://github.com/${USER}`; } },
  ...(LINKEDIN ? [{ name: "LinkedIn", kind: "Link", run: () => { location.href = LINKEDIN; } }] : []),
  { name: "Email Aditya", kind: "Link", run: () => { location.href = "mailto:adityakumarpers@gmail.com"; } },
];
let results = [];
let selected = 0;

function renderPalette() {
  const query = paletteInput.value.trim().toLowerCase();
  results = commands.filter(({ name, kind }) => `${name} ${kind}`.toLowerCase().includes(query));
  selected = Math.max(0, Math.min(selected, results.length - 1));
  $("#palette-list").replaceChildren(...results.map((command, i) => el("li", {
    role: "option", id: `option-${i}`, "aria-selected": String(i === selected), onclick: () => run(command),
  }, command.name, el("span", {}, command.kind))));
  if (!results.length) $("#palette-list").append(el("li", { role: "option", "aria-disabled": "true", "aria-selected": "false" }, "Nothing found"));
  if (results.length) paletteInput.setAttribute("aria-activedescendant", `option-${selected}`);
  else paletteInput.removeAttribute("aria-activedescendant");
  $("#palette-list [aria-selected=true]")?.scrollIntoView({ block: "nearest" });
}
function run(command) { palette.close(); command.run(); }
function openPalette() {
  if (detail.open) detail.close();
  paletteInput.value = "";
  selected = 0;
  palette.showModal();
  renderPalette();
}
paletteInput.addEventListener("input", () => { selected = 0; renderPalette(); });
paletteInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (results.length) selected = (selected + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length;
    renderPalette();
  }
  if (event.key === "Enter" && results[selected]) { event.preventDefault(); run(results[selected]); }
});
$("#open-palette").addEventListener("click", openPalette);
addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (palette.open) palette.close(); else openPalette();
  }
});
if (/Mac|iPhone|iPad/.test(navigator.platform)) $("#palette-key").textContent = "⌘ K";

/* Shareable links: #ai-ml, #systems, #full-stack, #project/<id> */

function followHash() {
  const hash = location.hash.slice(1);
  if (hash.startsWith("project/")) {
    const project = projects.find(({ id }) => id === hash.slice(8));
    if (project) openProject(project);
    return;
  }
  if (detail.open) detail.close();
  if (FILTERS.some(([id]) => id === hash)) show({ filter: hash, scroll: true });
}
addEventListener("hashchange", followHash);

if (LINKEDIN) for (const link of document.querySelectorAll("[data-linkedin]")) { link.href = LINKEDIN; link.hidden = false; }

renderProjects(false);
followHash();

/* Live numbers from GitHub, cached for the visit; saved numbers stay if this fails */

async function github(path) {
  const reply = await fetch(`https://api.github.com/${path}`, { signal: AbortSignal.timeout(8000) });
  if (!reply.ok) throw new Error(`GitHub replied ${reply.status}`);
  return reply.json();
}

async function loadLive() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CACHE));
    if (saved && Date.now() - saved.time < 6e5) return saved.data;
  } catch { /* storage is blocked or damaged: fetch again */ }
  const names = projects.filter(({ repo }) => repo).map(({ repo }) => repo);
  const repos = await github(`users/${USER}/repos?per_page=100`);
  const data = {};
  await Promise.all(names.map(async (name) => {
    const repo = repos.find((item) => item.name === name);
    if (!repo) return;
    const [languages, releases] = await Promise.all([github(`repos/${USER}/${name}/languages`), github(`repos/${USER}/${name}/releases?per_page=1`)]);
    data[name] = { pushed: repo.pushed_at, stars: repo.stargazers_count, languages, release: releases[0]?.tag_name };
  }));
  try { sessionStorage.setItem(CACHE, JSON.stringify({ time: Date.now(), data })); } catch { /* not essential */ }
  return data;
}

try {
  state.live = await loadLive();
  renderProjects(false);
  $("#live").textContent = "Repository details are live from GitHub.";
} catch {
  $("#live").textContent = "GitHub can't be reached, so repository details are from an earlier check.";
}
