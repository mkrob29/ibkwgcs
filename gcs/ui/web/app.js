// IBKW Game Center Studio: the page. Everything comes from the local server (/api/...), which runs
// the same code as the `gcs` command line.
{
let G = null;                       // /api/state
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const bi = n => `<i class="bi bi-${n}"></i>`;
const ICON = { done: "check-circle-fill", stale: "arrow-repeat", ready: "play-circle", manual: "pencil", waiting: "circle", off: "dash-circle", running: "gear-wide-connected" };
const WORD = { done: "Done", stale: "Out of date", ready: "Ready", manual: "To do", waiting: "Waiting", off: "Off", running: "Running" };
const stIcon = s => `<i class="bi bi-${ICON[s] || "circle"} s ${s}" title="${WORD[s] || s}"></i>`;
const TIME = { detect: "2.6 h", colors: "15 min", clock: "15 min", crops: "1.5 h", identify: "15 min", review_clips: "20 min", ball_detect: "4.4 h", undistort: "1.5 h", viewcopy: "20 min", merge: "5 min", board_area: "1 min", track: "3 min" };
const FILE = { original: "Camera original", video: "Game video", view: "Viewing copy", crops: "Player crops", crops_index: "Crop index", thumbs: "Thumbnails", review_clips: "Review clips", board: "Scoreboard cache", crop: "Black-free frame", board_area: "Scoreboard area", rink: "Rink corners", periods: "Play periods", lineup: "Lineup", flash: "Floorballflash data", rink_precise: "Precise rink", clock: "Game clock", labels: "Labels", review: "ID check", shots: "Shot tags", players: "Player positions", reel: "Highlight clips", portrait: "Vertical framing", clip_list: "Clips", clipset: "Clips", lowcopy: "Low copy", lowcopy_geom: "Low copy" };
const FORMATS = [["16:9", "16:9"], ["9:16", "9:16"], ["1:1", "1:1"], ["4:5", "4:5"]];   // 0.5.0: every clip in every format
const exp = `<span class="tag x">experimental</span>`;

let cur = localStorage.getItem("gcs.game." + activeTeam);
const game = () => G.games.find(g => g.id === cur) || G.games[0];
const ui = { lensQ: "", nper: null, opts: {} };

let toastT;
function toast(t, bad) { const e = $("toast"); e.textContent = t; e.style.borderColor = bad ? "var(--bad)" : ""; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), bad ? 6000 : 2500); }

window.toast = toast;

async function api(path, body) {
  const r = await fetch("/api/" + path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({ error: r.statusText }));
  if (!r.ok || d.error) throw new Error(d.error || r.statusText);
  return d;
}
const call = async (path, body, ok) => { try { const d = await api(path, body); if (ok) toast(ok); return d; } catch (e) { toast(e.message, true); return null; } };
async function load() {
  G = await api("state?team=" + activeTeam); if (!G.games.find(g => g.id === cur)) cur = G.games[0]?.id; render();
}
async function pick(kind, title, def) { const d = await call("pick", { kind, title, default: def || "" }); return d?.path || (kind === "files" ? [] : ""); }
const setGame = (changes, ok = "Saved") => call("settings", { game: game().id, changes }, ok).then(d => d && load());

// ------------------------------------------------------------ jobs (top bar + polling)
let lastRunning = new Set();
async function poll() {
  try {
    const s = await api("state?light=1");
    G.jobs = s.jobs;
    const run = new Set(s.jobs.filter(j => j.status === "running").map(j => j.id));
    const finished = [...lastRunning].filter(id => !run.has(id));
    lastRunning = run;
    jobBar();
    if (finished.length) { const j = s.jobs.find(x => x.id === finished[0]); toast(`${j.title}: ${j.status}`, j.status !== "done"); await load(); }
    else if ((location.hash.startsWith("#job") || document.querySelector("[data-live]"))) liveLogs();
  } catch (e) { /* server restarting */ }
}
setInterval(poll, 2000);
function jobBar() {
  const j = G.jobs.find(x => x.status === "running");
  const a = $("job");
  if (!j) { a.style.display = "none"; return; }
  a.style.display = "flex"; a.href = `#job/${j.id}`;
  const pct = j.overall ?? j.pct;
  a.innerHTML = `${bi("gear-wide-connected")}<span>${esc(j.title)}${j.step ? " · " + esc(G.steps?.[j.step]?.title || j.step) : ""}</span><span class="bar"><i style="width:${pct ?? 5}%"></i></span>${pct != null ? Math.round(pct) + " %" : ""}`;
}
async function liveLogs() {
  for (const el of document.querySelectorAll("[data-live]")) {
    const j = await api("job?id=" + el.dataset.live).catch(() => null);
    if (!j) continue;
    el.textContent = j.log.join("\n"); el.scrollTop = el.scrollHeight;
    const st = document.querySelector(`[data-jobst="${j.id}"]`); if (st) st.textContent = `${j.status}${j.overall != null ? " · " + Math.round(j.overall) + " %" : ""}`;
  }
}
function jobPane(gid) {
  const js = G.jobs.filter(j => j.game === gid).slice(0, 1);
  return js.map(j => `<div class="pane"><div class="phead">${bi(j.status === "running" ? "gear-wide-connected" : j.status === "done" ? "check-circle" : "exclamation-triangle")}<h1 style="font-size:20px">${esc(j.title)}</h1><span class="muted small" data-jobst="${j.id}">${j.status}</span><span class="spacer"></span>
    ${j.status === "running" ? `<button class="btn sm" data-stop="${j.id}">${bi("stop-fill")}Stop</button>` : ""}</div><div class="log" data-live="${j.id}">${esc(j.log.join("\n"))}</div></div>`).join("");
}
function jobPage(id) {
  const j = G.jobs.find(x => String(x.id) === id) || G.jobs[0];
  if (!j) return `<div class="pane"><h1>Nothing has run yet</h1></div>`;
  setTimeout(liveLogs);
  return `<div class="pane"><div class="phead">${bi("terminal")}<h1>${esc(j.title)}</h1><span class="muted" data-jobst="${j.id}">${j.status}</span><span class="spacer"></span>${j.status === "running" ? `<button class="btn" data-stop="${j.id}">${bi("stop-fill")}Stop</button>` : ""}</div>
    <div class="log" data-live="${j.id}" style="max-height:70vh">${esc(j.log.join("\n"))}</div></div>`;
}

// ------------------------------------------------------------ status helpers
function toolStatus(t, g) {
  if (t.kind === "data") return null;
  const st = t.steps.map(s => g.status[s]?.status).filter(s => s && s !== "off");
  if (!st.length) return "off";
  for (const s of ["running", "stale", "manual", "ready"]) if (st.includes(s)) return s;
  return st.every(s => s === "done") ? "done" : "waiting";
}
const exportMissing = (x, g) => x.needs.filter(k => !g.have[k]).concat(x.prepare_file && !g.have[x.prepare_file] ? [x.prepare_file] : []);
const sideList = (items, on) => `<div class="list">${items.map(([id, icon, title, extra, href]) => id === "__h" ? `<div class="gh">${title}</div>`
  : `<a href="${href}" class="${id === on ? "on" : ""}">${bi(icon)}<span>${esc(title)}</span>${extra || ""}</a>`).join("")}</div>`;
const sw = (label, on, attrs = "") => `<span class="switch ${on ? "on" : ""}" ${attrs}><i></i>${label}</span>`;
const seg = (name, opts, val) => `<span class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button data-v="${esc(v)}" class="${String(v) === String(val) ? "on" : ""}">${l}</button>`).join("")}</span>`;

// ------------------------------------------------------------ top bar
function topbar(route) {
  const g = game();
  $("top").classList.toggle("no-game", !g);
  if (!g) {
    $("menu").classList.remove("on");
    $("menu").replaceChildren();
    return;
  }
  const [us, them] = (g.score || "–:–").split(":");
  $("gamebtn").innerHTML = `<span class="chip" style="background:${esc(g.opponent.color)}"></span><b>${esc(g.opponent.short)}</b> <span>${us}:${them}</span> <span class="muted small">${esc(g.date || "")}</span> ${bi("chevron-down")}`;
  for (const a of document.querySelectorAll("#top nav a")) a.classList.toggle("on", route === a.dataset.n);
  $("menu").innerHTML = G.games.map(x => `<a href="#" data-g="${esc(x.id)}" class="${x.id === cur ? "on" : ""}"><span class="chip" style="background:${esc(x.opponent.color)}"></span>
    <span><b>${esc(x.title || x.id)}</b><small>${esc(x.folder)}</small></span><span class="muted small">${esc(x.date || "")}</span></a>`).join("") +
    `<hr><a class="act" href="#new">${bi("plus-lg")}<span>New game</span></a>
     <a class="act" href="#" data-act="add">${bi("folder2-open")}<span>Open game folder…</span></a>
     <a class="act" href="#" data-act="openzip">${bi("file-earmark-zip")}<span>Open exported game…</span></a>`;
  jobBar();
}
$("gamebtn").onclick = () => { const m = $("menu"), r = $("gamebtn").getBoundingClientRect(); m.style.left = r.left + "px"; m.classList.toggle("on"); };
$("menu").onclick = async e => {
  const a = e.target.closest("[data-g]");
  if (a) { e.preventDefault(); cur = a.dataset.g; localStorage.setItem("gcs.game." + activeTeam, cur); ui.nper = null; $("menu").classList.remove("on"); render(); return; }
};

// The game menu and empty workspace use the same local import flow.
async function openGame(archive) {
  const source = archive ? await pick("file", "Choose an exported game (.zip)") : null;
  if (archive && !source) return;
  const folder = await pick("folder", archive ? "Where should the game folder go?" : "Choose a game folder");
  if (!folder) return;
  const result = await call(archive ? "folder_open" : "add", {team: activeTeam, folder, source}, "Game opened");
  if (!result) return;
  cur = result.game;
  localStorage.setItem("gcs.game." + activeTeam, cur);
  await load();
}

// ------------------------------------------------------------ tools
function tools(id) {
  const g = game();
  const t = G.tools.find(x => x.id === id) || G.tools.find(x => x.id === "overnight");
  const items = [];
  for (const [gid, gt] of G.tool_groups) {
    items.push(["__h", "", gt]);
    for (const x of G.tools.filter(x => x.group === gid)) { const s = toolStatus(x, g); items.push([x.id, x.icon, x.title, s ? stIcon(s) : "", `#tools/${x.id}`]); }
  }
  return `<div class="split">${sideList(items, t.id)}<div>${toolPane(t, g)}${t.kind === "run" ? jobPane(g.id) : ""}</div></div>`;
}
function stepItems(ids, g, showTime = true) {
  return `<div class="items">${ids.map(s => {
    const st = g.status[s] || { status: "waiting" }, S = G.steps[s];
    const why = st.missing?.length ? "needs " + st.missing.map(k => FILE[k] || k).join(", ") : st.stale_by?.length ? "changed since: " + st.stale_by.map(k => FILE[k] || k).join(", ") : st.reason || "";
    return `<div class="item">${stIcon(st.status)}<div>${esc(S.title)}${why ? `<div class="m">${esc(why)}</div>` : ""}</div><span class="muted small">${showTime && TIME[s] ? TIME[s] : ""}</span></div>`;
  }).join("")}</div>`;
}
function toolPane(t, g) {
  const head = (btns = "") => `<div class="phead">${bi(t.icon)}<h1>${esc(t.title)}</h1><span class="spacer"></span>${btns}</div>`;
  const busy = G.jobs.some(j => j.status === "running" && j.game === g.id);
  const runBtn = (label = "Run") => {
    const n = t.steps.filter(s => ["ready", "stale"].includes(g.status[s]?.status)).length;
    return `<button class="btn primary" data-run="${t.id}" ${(n || ui.rerun) && !busy ? "" : "disabled"}>${bi("play-fill")}${label}</button>`;
  };
  const rerun = `<div class="row" style="margin-top:14px">${sw("Rerun done steps", ui.rerun, 'data-ui="rerun"')}</div>`;
  const lensP = G.lenses.find(p => p.id === g.camera);
  switch (t.id) {
    case "prepare_video": {
      const u = g.undistort || {};
      return `<div class="pane">${head(runBtn())}
        <h2>Camera files</h2><div class="items">${(g.sources || []).map(f => `<div class="item">${bi("film")}<div class="small">${esc(f)}</div><span></span></div>`).join("") || `<div class="muted small">${g.have.original ? "Original: " + esc(g.media.original) : "None chosen yet"}</div>`}</div>
        <div class="row" style="margin-top:8px"><button class="btn sm" data-act="sources">${bi("camera-video")}Choose camera files…</button><button class="btn sm ghost" data-act="linkvideo">${bi("link-45deg")}Use an existing game video…</button></div>
        <h2>Camera</h2><div class="row"><span>${esc(lensP?.label || g.camera)}</span>${lensP?.source === "verified" ? '<span class="tag v">verified</span>' : ""}<span class="spacer"></span><a class="btn sm ghost" href="#settings/camera">Change</a></div>
        <h2>Game video</h2><div class="form"><label class="f">Frame rate<select data-set="fps">${[["", "as the camera"], [25, "25 fps"], [30, "30 fps"], [50, "50 fps"]].map(([v, l]) => `<option value="${v}" ${String(g.fps ?? "") === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="f">Zoom (1 = whole view)<input type="number" step="0.01" data-set="undistort.zoom" value="${u.zoom ?? 1}"></label>
          <label class="f">Rotation (degrees)<input type="number" step="0.1" data-set="undistort.rotate_deg" value="${u.rotate_deg ?? 0}"></label></div>
        <h2>Steps</h2>${stepItems(t.steps, g)}${rerun}</div>`;
    }
    case "flash": {
      const sides = ui.sides?.[g.id];
      if (g.have.flash_sides && ui.sides?.[g.id] === undefined) { (ui.sides ||= {})[g.id] = null; api(`tool/flash_side?game=${encodeURIComponent(g.id)}`).then(d => { ui.sides[g.id] = d; render(); }).catch(() => {}); }
      const ask = sides?.sides && (!g.have.flash || sides.sides.game_id !== g.flash_game_id || !g.flash_us) && g.flash_game_id;
      const side = ask ? `<div class="pane"><div class="phead">${bi("question-circle")}<h1 style="font-size:20px">Which team is yours?</h1></div>
          <p class="muted small">Neither team of Floorballflash game ${esc(sides.sides.game_id)} has your team's name. Choose your side: it is saved for this game, and the team name for the next games on this computer.</p>
          <div class="row"><button class="btn" data-flashside="home">${bi("house")}${esc(sides.sides.home)} (home)</button><button class="btn" data-flashside="away">${bi("bus-front")}${esc(sides.sides.away)} (away)</button></div></div>` : "";
      const manualNote = g.have.flash && !g.flash_game_id ? `<div class="row">${stIcon("done")}<span class="muted small">Match record entered by hand</span></div>` : "";
      return `${side}<div class="pane">${head(runBtn("Fetch"))}
        <h2>From Floorballflash</h2><div class="form"><label class="f">Floorballflash game id<input type="number" data-set="flash_game_id" value="${esc(g.flash_game_id || "")}"></label>
        ${g.flash_us ? `<label class="f">Your side<span class="seg">${["home", "away"].map(v => `<button data-setv="flash_us" data-v="${v}" class="${g.flash_us === v ? "on" : ""}">${v === "home" ? "Home" : "Away"}</button>`).join("")}</span></label>` : ""}</div>
        <h2>Steps</h2>${stepItems(t.steps, g)}${rerun}</div>
        <div class="pane"><div class="phead">${bi("keyboard")}<h1 style="font-size:20px">Without Floorballflash</h1><span class="spacer"></span><a class="btn sm" href="#open/manual">${bi("pencil")}${g.have.flash && !g.flash_game_id ? "Edit the match record" : "Enter the match record by hand"}</a></div>
        <p class="muted small">Teams, date, venue, periods, final score, goals, penalties and both rosters. Everything that uses Floorballflash data (scoreboard, scorers, power plays, rosters, lower thirds, Game Center, graphics) works the same with it.</p>${manualNote}</div>
        ${g.have.flash && g.flash_game_id ? `<div class="pane"><div class="phead">${bi("pencil-square")}<h1 style="font-size:20px">Correct the match record</h1><span class="spacer"></span><a class="btn sm" href="#open/flash_edit">${bi("pencil")}Edit goals and penalties</a></div><p class="muted small">Missing assists, wrong scorers or penalties: changes are kept when the data is fetched again.</p></div>` : ""}`
    }
    case "scoreboard":
      return `<div class="pane">${head(runBtn())}
        <h2>Scoreboard area</h2><div class="row">${stIcon(g.have.board_area ? "done" : "ready")}<span>${g.have.board_area ? "Known" : "Found automatically during the run"}</span><span class="muted small">marked by hand only when it can't be found</span><span class="spacer"></span><a class="btn sm" href="#open/board">${bi("bounding-box")}Mark</a></div>
        <h2>Steps</h2>${stepItems(t.steps, g)}${rerun}</div>`;
    case "overnight": case "tracking": case "identify": case "ball": case "stats": case "altcam": case "color_groups": {   // #41: altcam is a run tool
      const extra = t.id === "color_groups" && g.have.color_groups ? `<h2>Names</h2><div class="row">${stIcon(g.color_named ? "done" : "manual")}<span class="muted small">${g.color_named ? "Named: the overnight run uses these groups" : "Please name the groups before the overnight run"}</span><span class="spacer"></span><a class="btn sm ${g.color_named ? "ghost" : "primary"}" href="#open/color_groups">Name the groups</a></div>`
        : t.id === "overnight" && !g.color_named ? `<h2>Color groups</h2><div class="row">${stIcon("manual")}<span class="muted small">Not named yet: name them first (Tools › Color groups), otherwise the run guesses the team names</span><span class="spacer"></span><a class="btn sm ghost" href="#tools/color_groups">Open</a></div>`
        : t.id === "identify" && (g.ids_none || g.ids_missing?.length || g.ids_outdated) ? `<h2>Identification network</h2>${g.ids_none ? `<div class="row">${stIcon("manual")}<span class="small">No identification network on this computer yet: the proposals come only from the number readings (the ID check then works like labeling by hand). After checking this game, train a network in This computer › Networks and the next games get proposals for every player.</span><span class="spacer"></span><a class="btn sm ghost" href="#tools/system">This computer</a></div>` : g.ids_missing?.length ? `<div class="row">${stIcon("manual")}<span class="small">The network does not know <b>#${g.ids_missing.join(", #")}</b> (new players or new numbers). Train it from the clear number readings of this game and the checked games in This computer › Networks${g.have.reads && g.have.pseudo ? "" : " (after the overnight run)"}, then run the identification again.</span><span class="spacer"></span><a class="btn sm primary" href="#tools/system">This computer</a></div>` : ""}
          ${g.ids_outdated ? `<div class="row">${stIcon("manual")}<span class="small">The network was trained after the last identification: run it again (switch on "Rerun done steps", then Run).</span></div>` : ""}${g.ids_none ? "" : `<p class="muted small">Don't apply the ID check before that: applied labels would override the new proposals.</p>`}`
        : t.id === "altcam" ? `${(g.cameras || []).length > 1 ? `<div class="row"><span class="small">Working on <b>${esc((g.cameras.find(c => c.id === (g.alt_active || "alt")) || {}).name || "Camera 2")}</b></span><span class="spacer"></span><span class="seg">${g.cameras.map(c => `<button data-altcam="${esc(c.id)}" class="${c.id === (g.alt_active || "alt") ? "on" : ""}">${esc(c.name)}</button>`).join("")}</span></div>` : ""}<h2>Rink markings</h2><div class="row">${stIcon(g.status.alt_calibrate?.status || "waiting")}<span class="muted small">Refine the camera's lens and position by clicking rink markings</span><span class="spacer"></span><a class="btn sm ghost" href="#open/altcam_calibrate">Open</a></div>` : t.id === "identify" || t.id === "overnight" ? `<h2>Color groups</h2><div class="row">${g.have.team_groups ? stIcon(g.team_check ? "manual" : "done") : stIcon("waiting")}<span class="muted small">${g.have.team_groups ? (g.team_check ? "Please check: not every group could be named" : "Named") : "Named automatically during the run"}</span><span class="spacer"></span><a class="btn sm ghost" href="#open/team_groups" ${g.have.team_groups ? "" : "disabled"}>Check</a></div>` : "";
      return `<div class="pane">${head(runBtn(t.id === "overnight" ? "Start" : "Run"))}${stepItems(t.steps, g)}${rerun}
        ${["overnight", "tracking", "ball"].includes(t.id) ? `<p class="muted small">The computer is kept awake while it runs; the steps continue where they stopped when started again.</p>` : ""}${extra}</div>
        ${t.id === "overnight" ? `<div class="pane"><div class="phead">${bi("clipboard-check")}<h1 style="font-size:20px">Where to look first</h1></div><div id="qrep" class="muted small">Checking…</div></div>` : ""}`;
    }
    case "import":
      return `<div class="pane">${head()}
        <div class="drop">${bi("box-arrow-in-down")}Another copy of this game (an exported .zip or a folder)<div class="row" style="justify-content:center;margin-top:10px"><button class="btn sm" data-act="imp-zip">Choose a .zip…</button><button class="btn sm" data-act="imp-folder">Choose a folder…</button></div></div>
        <div id="impres"></div></div>`;
    case "export_data":
      return `<div class="pane">${head()}
        <div class="kv"><span>Game folder</span><span>${esc(g.folder)}</span><span>Size</span><span>${g.size_mb} MB, without videos</span></div>
        <div class="row" style="margin-top:14px"><span class="spacer"></span><button class="btn primary" data-act="folder-export">${bi("box-arrow-up")}Export…</button></div></div>`;
    case "system": {
      const S = G.system || {};
      return `<div class="pane">${head()}
        <div class="kv">${Object.entries(S).map(([k, v]) => `<span>${esc(k)}</span><span>${esc(typeof v === "object" ? JSON.stringify(v) : v)}</span>`).join("")}</div>
        <h2>Team</h2><a class="btn" href="/?edit=${activeTeam}">Team settings</a>
        <h2>Processing module</h2><div class="row">${stIcon(S.compute_module ? "done" : "waiting")}<span>${S.compute_module ? `Installed${S.device ? " · " + esc(S.device) : ""}` : "Not installed: needed for detection, tracking material, identification and the ball (overnight steps)"}</span><span class="spacer"></span>${G.can_install ? `<button class="btn sm" data-act="installcompute">${bi("download")}${S.compute_module ? "Update" : "Install"}</button>` : ""}</div>
        <h2>Networks</h2><div class="items">${[["detector", "Player detector (YOLO)", "downloaded on first use"], ["ids", "Identification network (our team)", "train it below, or choose a file"], ["ball", "Ball detector", "the default one is downloaded on first use; improve it below"]].map(([k, l, miss]) => { const m = (G.models || {})[k] || {}; return `<div class="item">${stIcon(m.exists ? "done" : "waiting")}<div>${esc(l)}<div class="m">${esc(m.path || "")}${m.exists ? "" : " · " + miss}</div></div><span class="row" style="gap:6px">${m.custom ? `<button class="btn sm ghost" data-model="${k}" data-reset="1">Default</button>` : ""}<button class="btn sm ghost" data-model="${k}">Choose…</button></span></div>`; }).join("")}</div>
        <h2>Train the identification network</h2><p class="muted small">From the ticked games: their checked player IDs, or, in games not checked yet, the clear number readings. Learns every number in their lineups (new players and new numbers included). Starts from the current network, or from a general person network (OSNet) when there is none yet; about 35 minutes on an Apple Silicon Mac. Then run the identification of the games again.</p>
        <div class="items">${G.games.filter(x => ["crops", "crops_index", "lineup"].every(k => x.have[k]) && (x.have.labels_rows || (x.have.reads && x.have.pseudo))).map(x => `<label class="item" style="cursor:pointer"><input type="checkbox" data-traingame="${esc(x.id)}" ${x.have.labels ? "checked" : ""}><div>${esc(x.title || x.id)}<div class="m">${esc(x.date || "")}${x.have.labels ? " · IDs checked" : " · IDs not checked yet"}</div></div><span></span></label>`).join("") || `<div class="muted small">No game has the material yet (overnight run).</div>`}</div>
        <div class="row" style="margin-top:8px">${sw("Start from scratch (OSNet)", !!ui.trainFresh, 'data-act="trainfresh"')}<span class="spacer"></span><button class="btn sm" data-act="trainids" ${S.compute_module ? "" : "disabled"}>${bi("cpu")}Train</button></div>
        ${ballTrain(S)}
        ${jobPane("")}
        <h2>Videos and caches on this computer</h2><div class="path"><input type="text" value="${esc(G.media_dir)}" readonly><button class="btn" data-act="mediadir">Choose…</button></div>
        <h2>Version</h2><div class="row"><span>${esc(G.version)}</span><span class="spacer"></span>${window.pywebview ? "" : `<button class="btn sm ghost" data-act="quitapp">${bi("power")}Quit the Studio</button>`}</div></div>`;
    }
    default: {   // check tools
      const st = toolStatus(t, g);
      const miss = (g.status[t.steps[0]]?.missing || []).map(k => FILE[k] || k);
      const open = `<a class="btn primary" href="#open/${t.id}" ${st === "waiting" ? "disabled" : ""}>${bi("box-arrow-up-right")}Open</a>`;
      return `<div class="pane">${head(open)}
        <div class="row">${stIcon(st)}<span>${WORD[st]}</span>${miss.length ? `<span class="muted small">needs ${esc(miss.join(", "))}</span>` : ""}</div>
        ${t.id === "shots" && g.alt?.use_for_shots ? `<p class="muted small">Opens on the extra camera's straightened view (Game settings › Extra cameras).</p>` : ""}
        ${t.after.length ? `<h2>When done</h2>${stepItems(t.after, g, false)}<div class="row" style="margin-top:10px"><span class="spacer"></span><button class="btn" data-runsteps="${t.after.join(",")}" ${t.after.every(s => ["ready", "stale"].includes(g.status[s]?.status)) ? "" : "disabled"}>${bi("play-fill")}Apply</button></div>` : ""}</div>`;
    }
  }
}

function ballTrain(S) {   // 0.7.0: ball detector for your hall (labels per game, training, comparison)
  const B = G.ball_train || { labels: {}, reports: [] }, L = B.labels || {};
  const can = G.games.filter(x => x.have.video && x.have.rink && (x.have.clock || x.have.periods));
  const n = can.filter(x => L[x.id]).reduce((a, x) => a + (L[x.id].usable || 0), 0), withL = can.filter(x => L[x.id]?.usable).length;
  const fresh = !!ui.ballFresh || !(G.models || {}).ball?.exists, need = fresh ? B.scratch : B.tune;
  const pct = v => Math.round(100 * v) + " %";
  const rep = r => { const nw = r.compare?.new, c = r.compare?.current; return `<div class="item">${stIcon(r.in_use ? "done" : r.better ? "ready" : "waiting")}<div>${esc((r.network || "").split("/").pop())}${r.in_use ? " · in use" : ""}<div class="m">${esc((r.made || "").replace("T", " "))} · ${r.fresh ? "from scratch" : "fine-tuned"} · ${r.labeled_frames} labeled frames from ${esc((r.games || []).join(", "))}${nw ? ` · held-out frames: new finds ${nw.hits} of ${nw.visible} balls (${pct(nw.recall)}), ${nw.false_alarms} false alarms` : ""}${c ? `; current ${c.hits} of ${c.visible} (${pct(c.recall)}), ${c.false_alarms} false alarms` : ""}${r.better ? " · <b>better</b>" : " · not better"}</div></div>${r.in_use || !r.exists ? "<span></span>" : `<button class="btn sm ${r.better ? "primary" : "ghost"}" data-act="balluse" data-path="${esc(r.network)}">Use this network</button>`}</div>`; };
  return `<h2>Improve the ball detector for your hall</h2><p class="muted small">The ball detector was trained in one hall; in another hall (floor, light, ball color) it may find the ball less often (Tools › Ball detection shows the share of frames with a ball). Label the ball in short pieces of your games (main camera), then train: the new detector is compared with the current one on labeled frames it never saw and is only used when you say so. Labels stay in each game's folder and travel with an exported game.</p>
    <div class="items">${can.map(x => { const c = L[x.id]; return `<label class="item" style="cursor:pointer"><input type="checkbox" data-ballgame="${esc(x.id)}" ${c?.usable ? "checked" : "disabled"}><div>${esc(x.title || x.id)}<div class="m">${esc(x.date || "")} · ${c ? `${c.usable} labeled frames (${c.ball} with the ball) in ${c.segments} pieces` : "no ball labels yet"}</div></div><a class="btn sm" href="/ball.html?game=${encodeURIComponent(x.id)}" target="_blank">${bi("bullseye")}${c ? "Label more" : "Label"}</a></label>`; }).join("") || `<div class="muted small">No game has a video, rink and play periods yet.</div>`}</div>
    <div class="row" style="margin-top:8px"><span class="small ${n < need ? "" : "muted"}">${n} labeled frames from ${withL} game(s)${n < need ? ` · ${fresh ? `from scratch: label at least ${need} frames from 2 or more games first` : `label at least ${need} frames for a clear improvement`}` : ""}</span></div>
    <div class="row" style="margin-top:8px">${sw("Start from scratch", fresh, 'data-act="ballfresh"' + ((G.models || {}).ball?.exists ? "" : " disabled"))}<label class="small muted">Minutes <input type="number" data-ballmin min="5" max="600" step="5" value="${fresh ? 40 : 20}" style="width:64px"></label><span class="spacer"></span><button class="btn sm" data-act="trainball" ${S.compute_module && withL ? "" : "disabled"}>${bi("cpu")}Train</button></div>
    ${(B.reports || []).length ? `<div class="items" style="margin-top:8px">${B.reports.map(rep).join("")}</div>` : ""}
    ${(G.models || {}).ball?.custom ? `<div class="row" style="margin-top:6px"><span class="spacer"></span><button class="btn sm ghost" data-act="balluse" data-path="">Back to the default ball detector</button></div>` : ""}`;
}

// ------------------------------------------------------------ media export
const OPT = {   // per export: [name, label, kind, choices / default]
  fullgame: [["camera", "Camera", "seg", [["", "As set for the game"], ["main", "Main camera"]], ""], ["follow", "Camera follows", "seg", [["players", "Players"], ["ball", "Players and ball"]], "players"], ["quality", "Quality", "seg", [["web", "Web (YouTube)"], ["master", "Master"]], "web"], ["scoreboard", "Scoreboard", "sw", true]],
  highlights: [["format", "Format", "seg", FORMATS, "16:9"], ["transition", "Between clips", "sel", [["flash", "Flash"], ["cut", "Cut"]], "flash"]],
  fullgame_replays: [["camera", "Camera", "seg", [["", "As set for the game"], ["main", "Main camera"]], ""], ["follow", "Camera follows", "seg", [["players", "Players"], ["ball", "Players and ball"]], "players"], ["replay_layout", "Replay shown", "seg", [["inset", "Large, game behind"], ["corner", "Small window"]], "inset"], ["quality", "Quality", "seg", [["web", "Web (YouTube)"], ["master", "Master"]], "web"], ["scoreboard", "Scoreboard", "sw", true]],
  clip: [["index", "Clip", "clips", "single_clips"], ["format", "Format", "seg", FORMATS, "16:9"]],
  graphics: [["sets", "Cards", "multi", [["running", "Running per line"], ["shifts", "Shifts per line"], ["heatmaps", "Heatmaps per line"], ["passes", "Passes per line"], ["ball", "Ball"], ["shots", "Shots"], ["heat", "Team heatmaps"], ["heat_players", "Heatmap per player"], ["game", "Game card"]], null], ["formats", "Format", "multi", [["square", "Square"], ["insta", "Instagram 4:5"]], null], ["languages", "Language", "multi", [["en", "EN"], ["de", "DE"]], null], ["look", "Look", "seg", [["", "As set for the game"], ["team", "Team"], ["neutral", "Neutral"]], ""], ["subtitle", "Subtitle", "text", ""], ["footer", "Footer", "text", ""], ["highlight", "Highlight players (numbers)", "list", ""]],
  tables: [["sets", "Tables", "multi", [["shifts", "Shifts"], ["shots", "Shots"], ["ball", "Ball"]], null]],
  gamecenter: [["youtube", "YouTube link or id", "text", ""]],
  preview: [["range", "From (game video s) and length (s)", "pair", [900, 60]], ["ids", "Show track ids instead of numbers", "sw", false]],
};
// #40: the camera choices of an export: main + every set-up extra camera of the game
function camChoices(base) { const cs = (game()?.cameras || []).filter(c => c.ready); return [...base.filter(c => c[0] === "" || c[0] === "main"), ...cs.map(c => [c.id, c.name])]; }
function optVal(x, o) { const k = x.id + "." + o[0]; if (k in ui.opts) return ui.opts[k]; if (o[2] === "multi") return o[3].map(c => c[0]); if (o[2] === "seg" || o[2] === "sel") return o[4]; if (o[2] === "clips") return 0; return o[3]; }
function optForm(x) {
  const fields = (OPT[x.id] || []).map(o => {
    const v = optVal(x, o), k = `data-opt="${x.id}.${o[0]}"`;
    if (o[2] === "sw") return sw(o[1], v, k);
    if (o[2] === "seg") return `<label class="f">${o[1]}${seg(x.id + "." + o[0], o[0] === "camera" ? camChoices(o[3]) : o[3], v)}</label>`;
    if (o[2] === "sel") return `<label class="f">${o[1]}<select ${k}>${o[3].map(([a, l]) => `<option value="${a}" ${a === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
    if (o[2] === "multi") return `<label class="f" style="grid-column:1/-1">${o[1]}<span class="row">${o[3].map(([a, l]) => sw(l, v.includes(a), `data-multi="${x.id}.${o[0]}" data-v="${a}"`)).join("")}</span></label>`;
    if (o[2] === "num") return `<label class="f">${o[1]}<input type="number" ${k} value="${esc(v)}"></label>`;
    if (o[2] === "clips") { const cl = game()?.[o[3]] || [];       // 0.3.2: the saved clips by name
      return `<label class="f">${o[1]}<select ${k} data-num="1">${cl.length ? cl.map((n, i) => `<option value="${i}" ${+v === i ? "selected" : ""}>${i + 1}. ${esc(n)}</option>`).join("") : `<option value="0">no clip saved yet: Edit</option>`}</select></label>`; }
    if (o[2] === "pair") return `<label class="f">${o[1]}<span class="row" style="flex-wrap:nowrap"><input type="number" data-pair="${x.id}.${o[0]}" data-i="0" value="${v[0]}"><input type="number" data-pair="${x.id}.${o[0]}" data-i="1" value="${v[1]}"></span></label>`;
    return `<label class="f">${o[1]}<input type="text" ${k} value="${esc(v)}"></label>`;
  });
  return `<div class="form">${fields.filter(f => !f.startsWith("<span class=\"switch")).join("")}</div><div class="row" style="margin-top:10px">${fields.filter(f => f.startsWith("<span class=\"switch")).join("")}</div>`;
}
function optionsOf(x) {
  const out = {};
  for (const o of OPT[x.id] || []) {
    let v = optVal(x, o);
    if (o[2] === "list") v = String(v).split(/[ ,]+/).filter(Boolean);
    if (v === "" || (Array.isArray(v) && !v.length && o[2] === "list")) continue;
    out[o[0]] = v;
  }
  return out;
}
// 0.4.0: what the editor of an export holds, in words (no file paths)
function prepText(x, g) {
  const n = (g.single_clips || []).length;
  if (x.prepare === "clips_edit") { const fr = Object.entries(g.clip_formats || {}).filter(([, k]) => k).map(([f, k]) => `${f} ${k}`).join(", ");
    return (g.have.clipset ? `${n} clips, ${g.reel_count ?? n} of them in the reel` : `Not saved yet: ${n} clips from the earlier editors`) + (fr ? ` · framed: ${fr}` : ""); }
  return g.have[x.prepare_file] ? "Set up" : "Not set up yet";
}
const PREP_WHAT = { clips_edit: "One clip list for every video: extent, replay and its sound, slow motion, freeze frames, scoreboard, labels, name / text and tactics overlays, and the framing per format" };
const clipEditor = (g, back, low) => `/clip.html?game=${encodeURIComponent(g.id)}${low ? "&low=1" : ""}&back=${back}`;
// a file name for the export: date, opponent, what (and the clip's name)
function defName(x, g, ext) {
  const o = OPT[x.id] || [], ci = o.find(q => q[2] === "clips"), names = ci ? g[ci[3]] || [] : [];
  const cn = ci ? names[+optVal(x, ci)] : null, slug = v => String(v).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-|-$/g, "");
  return `${g.date || ""}_${g.opponent.short}_${x.id}${cn ? "_" + slug(cn) : ""}${ext}`.replace(/^_/, "");
}
function destOf(x, g, ext) {
  if (ui.dest[x.id]) return ui.dest[x.id];
  const dir = localStorage.getItem("gcs.expdir");          // the last folder an export went to
  return dir ? (ext ? `${dir}/${defName(x, g, ext)}` : `${dir}/${defName(x, g, "")}`) : "";
}
function exportsPage(id) {
  const g = game();
  const x = G.exports.find(e => e.id === id) || G.exports[0];
  const items = [];
  for (const [gid, gt] of G.export_groups || [["video", "Videos"], ["data", "Data and graphics"]]) {
    items.push(["__h", "", gt]);
    for (const e of G.exports.filter(e => (e.group || "video") === gid)) items.push([e.id, e.icon, e.title, stIcon(exportMissing(e, g).length ? "waiting" : "ready"), `#export/${e.id}`]);
  }
  const miss = exportMissing(x, g);
  const ext = x.output.startsWith("file:") ? x.output.slice(5) : "";
  ui.dest = ui.dest || {};
  const dest = destOf(x, g, ext);
  const hasEd = !!TOOLS[x.prepare];
  const prep = x.prepare ? `<h2>Edit</h2><div class="items"><div class="item">${stIcon(g.have[x.prepare_file] ? "done" : "manual")}<div>${esc(prepText(x, g))}<div class="m">${esc(PREP_WHAT[x.prepare] || "")}</div></div>${hasEd ? `<a class="btn sm" href="${x.prepare === "clips_edit" ? clipEditor(g, "export/" + x.id) : "#open/" + x.prepare}">${bi("pencil")}Edit</a>` : "<span></span>"}</div></div>` : "";
  const busy = G.jobs.some(j => j.status === "running" && j.game === g.id);
  const missTxt = miss.filter(k => k !== x.prepare_file).map(k => FILE[k] || k);
  return `<div class="split">${sideList(items, x.id)}<div><div class="pane">
    <div class="phead">${bi(x.icon)}<h1>${esc(x.title)}</h1><span class="spacer"></span><a class="tag" href="#settings/look" style="text-decoration:none" title="Game settings › Export look and color">${g.output?.palette === "neutral" ? "neutral" : "team colors"}${g.output?.logo === false ? ", no logo" : ""}</a></div>
    ${missTxt.length ? `<div class="row" style="margin-bottom:6px">${stIcon("waiting")}<span class="muted small">Needs ${esc(missTxt.join(", "))}</span>${!g.have.video && ["highlights", "clip"].includes(x.id) ? `<span class="spacer"></span><a class="btn sm ghost" href="#low/${x.id}">${bi("reception-2")}No videos here: use the low data mode</a>` : ""}</div>` : ""}
    ${prep}${(OPT[x.id] || []).length ? `<h2>Options</h2>${optForm(x)}` : ""}
    ${ext === ".mp4" && x.id !== "preview" ? `<div class="row" style="margin-top:10px">${bi("palette")}<span class="muted small">Color and white balance of the picture (per camera)</span><span class="spacer"></span><a class="btn sm ghost" href="/grade.html?game=${encodeURIComponent(g.id)}&back=export/${x.id}">${bi("sliders")}Adjust…</a></div>` : ""}
    <h2>Save to</h2><div class="path"><input type="text" id="dest" value="${esc(dest)}" placeholder="choose ${ext ? "a file" : "a folder"}"><button class="btn" data-act="dest" data-ext="${ext}">Choose…</button></div>
    <div class="row" style="margin-top:16px">${busy ? `<span class="muted small">Something is running for this game: export when it is done.</span>` : ""}<span class="spacer"></span><button class="btn primary" data-export="${x.id}" ${miss.length || busy ? "disabled" : ""}>${bi("box-arrow-up-right")}Export</button></div>
  </div>${jobPane(g.id)}</div></div>`;
}

// ------------------------------------------------------------ low data mode (0.4.0)
// Clips set up on the full-game video from YouTube, saved as data files; someone with the videos
// renders them (Render from files).
const LOW = [["highlights", "collection-play", "Highlight reel"], ["clip", "scissors", "Single clip"]];
function lowPage(id) {
  const g = game();
  const items = [["__h", "", "Set up clips"], ...LOW.map(([k, ic, t]) => [k, ic, t, "", `#low/${k}`]), ["__h", "", "Make the videos"], ["render", "film", "Render from files", "", "#low/render"], ["__h", "", ""], ["about", "info-circle", "How it works", "", "#low/about"]];
  id = [...LOW.map(l => l[0]), "render", "about"].includes(id) ? id : "about";
  return `<div class="split">${sideList(items, id)}<div>${id === "render" ? renderPage() : id === "about" ? lowAbout() : lowMake(id, g)}</div></div>`;
}
function lowAbout() {
  return `<div class="pane help"><div class="phead">${bi("reception-2")}<h1>Low data mode</h1></div>
    <p>For setting up clips on a computer <b>without the game's videos</b> (they are about 50 GB): only the game folder is needed (Game menu › Open exported game…). It holds the game's <b>low copy</b> (about 150 MB): the playing strip at 12.5 frames per second and one still of the whole picture, enough to set clips, replays, slow motion, freeze frames, tactics overlays and the framing of every format (16:9, 9:16, 1:1, 4:5).</p>
    <ol><li><b>Set up</b>: Highlight reel or Single clip › Edit: the same clip editor as in Media export, on the low copy.</li>
    <li><b>Save the data file</b>: one small file per clip (the highlight reel: one file for the whole reel), with the format and the export options.</li>
    <li><b>Send it</b> to someone who has the videos of the game (mail, chat, a shared folder).</li>
    <li>They open it in <b>Render from files</b> (several files at once) and get the videos.</li></ol>
    <p class="muted small">The low copy is made with the viewing copy (Prepare video › Low copy) on the computer with the videos. Older game folders without one fall back to the full-game video on YouTube (Game settings › Game › YouTube link): extent, slow motion and overlays work on it, the framing does not.</p></div>`;
}
function lowMake(id, g) {
  const x = G.exports.find(e => e.id === id), [, ic, title] = LOW.find(l => l[0] === id);
  const yt = (g.youtube || "").trim(), ok = { lc: !!g.have.lowcopy, yt: !!yt && !!g.have.fullgame };
  const need = x.needs.filter(k => ["players", "clock", "lineup"].includes(k) && !g.have[k]);
  const edit = clipEditor(g, `low/${id}`, true);
  ui.ldest = ui.ldest || {};
  const can = (ok.lc || ok.yt) && !need.length;
  const nClips = (g.single_clips || []).length;
  return `<div class="pane"><div class="phead">${bi(ic)}<h1>${esc(title)}</h1><span class="tag">low data mode</span><span class="spacer"></span></div>
    <h2>Video</h2><div class="items">
      <div class="item">${stIcon(ok.lc ? "done" : "waiting")}<div>Low copy of the game video<div class="m">${ok.lc ? `${g.lowcopy_mb ? g.lowcopy_mb + " MB, " : ""}in the game folder: clips and the framing of every format` : "made with the viewing copy on a computer with the videos (Prepare video › Low copy); comes with the game folder"}</div></div><span></span></div>
      ${ok.lc ? "" : `<div class="item">${stIcon(ok.yt ? "done" : "manual")}<div>Instead: the full-game video on YouTube<div class="m">${ok.yt ? esc(yt) + " · clips, slow motion and overlays, no framing" : "Game settings › Game › YouTube link (and the full-game cut, written when the full-game video is exported)"}</div></div>${yt ? "" : `<a class="btn sm ghost" href="#settings/game">Set</a>`}</div>`}
      ${need.length ? `<div class="item">${stIcon("waiting")}<div>Game data<div class="m">needs ${esc(need.map(k => FILE[k] || k).join(", "))}</div></div><span></span></div>` : ""}</div>
    <h2>Edit</h2><div class="row">${stIcon(nClips ? "done" : "manual")}<span>${esc(prepText({ prepare: "clips_edit" }, g))}</span><span class="spacer"></span><a class="btn sm ${g.have.clipset ? "" : "primary"}" href="${edit}" ${can ? "" : "disabled"}>${bi("pencil")}Edit</a></div>
    ${(OPT[x.id] || []).length ? `<h2>Options</h2>${optForm(x)}` : ""}
    <h2>Save the data file</h2><div class="path"><input type="text" id="ldest" value="${esc(ui.ldest[id] || "")}" placeholder="choose where the data file goes (.json)"><button class="btn" data-act="ldest">Choose…</button></div>
    <div class="row" style="margin-top:16px"><span class="muted small">Send the file to someone with the videos: Low data mode › Render from files.</span><span class="spacer"></span><button class="btn primary" data-act="lowsave" data-kind="${id}" ${nClips && (id !== "highlights" || g.reel_count) ? "" : "disabled"}>${bi("file-earmark-arrow-down")}Save the data file</button></div></div>`;
}
function renderPage() {
  ui.rf = ui.rf || [];
  const rows = ui.rf.map((r, i) => `<div class="item">${r.error ? stIcon("stale") : !r.game ? stIcon("waiting") : r.missing?.length ? stIcon("waiting") : stIcon("ready")}
    <div><b>${esc(r.kind_title || r.name)}</b>${r.clip ? ` · ${esc(r.clip)}` : ""}<div class="m">${r.error ? esc(r.error) : `${esc(r.summary)} · ${esc(r.game_title)} · ${!r.game ? "this game is not on this computer: open its game folder first" : r.missing?.length ? "missing here: " + esc(r.missing.map(k => FILE[k] || k).join(", ")) : "ready"}`}</div><div class="m">${esc(r.name)}${r.out ? " → " + esc(r.out) : ""}</div></div>
    <button class="btn sm ghost" data-act="rfdel" data-i="${i}">${bi("x-lg")}</button></div>`).join("");
  const ok = ui.rf.filter(r => r.game && !r.error && !r.missing?.length);
  const busy = G.jobs.some(j => j.status === "running" && j.game === "");
  return `<div class="pane"><div class="phead">${bi("film")}<h1>Render from files</h1><span class="spacer"></span><button class="btn" data-act="rfadd">${bi("folder2-open")}Choose data files…</button></div>
    <p class="muted small" style="margin-top:0">Data files of the low data mode (highlight reels, single clips, tactics clips; any game) become videos here. Each game must be on this computer with its videos.</p>
    <div class="items">${rows || `<div class="drop">${bi("file-earmark-play")}No data files chosen yet</div>`}</div>
    <h2>Save the videos to</h2><div class="path"><input type="text" id="rdest" value="${esc(ui.rdest || localStorage.getItem("gcs.expdir") || "")}" placeholder="choose a folder"><button class="btn" data-act="rdest">Choose…</button></div>
    <div class="row" style="margin-top:16px"><span class="muted small">${ok.length} of ${ui.rf.length} can be rendered here${ui.rf.length > ok.length ? " (the others are skipped)" : ""}</span><span class="spacer"></span><button class="btn primary" data-act="rfgo" ${ok.length && !busy ? "" : "disabled"}>${bi("play-fill")}Render ${ok.length > 1 ? ok.length + " videos" : "the video"}</button></div></div>
    ${jobPane("")}`;
}

// ------------------------------------------------------------ game settings
function lensPicker(sel) {
  const q = ui.lensQ.toLowerCase();
  const hit = p => !q || p.label.toLowerCase().includes(q);
  let html = "";
  for (const [t, f] of [["Verified", p => p.source === "verified"], ["Imported", p => p.source === "imported"]]) { const ps = G.lenses.filter(p => f(p) && hit(p)); if (ps.length) html += `<optgroup label="${t}">${ps.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</optgroup>`; }
  for (const b of [...new Set(G.lenses.filter(p => p.source === "shipped").map(p => p.brand))]) { const ps = G.lenses.filter(p => p.source === "shipped" && p.brand === b && hit(p)).slice(0, 300); if (ps.length) html += `<optgroup label="${esc(b)}">${ps.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</optgroup>`; }
  return html;
}
const miniRink = side => `<svg viewBox="0 0 88 46" width="88" height="46"><rect x="2" y="2" width="84" height="42" rx="8" fill="none" stroke="var(--waiting, #5b4a73)" stroke-width="2"/><line x1="44" y1="2" x2="44" y2="44" stroke="var(--waiting, #5b4a73)"/>
  <rect x="${side === "left" ? 6 : 74}" y="17" width="8" height="12" rx="2" fill="var(--purple-l)"/><rect x="${side === "left" ? 74 : 6}" y="17" width="8" height="12" rx="2" fill="none" stroke="var(--muted)"/></svg>`;
const SECTIONS = [["game", "calendar-event", "Game"], ["teams", "people", "Teams"], ["rink", "bounding-box", "Rink and play"], ["periods", "clock-history", "Periods"], ["camera", "camera", "Camera"], ["files", "hdd", "Videos on this computer"], ["altcam", "camera2", "Extra cameras"], ["look", "palette", "Export look and color"], ["folder", "folder2", "Game folder"]];
function settingsPage(sec) {
  const g = game();
  sec = SECTIONS.some(s => s[0] === sec) ? sec : "game";
  const items = SECTIONS.map(([id, ic, t]) => [id, ic, t, "", `#settings/${id}`]);
  const head = id => { const [, ic, t] = SECTIONS.find(s => s[0] === id); return `<div class="phead">${bi(ic)}<h1>${t}</h1><span class="spacer"></span>`; };
  let body = "";
  if (sec === "game") body = `${head("game")}</div><div class="form">
      <label class="f">Title<input type="text" data-set="title" value="${esc(g.title || "")}"></label>
      <label class="f">Date<input type="date" data-set="date" value="${esc(g.date || "")}"></label>
      <label class="f">Floorballflash id<input type="number" data-set="flash_game_id" value="${esc(g.flash_game_id || "")}"></label>
      <label class="f">Score (ours:theirs)<input type="text" data-set="score" value="${esc(g.score || "")}"></label>
      <label class="f">YouTube link<input type="text" data-set="youtube" value="${esc(g.youtube || "")}" placeholder="https://youtu.be/…"></label>
      <label class="f">Game Center id<input type="text" data-set="gamecenter_id" value="${esc(g.gamecenter_id || "")}" placeholder="${esc(g.gamecenter_default || "")}" pattern="[a-z0-9][a-z0-9_-]{0,63}"></label></div>
      <div class="row" style="margin-top:14px">${sw("Ball data", g.ball, 'data-setsw="ball"')}</div>${g.ball_camera === "alt" ? `<p class="muted small">The ball data of this game was made on the second camera (old pipeline). It is used as it is; the ball steps are off, because they work on the main camera and would replace it.</p>` : ""}`;
  if (sec === "teams") body = `${head("teams")}</div>
      <h2>Us</h2><div class="form"><label class="f">Name<input type="text" data-set="us.name" placeholder="${esc(G.us.name || G.team.name)}" value="${esc(g.us?.name || "")}"></label><label class="f">Abbreviation<input type="text" data-set="us.short" placeholder="${esc(G.us.short || G.team.short)}" value="${esc(g.us?.short || "")}"></label><label class="f">Color (empty: the built-in team color)<span class="row"><input type="color" data-set="us.color" value="${esc(g.us?.color || G.team.color)}">${g.us?.color ? `<button class="btn sm ghost" data-setv="us.color" data-v="">Reset</button>` : ""}</span></label></div>
      <h2>Opponent</h2><div class="form"><label class="f">Name<input type="text" data-set="opponent.name" value="${esc(g.opponent.name)}"></label><label class="f">Abbreviation<input type="text" data-set="opponent.short" value="${esc(g.opponent.short)}"></label><label class="f">Color<input type="color" data-set="opponent.color" value="${esc(g.opponent.color)}"></label></div>`;
  if (sec === "rink") {
    const r = g.rink || {}, pre = r.preset || "large", P = G.rink_presets[pre] || G.rink_presets.large, d = g.rink_dims || {}, mc = g.main_camera || {};
    const num = (k, lab, mn, mx, st) => `<label class="f">${lab}<input type="number" step="${st}" min="${mn}" max="${mx}" data-set="rink.${k}" value="${r[k] ?? ""}" placeholder="${P[k]}"></label>`;
    body = `${head("rink")}</div>
      <h2>Rink</h2><div class="row"><span class="seg">${[["large", "Large field 40 × 20 m"], ["small", "Small field 24 × 14 m"], ["custom", "Own size"]].map(([v, l]) => `<button data-setv="rink.preset" data-v="${v}" class="${pre === v ? "on" : ""}">${l}</button>`).join("")}</span></div>
      <div class="form" style="margin-top:10px">${num("length", "Length (m)", 10, 50, 0.1)}${num("width", "Width (m)", 6, 30, 0.1)}${num("goal_line", "Goal line from the end boards (m)", 0.5, 6, 0.05)}${num("area_depth", "Goal area depth (m)", 1, 8, 0.1)}${num("area_width", "Goal area width (m)", 1, 10, 0.1)}</div>
      <p class="muted small">Empty fields use the preset's value. In use: ${d.length} × ${d.width} m, goal line ${d.goal_line} m, goal area ${d.area_depth} × ${d.area_width} m, goal ${d.goal_w} m wide. Change it before marking the rink corners: the corners, the precise rink and everything after them use it.</p>
      <h2>Mode of play</h2><div class="row"><span class="seg">${Object.entries(G.modes).map(([v, l]) => `<button data-setv="mode" data-v="${v}" class="${(g.mode || "5+1") === v ? "on" : ""}">${esc(l)}</button>`).join("")}</span></div>
      <p class="muted small">Sets how many players each team has on the floor (rink count, ID limits, lineup slots, power play strength). Without goalies there are no saves, save % or expected goals.</p>
      <h2>Main camera</h2><div class="row"><span class="seg">${[["side", "Beside the rink"], ["behind", "Behind a goal"]].map(([v, l]) => `<button data-setv="main_camera.place" data-v="${v}" class="${(mc.place || "side") === v ? "on" : ""}">${l}</button>`).join("")}</span>
      ${mc.place === "behind" ? `<span class="muted small">Benches on the camera's</span><span class="seg">${[["left", "left"], ["right", "right"]].map(([v, l]) => `<button data-setv="main_camera.bench" data-v="${v}" class="${(mc.bench || "right") === v ? "on" : ""}">${l}</button>`).join("")}</span>` : ""}</div>
      <p class="muted small">${mc.place === "behind" ? "The camera stands behind a goal (the near goal). Mark the rink corners again after changing this: they are clicked as near-left, far-left, far-right, near-right." : "The camera stands beside the rink, at the boards with the benches (front boards)."}</p>`;
  }
  if (sec === "periods") {
    const n = ui.nper ?? g.periods.count, wd = g.periods.we_defend || ["right"];
    body = `${head("periods")}</div><div class="form"><label class="f">Periods<span class="seg">${[1, 2, 3].map(k => `<button data-nper="${k}" class="${k === n ? "on" : ""}">${k}</button>`).join("")}</span></label><label class="f">Minutes per period<input type="number" data-set="periods.minutes" value="${g.periods.minutes}" min="1" max="30"></label></div>
      <h2>We defend</h2><div class="items">${Array.from({ length: n }, (_, i) => { const s = wd[Math.min(i, wd.length - 1)] || "right"; const mc = g.main_camera || {}, near = mc.place === "behind" ? (mc.bench === "left" ? "right" : "left") : null; const lab = v => near ? (v === near ? "Near goal" : "Far goal") : (v === "left" ? "Left goal" : "Right goal"); return `<div class="item"><b>${i + 1}</b><div class="row">${near ? "" : miniRink(s)}<span class="seg">${["left", "right"].map(v => `<button data-wd="${i}" data-v="${v}" class="${s === v ? "on" : ""}">${lab(v)}</button>`).join("")}</span></div><span></span></div>`; }).join("")}</div>${(g.main_camera || {}).place === "behind" ? '<p class="muted small">Near goal = the goal in front of the camera.</p>' : ""}`;
  }
  if (sec === "camera") { const lensP = G.lenses.find(p => p.id === g.camera); body = `${head("camera")}</div>
      <div class="row" style="margin-bottom:10px"><b>${esc(lensP?.label || g.camera)}</b>${lensP?.source === "verified" ? '<span class="tag v">verified</span>' : ""}</div>
      <input type="search" id="lensq" placeholder="Search ${G.lenses.length} cameras: brand, model, resolution, fps" value="${esc(ui.lensQ)}">
      <select size="12" id="lenssel" style="margin-top:8px">${lensPicker(g.camera)}</select>
      <div class="muted small" style="margin-top:8px">Profiles: Gyroflow lens database (CC0)</div>
      <h2>Color and white balance</h2><div class="row"><span class="muted small">White balance, exposure, contrast and saturation of each camera's picture in the video exports</span><span class="spacer"></span><a class="btn sm" href="/grade.html?game=${encodeURIComponent(g.id)}&back=settings/camera">${bi("sliders")}Adjust…</a></div>`; }
  if (sec === "files") body = `${head("files")}</div><div class="items">${["original", "video", "view"].map(k => `<div class="item">${g.have[k] ? stIcon("done") : stIcon("waiting")}<div>${FILE[k]}<div class="m">${esc(g.media[k])}</div></div><button class="btn sm ghost" data-link="${k}">Change…</button></div>`).join("")}</div>`;
  if (sec === "altcam") { const a = g.alt || {}, cams = g.cameras?.length ? g.cameras : [{ id: "alt", name: "Camera 2" }], act = g.alt_active || "alt";
    body = `${head("altcam")}</div>
      <h2>Extra cameras of this game</h2><div class="row" style="flex-wrap:wrap;gap:6px"><span class="seg">${cams.map(c => `<button data-altcam="${esc(c.id)}" class="${c.id === act ? "on" : ""}">${esc(c.name)}${c.ready ? " ✓" : ""}</button>`).join("")}</span><button class="btn sm ghost" data-act="altadd">${bi("plus")}Add a camera</button></div>
      <p class="muted small">Everything below, Tools › Extra cameras and the rink markings tool work on the camera chosen here. Highlight clips and the vertical video can use every set-up camera.</p>
      <div class="form"><label class="f">Name of this camera<input type="text" data-set="alt.name" value="${esc(a.name || cams.find(c => c.id === act)?.name || "")}" placeholder="e.g. Behind the goal"></label></div>
      <p class="muted small">An extra camera (fixed, elsewhere in the hall: behind a goal, the far side) whose picture the videos and the shot tagging can use. Choose its clips and run Tools › Extra cameras (merge, sync by the sound, fit its lens and position from the players), then check the position in Tools › Extra cameras: rink markings. Files of the October workflow (alt_&lt;g&gt;.json, altcam_&lt;g&gt;.json, the straightened _alt4k.mp4) can be chosen below instead.</p>
      <h2 style="margin-top:6px">Camera files</h2><div class="items">${(a.sources || []).map(f => `<div class="item">${bi("film")}<div class="small">${esc(f)}</div><span></span></div>`).join("") || `<div class="muted small">None chosen: choose the clips to merge, sync and fit them (Tools › Extra cameras), or bring the files of the October workflow below.</div>`}</div>
      <div class="row" style="margin:8px 0 14px"><button class="btn sm" data-act="altsources">${bi("camera-video")}Choose this camera's files…</button></div>
      <div class="items">${[["alt_video", "This camera's video (merged clips)"], ["alt_sync", "Time mapping (alt_<g>.json)"], ["alt_pose", "Lens and pose per piece (altcam_<g>.json)"], ["alt4k", "Straightened view for shot tagging"]].map(([k, l]) => `<div class="item">${g.have[k] ? stIcon("done") : stIcon("waiting")}<div>${esc(l)}<div class="m">${esc(g.media[k] || "")}</div></div><button class="btn sm ghost" data-${k === "alt_video" || k === "alt4k" ? "link" : "altfile"}="${k}">Choose…</button></div>`).join("")}</div>
      <div class="form" style="margin-top:12px"><label class="f">Where the camera stands (start of the position fit)<select data-set="alt.role">${[["side_near", "Beside the rink, our side"], ["side_far", "Beside the rink, far side"], ["behind_right", "Behind the right goal"], ["behind_left", "Behind the left goal"]].map(([v, l]) => `<option value="${v}" ${(a.role || "side_near") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="f">Lens profile (empty: from the file's camera model, else a neutral start)<input type="text" data-set="alt.lens" value="${esc(a.lens || "")}" placeholder="profile id (Tools > This computer > cameras)"></label>
      <label class="f">Color grade (lift, contrast, saturation)<input type="text" data-set="alt.grade" value="${esc((a.grade || [0.10, 1.15, 1.2]).join(", "))}"></label></div>
      <div class="row" style="margin-top:10px">${sw("Use it in the full-game video", !!a.use, 'data-setsw="alt.use"')}${g.have.alt4k && g.have.altview ? sw("Tag shots on it", !!a.use_for_shots, 'data-setsw="alt.use_for_shots"') : ""}</div>`; }
  if (sec === "look") {
    const pal = g.output?.palette ?? "team", logo = g.output?.logo !== false;
    body = `${head("look")}</div><div class="row"><span class="seg">${[["team", "Team colors"], ["neutral", "Neutral gray"]].map(([v, l]) => `<button data-look="${v}" class="${pal === v ? "on" : ""}">${l}</button>`).join("")}</span>${sw("Logo", logo, 'data-setsw="output.logo"')}</div>
      <h2>Color</h2><div class="row"><span class="muted small">White balance, exposure, contrast and saturation of the camera picture in every video export</span><span class="spacer"></span><a class="btn sm" href="/grade.html?game=${encodeURIComponent(g.id)}">${bi("sliders")}Adjust…</a></div>`;
  }
  if (sec === "folder") body = `${head("folder")}</div><div class="kv"><span>Folder</span><span>${esc(g.folder)}</span><span>Size</span><span>${g.size_mb} MB</span><span>Game id</span><span>${esc(g.uid)}</span></div>
      <div class="row" style="margin-top:14px"><button class="btn sm ghost" data-act="remove">${bi("x-lg")}Remove from list</button><span class="muted small">the folder stays</span></div>`;
  setTimeout(() => {
    const q = $("lensq"); if (q) q.oninput = () => { ui.lensQ = q.value; $("lenssel").innerHTML = lensPicker(game().camera); };
    const sel = $("lenssel"); if (sel) sel.onchange = () => setGame({ camera: sel.value }, "Camera: " + sel.selectedOptions[0].text);
  });
  return `<div class="split">${sideList(items, sec)}<div class="pane">${body}</div></div>`;
}

// ------------------------------------------------------------ new game
function newGame() {
  return `<div class="pane" style="max-width:760px;margin:0 auto"><div class="phead">${bi("plus-lg")}<h1>New game</h1>${G.games.length ? "" : '<span class="spacer"></span><a class="btn ghost" href="#tools">Cancel</a>'}</div>
    <div class="form">
      <label class="f">Date<input type="date" id="ng-date"></label>
      <label class="f">Floorballflash id<input type="number" id="ng-flash" placeholder="16386"></label>
      <label class="f">Opponent<input type="text" id="ng-opp"></label>
      <label class="f">Abbreviation<input type="text" id="ng-short" placeholder="DRH"></label>
      <label class="f">Opponent color<input type="color" id="ng-color" value="#8a8a8a"></label>
      <label class="f">Camera<select id="ng-cam">${G.lenses.filter(p => p.source === "verified").map(p => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join("")}</select></label>
    </div>
    <h2>Game folder</h2><div class="path"><input type="text" id="ng-folder" placeholder="choose where the game folder goes"><button class="btn" data-act="ng-folder">Choose…</button></div>
    <div class="row" style="margin-top:16px"><span class="spacer"></span><button class="btn primary" data-act="ng-create">${bi("check2")}Create</button></div></div>`;
}

// ------------------------------------------------------------ check tools
const T = {};          // per open tool: state
const fr = (f, w = 1280) => `/api/frame?game=${encodeURIComponent(game().id)}&f=${Math.round(f)}&w=${w}`;
const media = (key, name) => `/api/media?game=${encodeURIComponent(game().id)}&key=${key}${name ? "&name=" + encodeURIComponent(name) : ""}`;
const tstr = (f, fps) => { const s = f / fps; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`; };
function videoPlayer(v, id = "vid") { return `<video id="${id}" class="vid" src="${media(v.media)}" preload="metadata" controls onerror="toast('This browser cannot play the game video: make the viewing copy (Tools > Prepare video) or use Safari', true)"></video>`; }
const vf = (id = "vid") => { const v = $(id); return v ? Math.round(v.currentTime * T.fps) : 0; };
const seek = (f, id = "vid") => { const v = $(id); if (v) v.currentTime = (f + 0.5) / T.fps; };

const TOOLS = {
  periods: {
    title: "Play periods", back: "#tools/periods",
    async load(g) { const d = await api(`tool/periods?game=${g.id}`); T.fps = d.video.fps; T.p = d.periods.map(p => [p.start_frame, p.end_frame]); T.v = d.video; },
    view() {
      return `<div class="stage">${videoPlayer(T.v)}</div>
      <div class="row" style="margin-top:10px"><button class="btn" data-t="start">${bi("skip-start")}Period starts here</button><button class="btn" data-t="end">${bi("skip-end")}Period ends here</button><span class="spacer"></span><span class="muted small">← → 1 s · , . one frame</span></div>
      <div class="pane" style="margin-top:12px"><table><tr><th>Period</th><th>Start</th><th>End</th><th>Length</th><th></th></tr>${T.p.map(([a, b], i) => `<tr><td>${i + 1}</td><td><a href="#" data-seek="${a}">${tstr(a, T.fps)}</a></td><td><a href="#" data-seek="${b}">${tstr(b, T.fps)}</a></td><td>${tstr(b - a, T.fps)}</td><td><button class="btn sm ghost" data-t="del" data-i="${i}">${bi("trash")}</button></td></tr>`).join("")}</table></div>`;
    },
    act(a, el) {
      const f = vf();
      if (a === "start") T.p.push([f, f + 1]);
      if (a === "end") { const last = T.p.filter(p => p[0] < f).sort((x, y) => y[0] - x[0])[0]; if (last) last[1] = f; else toast("mark the start first", true); }
      if (a === "del") T.p.splice(+el.dataset.i, 1);
      T.p.sort((x, y) => x[0] - y[0]);
      return true;
    },
    save: g => api("tool/periods", { game: g.id, periods: T.p.filter(([a, b]) => b > a + 1) }),
  },
  rink: {
    title: "Rink corners", back: "#tools/rink",
    async load(g) { const d = await api(`tool/rink?game=${g.id}`); T.fps = d.video.fps; T.v = d.video; T.f = d.frame; T.c = d.rink?.corners_px || []; T.W = d.video.src_width; T.names = d.corners || ["back-left", "front-left", "front-right", "back-right"]; T.cam = d.camera; T.size = d.size; },
    view() {
      const s = 1280 / T.W;
      return `<div class="tool"><div><div class="stage" id="rinkstage"><img src="${fr(T.f)}" draggable="false"><svg id="rinksvg" viewBox="0 0 1280 ${Math.round(1280 * 9 / 16)}" preserveAspectRatio="none">${this.svg()}</svg></div>
        <div class="row" style="margin-top:8px"><button class="btn sm" data-t="prev">${bi("chevron-left")}Earlier frame</button><button class="btn sm" data-t="next">Later frame${bi("chevron-right")}</button><button class="btn sm ghost" data-t="clear">${bi("arrow-counterclockwise")}Start over</button></div></div></div>
        <div class="side"><b>Click the four corners of the rink</b><span class="muted small">in this order: ${T.names.join(", ")}${T.cam === "behind" ? " (as the camera sees them: near = the end with the goal in front of the camera)" : " (counter-clockwise)"}. Corners outside the picture: click where they would be, at the edge. Afterwards drag a corner to correct it.</span><span class="muted small">Rink ${T.size ? T.size.join(" × ") : "40 × 20"} m, camera ${T.cam === "behind" ? "behind a goal" : "beside the rink"} (Game settings › Rink and play)</span>
        <span>${T.c.length} of 4</span></div></div>`;
    },
    svg() {
      const s = 1280 / T.W, names = T.names;
      return `${T.c.length > 1 ? `<polygon points="${T.c.map(p => `${p[0] * s},${p[1] * s}`).join(" ")}" fill="rgba(242,193,78,.12)" stroke="#f2c14e" stroke-width="2"/>` : ""}
        ${T.c.map((p, i) => `<circle cx="${p[0] * s}" cy="${p[1] * s}" r="${T.dragc === i ? 10 : 7}" fill="#f2c14e" stroke="#fff" stroke-width="${T.c.length === 4 ? 2 : 0}" style="cursor:move"/><text x="${p[0] * s + 10}" y="${p[1] * s - 8}" fill="#fff" font-size="15">${names[i]}</text>`).join("")}`;
    },
    pt(e) { const r = $("rinkstage").getBoundingClientRect(), s = T.W / r.width; return [Math.round((e.clientX - r.left) * s * 10) / 10, Math.round((e.clientY - r.top) * s * 10) / 10, r.width / T.W]; },
    down(e) {   // #3: drag a corner to correct it
      const st = $("rinkstage"); if (!st || !e.target.closest("#rinkstage") || T.c.length < 4) return false;
      const [x, y, k] = this.pt(e); const i = T.c.findIndex(p => Math.hypot(p[0] - x, p[1] - y) * k < 16);
      if (i >= 0) { T.dragc = i; e.preventDefault(); } return false;
    },
    move(e) { if (T.dragc == null) return; const [x, y] = this.pt(e); T.c[T.dragc] = [x, y]; T.moved = true; $("rinksvg").innerHTML = this.svg(); },
    up() { if (T.dragc == null) return false; T.dragc = null; $("rinksvg").innerHTML = this.svg(); return false; },
    click(e) {
      const st = $("rinkstage"); if (!st || !e.target.closest("#rinkstage")) return false;
      if (T.moved) { T.moved = false; return false; }
      if (T.c.length >= 4) return false;          // correct by dragging; "Start over" clears
      const [x, y] = this.pt(e); T.c.push([x, y]);
      return true;
    },
    act(a) { if (a === "prev") T.f = Math.max(0, T.f - 60 * T.fps); if (a === "next") T.f += 60 * T.fps; if (a === "clear") T.c = []; return true; },
    save: g => T.c.length === 4 ? api("tool/rink", { game: g.id, corners_px: T.c, frame: T.f }) : Promise.reject(new Error("click all four corners")),
  },
  lineup: {
    title: "Lineup", back: "#tools/lineup",
    async load(g) {
      const d = await api("tool/lineup?game=" + encodeURIComponent(g.id));
      T.squad = matchSquad(d);
      T.roster = d.roster;
      T.slots = d.slots;
      T.mode = d.mode;
      T.lines = T.squad.lines;
    },
    view() {
      const S = T.slots, val = v => Array.isArray(v) ? v.join(" ") : (v || "");
      return `${T.squad.view(esc)}<div class="pane"><h2>Lines</h2><p class="muted">Selected players appear above each field. Type additional numbers for guests.</p><table class="lineup"><tr><th>Line</th>${S.map(s => `<th>${s}</th>`).join("")}<th>Rotation</th><th></th></tr>
        ${T.lines.map((ln, i) => `<tr><td>${ln.extra ? "–" : i + 1 - T.lines.slice(0, i).filter(x => x.extra).length}</td>${S.map(s => `<td><div data-occupants="${i}-${s}">${T.squad.occupants(i,s).map(p => "#" + esc(p.num)).join(" ")}</div><input type="text" data-ln="${i}" data-slot="${s}" value="${esc(val(ln[s]))}"></td>`).join("")}<td><input type="checkbox" data-ln="${i}" data-slot="extra" ${ln.extra ? "checked" : ""}></td><td><button class="btn sm ghost" data-t="del" data-i="${i}">${bi("trash")}</button></td></tr>`).join("")}</table>
        <div class="row" style="margin-top:10px"><button class="btn sm" data-t="add">${bi("plus")}Line</button><span class="muted small">Numbers; several in one slot separated by spaces. A rotation row holds players who change between lines. ${esc(T.mode || "")} (Game settings › Rink and play).</span></div></div>
        ${T.roster.length ? `<div class="pane"><h2>Match record · reference</h2><div class="row">${T.roster.map(r => `<span class="tag">#${esc(r.num)} ${esc(r.name || "")}${r.type === "G" || r.type === "goalie" ? " (G)" : ""}</span>`).join("")} </div></div>` : ""}`;
    },
    input(el) {
      if (el.dataset.player != null) {
        T.squad.change(el);
        if (el.dataset.field !== "num") rerenderTool();
        else for (const cell of document.querySelectorAll("[data-occupants]")) {
          const [i,s] = cell.dataset.occupants.split("-");
          cell.textContent = T.squad.occupants(+i,s).map(p => "#" + p.num).join(" ");
        }
        return;
      }
      if (el.dataset.ln == null) return;
      const ln = T.lines[+el.dataset.ln], s = el.dataset.slot;
      if (s === "extra") {
        ln.extra = el.checked;
        if (el.checked) ln.name = "Rotation";
        else delete ln.name;
        rerenderTool();
      } else {
        const v = el.value.trim().split(/\s+/).filter(Boolean);
        if (!v.length) delete ln[s];
        else ln[s] = v.length === 1 ? v[0] : v;
      }
    },
    async act(a, el) {
      try {
        if (a === "add") T.lines.push({});
        if (a === "del") T.squad.removeLine(+el.dataset.i);
        if (a === "refresh") T.squad.refresh(await api("roster?team=" + activeTeam));
        return true;
      } catch (e) { toast(e.message, true); return false; }
    },
    save: g => api("tool/lineup", {game:g.id, ...T.squad.payload()}),
  },
  board: {
    title: "Scoreboard area", back: "#tools/scoreboard",
    async load(g) { const d = await api(`tool/board?game=${g.id}`); T.v = d.video; T.fps = d.video.fps; T.f = d.frame; T.box = d.area?.box || null; T.kind = d.area?.kind || "digits"; T.W = d.video.src_width; T.test = null; },
    view() {
      const s = 1280 / T.W, b = T.box;
      return `<div class="tool"><div><div class="stage" id="boardstage"><img src="${fr(T.f)}" draggable="false"><svg viewBox="0 0 1280 720" preserveAspectRatio="none">${b ? `<rect x="${b[0] * s}" y="${b[1] * s}" width="${b[2] * s}" height="${b[3] * s}" fill="none" stroke="#f2c14e" stroke-width="2" stroke-dasharray="6 4"/>` : ""}</svg></div>
        <div class="row" style="margin-top:8px"><button class="btn sm" data-t="prev">${bi("chevron-left")}Earlier frame</button><button class="btn sm" data-t="next">Later frame${bi("chevron-right")}</button></div></div>
        <div class="side"><b>Drag a box around the scoreboard</b><span class="muted small">clock, score and period inside; a little margin is fine</span>
        <label class="f">Board type<select data-tsel="kind"><option value="digits" ${T.kind === "digits" ? "selected" : ""}>Digits (score, period, clock)</option><option value="panel" ${T.kind === "panel" ? "selected" : ""}>Small panel (clock running / stopped)</option><option value="none" ${T.kind === "none" ? "selected" : ""}>No scoreboard in the picture</option></select></label>
        ${T.kind === "none" ? `<span class="muted small">No box needed. The clock then runs through each play period; mark where it stops (goals, timeouts, penalties) in Tools › Clock stops and goals. With a match record, its goals and penalties are jump targets there.</span>` : ""}
        <button class="btn sm" data-t="test" ${b ? "" : "disabled"}>${bi("search")}Test reading</button><span class="muted small">${T.test === null ? "" : T.test ? "Readable: " + T.test : "Not readable here"}</span></div></div>`;
    },
    down(e) { const st = $("boardstage"); if (!st || !e.target.closest("#boardstage")) return false; const r = st.getBoundingClientRect(), s = T.W / r.width; T.drag = [(e.clientX - r.left) * s, (e.clientY - r.top) * s, r, s]; return false; },
    up(e) { if (!T.drag) return false; const [x0, y0, r, s] = T.drag; T.drag = null; const x1 = (e.clientX - r.left) * s, y1 = (e.clientY - r.top) * s; if (Math.abs(x1 - x0) > 8 && Math.abs(y1 - y0) > 8) { T.box = [Math.round(Math.min(x0, x1)), Math.round(Math.min(y0, y1)), Math.round(Math.abs(x1 - x0)), Math.round(Math.abs(y1 - y0))]; T.test = null; } return true; },
    async act(a, el) { if (a === "prev") T.f = Math.max(0, T.f - 30 * T.fps); if (a === "next") T.f += 30 * T.fps; if (a === "test") { toast("Reading a few frames…"); const d = await call("tool/board", { game: game().id, box: T.box, test: true }); T.test = d ? (d.kind || false) : null; } return true; },
    sel(el) { T[el.dataset.tsel] = el.value; return true; },
    save: g => T.kind === "none" ? api("tool/board", { game: g.id, kind: "none" }) : T.box ? api("tool/board", { game: g.id, box: T.box, kind: T.kind }) : Promise.reject(new Error("drag a box first")),
  },
  stops: {
    title: "Clock stops and goals", back: "#tools/stops",
    async load(g) { const d = await api(`tool/stops?game=${g.id}`); T.v = d.video; T.fps = d.fps; T.stops = d.stops; T.types = d.types; T.ch = {}; T.i = T.stops.findIndex(s => !s.type); if (T.i < 0) T.i = 0; T.flash = d.flash_goals; },
    view() {
      const s = T.stops[T.i];
      setTimeout(() => s && seek(s.start - 4 * T.fps));
      const typeOf = x => T.ch[`${x.k},${x.j}`] ?? x.type;
      return `<div class="tool"><div><div class="stage">${videoPlayer(T.v)}</div>
        <div class="row" style="margin-top:8px"><button class="btn sm" data-t="prevs">${bi("chevron-left")}Previous stop</button><button class="btn sm" data-t="nexts">Next stop${bi("chevron-right")}</button><button class="btn sm ghost" data-t="tostart">Stop start</button><button class="btn sm ghost" data-t="toend">Stop end</button></div></div>
        <div class="side">${s ? `<b>Stop ${T.i + 1} of ${T.stops.length} · period ${s.period}</b><span class="muted small">${tstr(s.start, T.fps)} – ${tstr(s.end, T.fps)} video time, ${s.seconds} s</span>
          <div class="row">${T.types.map(t => `<button class="btn sm ${typeOf(s) === t ? "primary" : ""}" data-t="type" data-v="${t}">${t}</button>`).join("")}</div>` : "No stops"}
          ${T.flash.length ? `<h2>Goals on Floorballflash</h2>${T.flash.map(x => `<span class="muted small">period ${x.period}, ${x.game_s != null ? tstr(x.game_s, 1) : ""} · ${x.team === "own" ? "us" : "them"}${x.scorer ? " · #" + esc(x.scorer) : ""}</span>`).join("")}` : ""}</div></div>
        <div class="pane" style="margin-top:12px"><table><tr><th>#</th><th>Period</th><th>At</th><th>Length</th><th>Type</th></tr>${T.stops.map((x, i) => `<tr class="${i === T.i ? "sel" : ""}"><td><a href="#" data-t="go" data-i="${i}">${i + 1}</a></td><td>${x.period}</td><td>${tstr(x.start, T.fps)}</td><td>${x.seconds} s</td><td>${typeOf(x) ? esc(typeOf(x)) : '<span class="muted">?</span>'}</td></tr>`).join("")}</table></div>`;
    },
    act(a, el) {
      const s = T.stops[T.i];
      if (a === "type" && s) { T.ch[`${s.k},${s.j}`] = el.dataset.v; T.i = Math.min(T.stops.length - 1, T.i + 1); }
      if (a === "prevs") T.i = Math.max(0, T.i - 1);
      if (a === "nexts") T.i = Math.min(T.stops.length - 1, T.i + 1);
      if (a === "go") T.i = +el.dataset.i;
      if (a === "tostart" && s) { seek(s.start - 2 * T.fps); return false; }
      if (a === "toend" && s) { seek(s.end - 2 * T.fps); return false; }
      return true;
    },
    save: g => api("tool/stops", { game: g.id, types: T.ch, done: T.stops.every(x => T.ch[`${x.k},${x.j}`] ?? x.type) }),
  },
  color_groups: {      // #5: named before the overnight run
    title: "Color groups", back: "#tools/color_groups",
    async load(g) { const d = await api(`tool/color_groups?game=${g.id}`); T.gr = d.groups; T.names = d.names; T.named = d.named; T.info = d; },
    view() {
      return `<div class="pane"><p class="muted" style="margin:0 0 12px">${T.info.people} people on ${T.info.frames} frames, in ${T.gr.length} color groups. Give each group a name:
        <b>us</b> (IBKW, also our goalie), <b>them</b> (the opponent and their goalie), <b>ref</b> (referees) or <b>unclear</b> (spectators, mixed groups).
        The overnight run then puts every player into these groups.</p>
        <div class="form">${T.gr.map((x, i) => `<div><div style="height:70px;border-radius:8px;background:${x.color};margin-bottom:8px"></div>
        <select data-gi="${i}">${T.names.map(n => `<option ${n === x.name ? "selected" : ""}>${n}</option>`).join("")}</select><div class="muted small" style="margin-top:4px">group ${i} · ${Math.round(x.share * 100)} %${x.how ? " · " + esc(x.how) : ""}</div></div>`).join("")}</div></div>
        <div class="pane"><h2>People per group (row = group)</h2><img src="${media("color_sheet")}&t=${Date.now()}" style="width:100%;border-radius:8px"></div>`;
    },
    input(el) { if (el.dataset.gi) T.gr[+el.dataset.gi].name = el.value; },
    save: g => api("tool/color_groups", { game: g.id, names: T.gr.map(x => x.name) }),
  },
  team_groups: {
    title: "Color groups", back: "#tools/identify",
    async load(g) { const d = await api(`tool/team_groups?game=${g.id}`); T.gr = d.groups; T.names = d.names; T.sheet = d.sheet; },
    view() {
      return `<div class="pane"><div class="form">${T.gr.map((x, i) => `<div><div style="height:70px;border-radius:8px;background:${x.color};margin-bottom:8px"></div>
        <select data-gi="${i}">${T.names.map(n => `<option ${n === x.name ? "selected" : ""}>${n}</option>`).join("")}</select><div class="muted small" style="margin-top:4px">group ${i}${x.share != null ? " · " + Math.round(x.share * 100) + " %" : ""}${x.how ? " · " + esc(x.how) : ""}</div></div>`).join("")}</div></div>
        ${T.sheet ? `<div class="pane"><h2>Players per group (row = group)</h2><img src="${media("team_sheet")}&t=${Date.now()}" style="width:100%;border-radius:8px"></div>` : ""}`;
    },
    input(el) { if (el.dataset.gi) T.gr[+el.dataset.gi].name = el.value; },
    save: g => api("tool/team_groups", { game: g.id, names: T.gr.map(x => x.name) }),
  },
  review_ids: {
    title: "Check player IDs", back: "#tools/review_ids",
    async load(g) { const d = await api(`tool/review_ids?game=${g.id}`); Object.assign(T, d); T.ch = {}; T.filter = T.filter || "check"; T.sel = null; T.fps = d.fps; },
    view() {
      const lab = t => (T.ch[t.track_id]?.label ?? T.decisions[t.track_id]?.label ?? t.label);
      const done = t => t.track_id in T.ch || t.track_id in T.decisions;
      let list = T.tracks.filter(t => t.seconds >= 2);
      // #23b / #15: unsure = everything Apply would leave unlabeled (or flagged), bench tracks apart
      const nums = new Set(T.numbers);
      const willLabel = t => nums.has(t.label) && (t.p >= 0.9 || t.team === "us") || (t.label === "00" && t.p >= 0.9);
      const unsure = t => (t.bench ?? 0) < 0.8 && (["?", "x"].includes(t.label) || t.switch || (t.team === "us" && !willLabel(t)));
      const nTodo = list.filter(t => !done(t) && unsure(t)).length;
      if (T.filter === "check") list = list.filter(unsure);
      if (T.filter === "todo") list = list.filter(t => !done(t) && unsure(t));
      if (T.filter === "bench") list = list.filter(t => (t.bench ?? 0) >= 0.8);
      if (T.filter === "check" || T.filter === "todo") list.sort((a, b) => (done(a) - done(b)) || ((a.label === "00") - (b.label === "00")) || (b.seconds * (1 - (b.bench ?? 0)) - a.seconds * (1 - (a.bench ?? 0))));
      if (T.filter === "low") list = list.filter(t => t.p < 0.9 && /^\d+$/.test(t.label) && t.label !== "00");
      if (T.filter.startsWith("#")) list = list.filter(t => lab(t) === T.filter.slice(1));
      list = list.slice(0, 400);
      const s = T.tracks.find(t => t.track_id === T.sel);
      return `<div class="row" style="margin-bottom:10px"><span class="tag">${T.tracks.length} tracks</span><span class="tag">${Object.keys(T.decisions).length + Object.keys(T.ch).length} checked</span><span class="tag ${nTodo ? "" : "ok"}">${nTodo} unsure left</span><span class="spacer"></span>
        <select data-tsel="filter"><option value="check" ${T.filter === "check" ? "selected" : ""}>Unsure (to look at)</option><option value="todo" ${T.filter === "todo" ? "selected" : ""}>Unsure, not checked yet</option><option value="low" ${T.filter === "low" ? "selected" : ""}>Our numbers below 90 %</option><option value="all" ${T.filter === "all" ? "selected" : ""}>All ≥ 2 s</option><option value="bench" ${T.filter === "bench" ? "selected" : ""}>At the bench</option>${T.numbers.map(n => `<option value="#${n}" ${T.filter === "#" + n ? "selected" : ""}>#${n}</option>`).join("")}<option value="#00" ${T.filter === "#00" ? "selected" : ""}>opponents (00)</option></select></div>
        <div class="tool"><div class="gal">${list.map(t => `<div class="t ${t.track_id === T.sel ? "sel" : ""}" data-tr="${t.track_id}"><img loading="lazy" src="${media("thumbs", t.track_id + ".jpg")}"><div><b class="${done(t) ? "d" : lab(t) === "?" ? "q" : ""}">${esc(lab(t))}</b><span class="muted">${t.seconds} s${t.switch ? " ⚠" : ""}</span></div>${t.blocked && lab(t) === "?" ? `<div class="muted small" title="${esc(t.blocked)}">${esc(String(t.blocked).slice(0, 28))}</div>` : ""}</div>`).join("")}</div>
        <div class="side">${s ? TOOLS.review_ids.side(s, lab) : '<span class="muted">Click a track</span>'}</div></div>`;
    },
    segs(t, lab) {   // [[from frame, label], ...] of a track: changed here, decided earlier, or one piece
      const info = T.info?.[t.track_id];
      return T.ch[t.track_id]?.segs || T.decisions[t.track_id]?.segs || [[info?.ts ?? t.start, lab(t)]];
    },
    side(s, lab) {
      const info = T.info?.[s.track_id];
      const segs = TOOLS.review_ids.segs(s, lab);
      const si = Math.min(T.segi || 0, segs.length - 1);
      const prop = info?.proposed?.length > 1 ? info.proposed : null;
      const cur = segs.length > 1 ? segs[si][1] : lab(s);
      return `<b>Track ${s.track_id} · ${tstr(s.start, T.fps)} · ${s.seconds} s</b><video id="clip" class="vid" src="${media("review_clips", s.track_id + ".mp4")}" autoplay loop muted controls></video>
          <span class="muted small">proposal ${esc(s.label)} (${Math.round(s.p * 100)} %), next ${esc(s.second)} (${Math.round(s.p2 * 100)} %)${s.switch ? "<br>⚠ " + esc(s.switch) : ""}${s.blocked ? "<br>not given: " + esc(s.blocked) : ""}</span>
          ${segs.length > 1 ? `<div class="items">${segs.map(([f, l], i) => `<div class="item ${i === si ? "sel" : ""}" style="cursor:pointer;${i === si ? "background:var(--hl2)" : ""}" data-t="seg" data-i="${i}"><b>${i + 1}</b><div>from ${info ? "clip " + ((f - info.f0) / info.fps).toFixed(1) + " s" : tstr(f, T.fps)}</div><span>${esc(l)}</span></div>`).join("")}</div>` : ""}
          <div class="row"><button class="btn sm" data-t="split" ${info ? "" : "disabled"}>${bi("scissors")}Split at the playhead</button>
            ${prop ? `<button class="btn sm ghost" data-t="useprop" title="${esc(prop.map(([f, l]) => tstr(f, T.fps) + " " + l).join(", "))}">Use the proposed split (${prop.length})</button>` : ""}
            ${segs.length > 1 ? `<button class="btn sm ghost" data-t="unsplit">${bi("arrow-counterclockwise")}One piece</button>` : ""}</div>
          <div class="row">${T.numbers.concat(["00", "rr", "x", "?"]).map(n => `<button class="btn sm ${cur === n ? "primary" : ""}" data-t="set" data-v="${n}">${n === "x" ? "two players" : n === "rr" ? "ref / other" : n}</button>`).join("")}</div>
          <span class="muted small">${segs.length > 1 ? `Labels go to piece ${si + 1}; click a piece to choose it.` : "Type a number + Enter, or click."} x = two players in the track (stays unlabeled).</span>`;
    },
    setLabel(v) {
      const s = T.tracks.find(t => t.track_id === T.sel); if (!s) return;
      const lab = t => (T.ch[t.track_id]?.label ?? T.decisions[t.track_id]?.label ?? t.label);
      const segs = TOOLS.review_ids.segs(s, lab).map(x => [...x]);
      if (segs.length > 1) { segs[Math.min(T.segi || 0, segs.length - 1)][1] = v; T.ch[T.sel] = { label: segs[0][1], segs, sw_ok: true }; T.segi = Math.min((T.segi || 0) + 1, segs.length - 1); }
      else T.ch[T.sel] = { label: v, sw_ok: true };
    },
    click(e) {
      const t = e.target.closest("[data-tr]"); if (!t) return false;
      T.sel = +t.dataset.tr; T.typed = ""; T.segi = 0; T.info = T.info || {};
      const id = T.sel;
      if (!T.info[id]) api(`tool/review_track?game=${encodeURIComponent(game().id)}&track=${id}`).then(d => { T.info[id] = d; if (T.sel === id) rerenderTool(); }).catch(() => {});
      return true;
    },
    act(a, el) {
      const s = T.tracks.find(t => t.track_id === T.sel); if (!s) return true;
      const lab = t => (T.ch[t.track_id]?.label ?? T.decisions[t.track_id]?.label ?? t.label);
      const info = T.info?.[s.track_id];
      if (a === "set") TOOLS.review_ids.setLabel(el.dataset.v);
      if (a === "seg") { T.segi = +el.dataset.i; const sg = TOOLS.review_ids.segs(s, lab)[T.segi], v = $("clip"); if (v && info && sg) { v.currentTime = Math.max(0, (sg[0] - info.f0) / info.fps); v.pause(); } }
      if (a === "split" && info) {
        const v = $("clip"); const f = info.f0 + Math.round((v ? v.currentTime : 0) * info.fps);
        if (f <= info.ts || f > info.te) { toast("move the clip to a moment inside the track first", true); return false; }
        const segs = TOOLS.review_ids.segs(s, lab).map(x => [...x]);
        if (segs.some(x => x[0] === f)) return false;
        segs.push([f, "?"]); segs.sort((x, y) => x[0] - y[0]);
        T.ch[s.track_id] = { label: segs[0][1], segs, sw_ok: true }; T.segi = segs.findIndex(x => x[0] === f);
      }
      if (a === "useprop" && info) { T.ch[s.track_id] = { label: info.proposed[0][1], segs: info.proposed.map(x => [...x]), sw_ok: true }; T.segi = 0; }
      if (a === "unsplit") { T.ch[s.track_id] = { label: lab(s), sw_ok: true }; T.segi = 0; }
      return true;
    },
    key(e) { if (T.sel == null || e.target.closest("input,select")) return false; if (/^[0-9]$/.test(e.key)) { T.typed = (T.typed || "") + e.key; toast("#" + T.typed); return false; } if (e.key === "Enter" && T.typed) { TOOLS.review_ids.setLabel(T.typed === "0" ? "00" : T.typed); T.typed = ""; return true; } return false; },
    sel(el) { T[el.dataset.tsel] = el.value; },
    save: g => api("tool/review_ids", { game: g.id, decisions: T.ch }),
  },
  label_issues: {
    title: "Label issues", back: "#tools/label_issues",
    async load(g) { const d = await api(`tool/label_issues?game=${g.id}`); T.v = d.video; T.fps = d.fps; T.iss = d.issues; T.labels = d.labels; T.i = 0; T.dec = {}; },
    view() {
      const s = T.iss[T.i];
      setTimeout(() => s && seek(s.f0 - 2 * T.fps));
      return `<div class="tool"><div><div class="stage">${videoPlayer(T.v)}</div></div>
        <div class="side">${s ? `<b>Issue ${s.issue} of ${T.iss.length}: ${esc(s.kind)} · #${esc(s.label)}</b><span class="muted small">${tstr(s.f0, T.fps)} · ${s.seconds} s<br>${esc(s.info)}</span>
          <h2>Tracks</h2>${String(s.tracks).split(" ").map(t => `<div class="row"><span>track ${t}</span><input type="text" style="width:70px;height:30px" data-relabel="${t}" value="${esc(T.labels[t] ?? "")}"></div>`).join("")}
          <div class="row"><button class="btn sm" data-t="ok">${bi("check")}Not a problem</button><button class="btn sm primary" data-t="fix">${bi("save")}Save labels</button></div>
          <div class="row"><button class="btn sm ghost" data-t="prev">${bi("chevron-left")}</button><button class="btn sm ghost" data-t="next">${bi("chevron-right")}</button></div>` : "No issues"}</div></div>
        <div class="pane" style="margin-top:12px"><table><tr><th>#</th><th>Check</th><th>Number</th><th>At</th><th>Length</th><th></th></tr>${T.iss.map((x, i) => `<tr class="${i === T.i ? "sel" : ""}"><td><a href="#" data-t="go" data-i="${i}">${x.issue}</a></td><td>${esc(x.kind)}</td><td>${esc(x.label)}</td><td>${tstr(x.f0, T.fps)}</td><td>${x.seconds} s</td><td>${T.dec[i] || ""}</td></tr>`).join("")}</table></div>`;
    },
    async act(a, el) {
      const s = T.iss[T.i];
      if (a === "go") T.i = +el.dataset.i;
      if (a === "prev") T.i = Math.max(0, T.i - 1);
      if (a === "next") T.i = Math.min(T.iss.length - 1, T.i + 1);
      if ((a === "ok" || a === "fix") && s) {
        const relabel = {};
        if (a === "fix") for (const inp of document.querySelectorAll("[data-relabel]")) if ((T.labels[inp.dataset.relabel] ?? "") !== inp.value.trim()) relabel[inp.dataset.relabel] = inp.value.trim();
        const d = await call("tool/label_issues", { game: game().id, issue: s, decision: a === "ok" ? "ok" : "fixed", relabel }, a === "ok" ? "Marked as fine" : "Labels saved");
        if (d) { Object.assign(T.labels, relabel); T.dec[T.i] = a === "ok" ? "ok" : "fixed"; T.i = Math.min(T.iss.length - 1, T.i + 1); }
      }
      return true;
    },
    save: g => api("tool/label_issues", { game: g.id, done: true }),
  },
};

// precise rink: click known floor markings one after the other; the fit (server) moves the rink corners
TOOLS.calibrate = {
  title: "Precise rink", back: "#tools/calibrate",
  async load(g) {
    const d = await api(`tool/calibrate?game=${g.id}`);
    Object.assign(T, { v: d.video, fps: d.video.fps, f: d.frame, W: d.video.src_width, P: d.points, clicks: d.clicks, fit: d, grid: false, saved: d.saved, origin: d.origin });
    T.cur = 0; while (T.clicks[T.cur] && T.cur < T.P.length - 1) T.cur++;
    T.full = new Image(); T.full.src = this.url(true);
  },
  view() {
    const s = 1280 / T.W, H = Math.round(1280 * (T.v.height / T.v.width)), F = T.fit, p = T.P[T.cur];
    const pl = pts => pts.map(q => `${q[0] * s},${q[1] * s}`).join(" ");
    const col = k => { const e = F.errors[k] ?? 0; return e < 0.15 ? "#5fd38d" : e < 0.4 ? "#f2a33a" : "#ff5a5a"; };
    const ex = F.expected[T.cur], cl = T.clicks[T.cur];
    const worst = Object.entries(F.errors).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return `<div class="tool"><div><div class="stage" id="calstage" style="cursor:crosshair"><img src="${this.url(false)}" draggable="false"><svg viewBox="0 0 1280 ${H}" preserveAspectRatio="none">
      ${T.grid ? F.grid.map(g => `<polyline points="${pl(g)}" fill="none" stroke="#aaa" stroke-width="1" opacity=".7"/>`).join("") : ""}
      ${F.lines.map(g => `<polyline points="${pl(g)}" fill="none" stroke="#4ee6f0" stroke-width="1.2"/>`).join("")}
      ${Object.entries(T.clicks).map(([k, c]) => `<circle cx="${c[0] * s}" cy="${c[1] * s}" r="4" fill="${col(k)}"/>`).join("")}
      ${ex ? `<circle cx="${ex[0] * s}" cy="${ex[1] * s}" r="13" fill="none" stroke="#ff4040" stroke-width="2"/>` : ""}
      ${cl ? `<circle cx="${cl[0] * s}" cy="${cl[1] * s}" r="8" fill="none" stroke="#ffe600" stroke-width="2"/>` : ""}</svg></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-t="prevf">${bi("chevron-left")}Earlier frame</button><button class="btn sm" data-t="nextf">Later frame${bi("chevron-right")}</button><button class="btn sm ghost" data-t="grid">${bi("grid-3x3")}${T.grid ? "Hide" : "Show"} 5 m grid</button>${this.extra ? this.extra() : ""}</div></div>
      <div class="side"><canvas id="calmag" width="276" height="276" style="border-radius:8px;background:#0b0710;cursor:crosshair"></canvas>
        <b>Point ${T.order ? T.order.indexOf(T.cur) + 1 : T.cur + 1} of ${T.P.length}: ${esc(p.name)}</b><span class="muted small">${p.line ? `Anywhere on this line (${p.line[0].join(", ")} m to ${p.line[1].join(", ")} m): click a spot where it is clearly visible; the ring only marks its middle` : `${p.m[0]} m, ${p.m[1]} m from the ${T.origin || "front-left corner"}`}${cl ? " · clicked" + (F.errors[T.cur] != null ? `, ${Math.round(F.errors[T.cur] * 100)} cm off the fit` : "") : ""}. The red ring is where the fit expects it: click the real spot (outer corner of a line), or skip it if it isn't visible.</span>
        <div class="row"><button class="btn sm ghost" data-t="back">${bi("chevron-left")}Back</button><button class="btn sm ghost" data-t="skip">Skip${bi("chevron-right")}</button><button class="btn sm ghost" data-t="del" ${cl ? "" : "disabled"}>${bi("x-lg")}Remove</button></div>
        <span>${Object.keys(T.clicks).length} clicked${F.mean != null ? ` · mean error ${Math.round(F.mean * 100)} cm, max ${Math.round(F.max * 100)} cm` : ""}</span>
        <span class="muted small">The errors mean a lot from about 8 well-spread points on. Big ones are usually a misclick: go to the point and click again.</span>
        ${worst.length ? `<div class="kv">${worst.map(([k, e]) => `<span>${Math.round(e * 100)} cm</span><span><a href="#" data-t="go" data-i="${k}">${esc(T.P[k].name)}</a></span>`).join("")}</div>` : ""}
        <span class="muted small">Point the mouse at the spot, then click in the magnifier for a 4× finer place. Keys: arrows nudge the point (shift: 5 px), n / b next / back, x remove, g grid.</span></div></div>`;
  },
  async refit(saveIt) {
    const d = await api("tool/calibrate", { game: game().id, clicks: T.clicks, frame: T.f, save: !!saveIt });
    T.fit = d; return d;
  },
  next() { let k = T.cur + 1; while (k < T.P.length && T.clicks[k]) k++; if (k < T.P.length) T.cur = k; },
  click(e) {
    const st = $("calstage"), mag = e.target.closest("#calmag");
    if (mag && T.magc) {      // in the magnifier: 4x finer than on the picture
      const r = mag.getBoundingClientRect(), z = 4 * r.width / mag.width;
      T.clicks[T.cur] = [Math.round((T.magc[0] + (e.clientX - r.left - r.width / 2) / z) * 10) / 10, Math.round((T.magc[1] + (e.clientY - r.top - r.height / 2) / z) * 10) / 10];
    } else {
      if (!st || !e.target.closest("#calstage")) return false;
      const r = st.getBoundingClientRect(), s = T.W / r.width;
      T.clicks[T.cur] = [Math.round((e.clientX - r.left) * s * 10) / 10, Math.round((e.clientY - r.top) * s * 10) / 10];
    }
    this.next();
    this.refit().then(rerenderTool).catch(err => toast(err.message, true));
    return true;
  },
  move(e) {
    const st = $("calstage"), c = $("calmag"); if (!st || !c || !T.full?.complete) return;
    if (!e.target.closest("#calstage")) return;
    const r = st.getBoundingClientRect(), s = T.W / r.width, x = (e.clientX - r.left) * s, y = (e.clientY - r.top) * s;
    T.magc = [x, y];
    const z = 4, half = c.width / z / 2, k = T.full.naturalWidth / T.W, ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = "#0b0710"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(T.full, (x - half) * k, (y - half) * k, 2 * half * k, 2 * half * k, 0, 0, c.width, c.height);
    ctx.strokeStyle = "#ffe600"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c.width / 2, 0); ctx.lineTo(c.width / 2, c.height); ctx.moveTo(0, c.height / 2); ctx.lineTo(c.width, c.height / 2); ctx.stroke();
  },
  async act(a, el) {
    if (a === "prevf" || a === "nextf") { T.f = Math.max(0, T.f + (a === "prevf" ? -this.stepF : this.stepF) * T.fps); T.full = new Image(); T.full.src = this.url(true); }
    if (a === "grid") T.grid = !T.grid;
    if (a === "back") T.cur = Math.max(0, T.cur - 1);
    if (a === "skip") T.cur = Math.min(T.P.length - 1, T.cur + 1);
    if (a === "go") T.cur = +el.dataset.i;
    if (a === "del") { delete T.clicks[T.cur]; await this.refit(); }
    return true;
  },
  key(e) {
    if (e.target.closest("input,select,textarea")) return false;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], c = T.clicks[T.cur];
    if (d && c) {    // nudge the current point (shift: 5 px)
      e.preventDefault(); const m = e.shiftKey ? 5 : 1; c[0] = Math.round((c[0] + d[0] * m) * 10) / 10; c[1] = Math.round((c[1] + d[1] * m) * 10) / 10;
      this.refit().then(rerenderTool); return false;
    }
    const k = { n: "skip", b: "back", g: "grid", x: "del" }[e.key]; if (!k) return false;
    this.act(k).then(rerenderTool); return false;
  },
  async save(g) { if (Object.keys(T.clicks).length < 4) throw new Error("click at least 4 points (8 or more, well spread, is better)"); const d = await this.refit(true); setTimeout(() => toast(`Saved. A pixel now lands on average ${Math.round(d.moved[0] * 100)} cm (max ${Math.round(d.moved[1] * 100)} cm) elsewhere on the rink than with the rink corners.`), 300); },
  url(full) { return full ? fr(T.f, T.W) + "&src=video" : fr(T.f); },
  stepF: 60,
};
// second camera: the same editor on its fisheye picture, one recording piece at a time
TOOLS.altcam_calibrate = Object.assign(Object.create(TOOLS.calibrate), {
  title: "Extra cameras: rink markings", back: "#tools/altcam_calibrate", stepF: 30,
  async load(g, piece = 0) {
    const d = await api(`tool/altcam?game=${g.id}&piece=${piece}`);
    Object.assign(T, { v: d.video, fps: d.video.fps, f: d.frame, W: d.video.width, P: d.points, clicks: d.clicks, fit: d, grid: false, saved: d.saved, piece: d.piece, pieces: d.pieces, lens: false,
      order: d.order || d.points.map((_, i) => i), role: d.role, roles: d.roles });
    T.cur = T.order.find(i => !T.clicks[i]) ?? T.order[0];      // #42d: in the order that suits the camera position
    T.full = new Image(); T.full.src = this.url(true);
  },
  url(full) { return fr(T.f, full ? T.W : 1280) + "&src=alt_video"; },
  extra() {
    return (T.pieces.length > 1 ? `<span class="seg">${T.pieces.map((_, i) => `<button data-t="piece" data-i="${i}" class="${i === T.piece ? "on" : ""}">Piece ${i + 1}</button>`).join("")}</span>` : "")
      + `<button class="btn sm ghost" data-t="lens">${bi(T.lens ? "check-square" : "square")}Refine the lens too</button>`
      + (T.roles ? `<span class="muted small" style="margin-left:6px">Point order for a camera ${esc(T.roles[T.role] || T.role)} (Game settings › Extra cameras)</span>` : "");
  },
  async refit(saveIt) {
    const d = await api("tool/altcam", { game: game().id, piece: T.piece, clicks: T.clicks, frame: T.f, lens: T.lens, save: !!saveIt });
    T.fit = d; return d;
  },
  next() { const o = T.order, j = o.indexOf(T.cur); const k = o.slice(j + 1).find(i => !T.clicks[i]); if (k != null) T.cur = k; },
  async act(a, el) {
    if (a === "back" || a === "skip") { const o = T.order, j = o.indexOf(T.cur); T.cur = o[Math.max(0, Math.min(o.length - 1, j + (a === "back" ? -1 : 1)))]; return true; }
    if (a === "piece") { if (+el.dataset.i !== T.piece) await this.load(game(), +el.dataset.i); return true; }
    if (a === "lens") { T.lens = !T.lens; await this.refit(); return true; }
    return TOOLS.calibrate.act.call(this, a, el);
  },
  async save(g) {
    if (Object.keys(T.clicks).length < 4) throw new Error("click at least 4 points (8 or more, well spread, is better)");
    const d = await this.refit(true);
    setTimeout(() => toast(`Saved piece ${T.piece + 1}: camera at ${d.camera_m.join(", ")} m${d.moved != null ? `, moved ${Math.round(d.moved * 100)} cm` : ""}.`), 300);
  },
});
document.addEventListener("mousemove", e => { const tl = curTool(); if (tl?.move) tl.move(e); });

// full-window editors (their own page; back to the Studio from their header)
TOOLS.shots = { title: "Shot tagging", page: g => `/shots.html?game=${encodeURIComponent(g.id)}${g.alt?.use_for_shots ? "&alt=1" : ""}` };
TOOLS.label_issues_old = TOOLS.label_issues;   // #21: the keyboard reviewer page replaces it
TOOLS.label_issues = { title: "Label issues", page: g => `/issues.html?game=${encodeURIComponent(g.id)}` };
TOOLS.stops_old = TOOLS.stops;      // #7: the clock tool is the full-window page (port of clock_edit.py)
TOOLS.stops = { title: "Clock stops and goals", page: g => `/clock.html?game=${encodeURIComponent(g.id)}` };
TOOLS.flash_edit = {
  title: "Match record (Floorballflash)", back: "#tools/flash",
  async load(g) { const d = await api(`tool/flash?game=${g.id}`); T.goals = d.goals; T.pens = d.penalties; },
  view() {
    const mm = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;
    const inp = (k, i, f, v, w = 70) => `<input type="text" style="width:${w}px" data-fe="${k}.${i}.${f}" value="${esc(v ?? "")}">`;
    const tsel = (k, i, v) => `<select data-fe="${k}.${i}.team"><option value="own" ${v === "own" ? "selected" : ""}>${esc(game().us?.short || G.us?.short || G.team.short)}</option><option value="opp" ${v === "opp" ? "selected" : ""}>${esc(game().opponent.short)}</option></select>`;
    return `<div class="pane"><h2>Goals</h2><table><tr><th>Period</th><th>Time</th><th>Team</th><th>Scorer</th><th>Assist</th><th></th></tr>${T.goals.map((x, i) => `<tr><td>${inp("goals", i, "period", x.period, 40)}</td><td>${inp("goals", i, "time", mm(x.game_s), 60)}</td><td>${tsel("goals", i, x.team)}</td><td>${inp("goals", i, "scorer", x.scorer)}</td><td>${inp("goals", i, "assist", x.assist)}</td><td class="muted small">${esc(x.edited || "")}</td></tr>`).join("")}</table>
      <div class="row" style="margin-top:6px"><button class="btn sm ghost" data-t="addgoal">${bi("plus")}Goal</button></div>
      <h2>Penalties</h2><table><tr><th>Period</th><th>Time</th><th>Team</th><th>Player</th><th>Minutes</th><th></th></tr>${T.pens.map((x, i) => `<tr><td>${inp("pens", i, "period", x.period, 40)}</td><td>${inp("pens", i, "time", mm(x.game_s), 60)}</td><td>${tsel("pens", i, x.team)}</td><td>${inp("pens", i, "player", x.player)}</td><td>${inp("pens", i, "minutes", x.minutes, 40)}</td><td class="muted small">${esc(x.edited || "")}</td></tr>`).join("")}</table>
      <div class="row" style="margin-top:6px"><button class="btn sm ghost" data-t="addpen">${bi("plus")}Penalty</button></div>
      <p class="muted small">Time = game clock (mm:ss) of the goal / penalty. Save keeps your changes even when the data is fetched again; afterwards rerun Game data so the stats use them.</p></div>`;
  },
  input(el) { const [k, i, f] = el.dataset.fe.split("."); const r = (k === "goals" ? T.goals : T.pens)[+i]; if (f === "time") { const m = el.value.match(/(\d+):(\d+)/); if (m) r.game_s = +m[1] * 60 + +m[2]; } else r[f] = f === "period" || f === "minutes" ? +el.value : el.value; },
  act(a) { if (a === "addgoal") T.goals.push({ team: "own", period: 1, game_s: 0, scorer: "", assist: "" }); if (a === "addpen") T.pens.push({ team: "opp", period: 1, game_s: 0, player: "", minutes: 2 }); return true; },
  save: g => api("tool/flash", { game: g.id, goals: T.goals, penalties: T.pens }),
};
// match record by hand (no Floorballflash): same file as the import, every reader works the same
TOOLS.manual = {
  title: "Match record by hand", back: "#tools/flash",
  async load(g) { const d = await api(`tool/manual?game=${g.id}`); T.d = d;
    const txt = rs => (rs || []).map(r => [r.num || "", r.name || "", r.type === "G" ? "G" : ""].join(" ").replace(/\s+/g, " ").trim()).join("\n");
    T.r1 = txt(d.roster); T.r2 = txt(d.roster_them); },
  view() {
    const d = T.d, us = d.us, th = d.them;
    const f = (k, lab, v, type = "text", extra = "") => `<label class="f">${lab}<input type="${type}" data-md="${k}" value="${esc(v ?? "")}" ${extra}></label>`;
    const tsel = (k, i, v) => `<select data-mr="${k}.${i}.team"><option value="own" ${v === "own" ? "selected" : ""}>${esc(us.short || "Us")}</option><option value="opp" ${v === "opp" ? "selected" : ""}>${esc(th.short || "Them")}</option></select>`;
    const inp = (k, i, fl, v, w = 70) => `<input type="text" style="width:${w}px" data-mr="${k}.${i}.${fl}" value="${esc(v ?? "")}">`;
    const del = (k, i) => `<button class="btn sm ghost" data-t="mdel" data-k="${k}" data-i="${i}">${bi("trash")}</button>`;
    return `<div class="pane"><h2>Teams</h2>
      <div class="form">${f("us.name", "Your team", us.name)}${f("us.short", "Abbreviation", us.short, "text", 'placeholder="IBK"')}${f("us.color", "Color", us.color || G.team.color, "color")}</div>
      <div class="form">${f("them.name", "Opponent", th.name)}${f("them.short", "Abbreviation", th.short, "text", 'placeholder="OPP"')}${f("them.color", "Color", th.color || "#8a8a8a", "color")}</div>
      <div class="row" style="margin-top:8px"><span class="muted small">You play</span><span class="seg">${["home", "away"].map(v => `<button data-t="mside" data-v="${v}" class="${d.side === v ? "on" : ""}">${v === "home" ? "at home" : "away"}</button>`).join("")}</span></div>
      <h2>Game</h2><div class="form">${f("date", "Date", d.date, "date")}${f("time", "Start time", d.time, "text", 'placeholder="18:30"')}${f("venue", "Venue", d.venue)}${f("competition", "Competition", d.competition)}
        ${f("periods", "Periods", d.periods, "number", 'min="1" max="3"')}${f("minutes", "Minutes per period", d.minutes, "number", 'min="1" max="30"')}${f("score", "Final score (ours:theirs; empty: from the goals)", d.score, "text", 'placeholder="4:1"')}</div></div>
      <div class="pane"><h2>Goals</h2><table><tr><th>Period</th><th>Time (mm:ss)</th><th>Team</th><th>Scorer #</th><th>Assist #</th><th>Penalty shot</th><th>Empty net</th><th></th></tr>
        ${d.goals.map((x, i) => `<tr><td>${inp("goals", i, "period", x.period, 40)}</td><td>${inp("goals", i, "time", x.time, 60)}</td><td>${tsel("goals", i, x.team)}</td><td>${inp("goals", i, "scorer", x.scorer, 50)}</td><td>${inp("goals", i, "assist", x.assist, 50)}</td><td><input type="checkbox" data-mr="goals.${i}.penalty_shot" ${x.penalty_shot ? "checked" : ""}></td><td><input type="checkbox" data-mr="goals.${i}.empty_net" ${x.empty_net ? "checked" : ""}></td><td>${del("goals", i)}</td></tr>`).join("")}</table>
        <div class="row" style="margin-top:6px"><button class="btn sm ghost" data-t="maddgoal">${bi("plus")}Goal</button></div>
        <h2>Penalties</h2><table><tr><th>Period</th><th>Time (mm:ss)</th><th>Team</th><th>Player #</th><th>Minutes</th><th>Code</th><th></th></tr>
        ${d.penalties.map((x, i) => `<tr><td>${inp("penalties", i, "period", x.period, 40)}</td><td>${inp("penalties", i, "time", x.time, 60)}</td><td>${tsel("penalties", i, x.team)}</td><td>${inp("penalties", i, "player", x.player, 50)}</td><td>${inp("penalties", i, "minutes", x.minutes, 40)}</td><td>${inp("penalties", i, "code", x.code, 60)}</td><td>${del("penalties", i)}</td></tr>`).join("")}</table>
        <div class="row" style="margin-top:6px"><button class="btn sm ghost" data-t="maddpen">${bi("plus")}Penalty</button></div>
        <p class="muted small">Time = the game clock in that period when the goal fell / the penalty was given. Number only for players (both teams).</p></div>
      <div class="pane"><h2>Rosters</h2><p class="muted small">One player per line: number, name, and G for a goalie, e.g. <code>1 Alex Muster G</code>.</p>
        <div class="form"><label class="f">${esc(us.name || "Your team")}<textarea rows="12" data-mroster="r1">${esc(T.r1)}</textarea></label><label class="f">${esc(th.name || "Opponent")}<textarea rows="12" data-mroster="r2">${esc(T.r2)}</textarea></label></div></div>`;
  },
  input(el) {
    if (el.dataset.md) { const [a, b] = el.dataset.md.split("."); const v = el.type === "number" ? +el.value : el.value; if (b) T.d[a][b] = v; else T.d[a] = v; return; }
    if (el.dataset.mr) { const [k, i, fl] = el.dataset.mr.split("."); const r = T.d[k][+i]; r[fl] = el.type === "checkbox" ? el.checked : (fl === "period" || fl === "minutes" ? +el.value : el.value); return; }
    if (el.dataset.mroster) T[el.dataset.mroster] = el.value;
  },
  act(a, el) {
    if (a === "maddgoal") T.d.goals.push({ team: "own", period: 1, time: "", scorer: "", assist: "" });
    if (a === "maddpen") T.d.penalties.push({ team: "opp", period: 1, time: "", player: "", minutes: 2 });
    if (a === "mdel") T.d[el.dataset.k].splice(+el.dataset.i, 1);
    if (a === "mside") T.d.side = el.dataset.v;
    return true;
  },
  save(g) {
    const parse = txt => txt.split(/\n/).map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^#?(\d{1,3})?\s*(.*?)\s*(\bG\b)?$/i); return { num: m?.[1] || "", name: (m?.[2] || "").trim(), type: m?.[3] ? "G" : "F" }; });
    return api("tool/manual", { game: g.id, data: { ...T.d, roster: parse(T.r1), roster_them: parse(T.r2) } });
  },
};
// 0.5.0: one full-window editor for every clip (extent, replay, slow motion, tactics overlays, framing per format)
TOOLS.clips_edit = { title: "Clips", page: g => clipEditor(g, "export/highlights") };

function openTool(k) {
  const tl = TOOLS[k], g = game();
  if (tl?.page) { location.replace(tl.page(g)); return `<div class="muted">Opening…</div>`; }
  if (!tl) return `<div class="pane"><div class="phead"><a class="btn ghost" href="#tools">${bi("arrow-left")}</a><h1>Unknown tool</h1></div></div>`;
  if (T.key !== k + g.id) { T.key = k + g.id; for (const x of Object.keys(T)) if (x !== "key") delete T[x]; T.loading = true; tl.load(g).then(() => { T.loading = false; render(); }).catch(e => { T.loading = false; T.err = e.message; render(); }); }
  const body = T.loading ? `<div class="muted">Loading…</div>` : T.err ? `<div class="err">${esc(T.err)}</div>` : tl.view();
  return `<div class="phead"><a class="btn ghost" href="${tl.back}">${bi("arrow-left")}</a><h1>${tl.title}</h1><span class="muted">${esc(g.opponent.short)} · ${esc(g.date || "")}</span><span class="spacer"></span>
    <button class="btn" data-act="tool-reload">${bi("arrow-counterclockwise")}Discard changes</button><button class="btn primary" data-act="tool-save" data-tool="${k}">${bi("check2")}Save</button></div>${body}`;
}
const curTool = () => { const [a, b] = location.hash.slice(1).split("/"); return a === "open" ? TOOLS[b] : null; };
function rerenderTool() {
  const sy = scrollY, vt = $("vid")?.currentTime, c = $("clip"), cs = c?.getAttribute("src"), ct = c?.currentTime;
  $("main").innerHTML = openTool(location.hash.slice(1).split("/")[1]);
  if (vt != null && $("vid") && !T.noKeepTime) $("vid").currentTime = vt;
  if (cs && $("clip")?.getAttribute("src") === cs) $("clip").currentTime = ct;
  scrollTo(0, sy);
}

// ------------------------------------------------------------ events
document.addEventListener("click", async e => {
  if (!e.target.closest("#menu, #gamebtn")) $("menu").classList.remove("on");
  const g = game();
  const tl = curTool();
  if (tl?.click && !e.target.closest("button,a,input,select,[data-t]") && tl.click(e)) { rerenderTool(); return; }
  const t = e.target.closest("[data-t]");
  if (t && tl) { e.preventDefault(); const keepTime = !["go", "prevs", "nexts", "type", "prev", "next"].includes(t.dataset.t); T.noKeepTime = !keepTime; if (await tl.act(t.dataset.t, t)) rerenderTool(); T.noKeepTime = false; return; }
  const sk = e.target.closest("[data-seek]"); if (sk) { e.preventDefault(); seek(+sk.dataset.seek); return; }
  const stop = e.target.closest("[data-stop]"); if (stop) { await call("job_stop", { id: +stop.dataset.stop }, "Stopping…"); return; }
  const run = e.target.closest("[data-run]"); if (run) { const body = { game: g.id, tool: run.dataset.run, rerun: !!ui.rerun }; let d = await call("run", body); while (d?.confirm) { if (!confirm(d.confirm)) { d = null; break; } Object.assign(body, d.models ? { models_ok: true } : { overwrite: true }); d = await call("run", body); } if (d) toast("Started"); if (d) { G.jobs = (await api("state?light=1")).jobs; lastRunning = new Set(G.jobs.filter(j => j.status === "running").map(j => j.id)); render(); } return; }
  const rs = e.target.closest("[data-runsteps]"); if (rs) { const tool = G.tools.find(x => x.after.join(",") === rs.dataset.runsteps); let d = await call("run", { game: g.id, tool: tool.id, after: true }); if (d?.confirm) d = confirm(d.confirm) ? await call("run", { game: g.id, tool: tool.id, after: true, overwrite: true }) : null; if (d) toast("Started"); if (d) { lastRunning.add(d.job); G.jobs = (await api("state?light=1")).jobs; render(); } return; }
  const ex = e.target.closest("[data-export]"); if (ex) { const x = G.exports.find(y => y.id === ex.dataset.export); const dest = $("dest").value.trim(); if (!dest) { toast("choose where to save", true); return; } const d = await call("export", { game: g.id, export: x.id, dest, options: optionsOf(x) }, "Export started"); if (d) { G.jobs = (await api("state?light=1")).jobs; lastRunning.add(d.job); render(); } return; }
  const s = e.target.closest(".switch");
  if (s) {
    if (s.dataset.ui) { ui[s.dataset.ui] = !ui[s.dataset.ui]; render(); return; }
    if (s.dataset.opt) { ui.opts[s.dataset.opt] = !s.classList.contains("on"); render(); return; }
    if (s.dataset.multi) { const [xid, o] = s.dataset.multi.split("."); const x = G.exports.find(y => y.id === xid); const v = new Set(optVal(x, OPT[xid].find(q => q[0] === o))); v.has(s.dataset.v) ? v.delete(s.dataset.v) : v.add(s.dataset.v); ui.opts[s.dataset.multi] = [...v]; render(); return; }
    if (s.dataset.setsw) { const path = s.dataset.setsw.split("."); const ch = {}; let o = ch; path.slice(0, -1).forEach(p => o = o[p] = {}); o[path.at(-1)] = !s.classList.contains("on"); setGame(ch); return; }
  }
  const sb = e.target.closest("[data-seg] button"); if (sb) { ui.opts[sb.parentNode.dataset.seg] = sb.dataset.v; render(); return; }
  const np = e.target.closest("[data-nper]"); if (np) { const n = +np.dataset.nper; ui.nper = n; const wd = (g.periods.we_defend || ["right"]).slice(0, n); while (wd.length < n) wd.push(wd.at(-1) || "right"); setGame({ periods: { count: n, we_defend: wd } }); return; }
  const wdb = e.target.closest("[data-wd]"); if (wdb) { const wd = [...(g.periods.we_defend || ["right", "right"])]; while (wd.length < g.periods.count) wd.push("right"); wd[+wdb.dataset.wd] = wdb.dataset.v; setGame({ periods: { we_defend: wd } }); return; }
  const ac = e.target.closest("[data-altcam]"); if (ac) { setGame({ alt_active: ac.dataset.altcam === "alt" ? null : ac.dataset.altcam }, "Camera switched"); return; }
  const fs = e.target.closest("[data-flashside]"); if (fs) { const d = await call("tool/flash_side", { game: g.id, side: fs.dataset.flashside, remember: true }, "Saved"); if (d) { delete ui.sides?.[g.id]; await load(); const r = await call("run", { game: g.id, tool: "flash", rerun: true }); if (r) toast("Fetching again"); } return; }
  const lk = e.target.closest("[data-look]"); if (lk) { setGame({ output: { palette: lk.dataset.look } }); return; }
  const sv = e.target.closest("[data-setv]"); if (sv) { const path = sv.dataset.setv.split("."), ch = {}; let o = ch; path.slice(0, -1).forEach(p => o = o[p] = {}); o[path.at(-1)] = sv.dataset.v === "" ? null : sv.dataset.v;
    if (sv.dataset.setv === "rink.preset" && sv.dataset.v !== "custom") Object.assign(ch.rink, { length: null, width: null, goal_line: null, area_depth: null, area_width: null });   // a preset: its own numbers
    setGame(ch); return; }
  const ln = e.target.closest("[data-link]"); if (ln) { const p = await pick("file", "Choose the file for " + (FILE[ln.dataset.link] || ln.dataset.link)); if (p) { await call("link", { game: g.id, key: ln.dataset.link, path: p }, "Linked"); load(); } return; }
  const md = e.target.closest("[data-model]"); if (md) { const k = md.dataset.model; const p = md.dataset.reset ? "" : await pick("file", "Choose the network file (.pt)"); if (md.dataset.reset || p) { await call("model", { name: k, path: p || null }, "Saved"); load(); } return; }
  const af = e.target.closest("[data-altfile]"); if (af) { const p = await pick("file", af.dataset.altfile === "alt_sync" ? "Choose the time mapping (alt_<game>.json)" : "Choose the lens and pose (altcam_<game>.json)"); if (p) { await call("put_file", { game: g.id, key: af.dataset.altfile, path: p }, "Copied into the game folder"); load(); } return; }
  const a = e.target.closest("[data-act]")?.dataset.act;
  if (!a) return;
  e.preventDefault();
  if (a === "add" || a === "openzip") {
    $("menu").classList.remove("on");
    return openGame(a === "openzip");
  }
  if (a === "sources") { const fs = (await pick("files", "Choose the camera's files")).sort((x, y) => x.localeCompare(y, undefined, { numeric: true })); if (fs.length) setGame({ sources: fs }, `${fs.length} files`); }
  if (a === "quitapp") { if (G.jobs.some(j => j.status === "running") && !confirm("Jobs are still running and will be stopped. Quit anyway?")) return; await call("quit", {}); document.body.innerHTML = `<div style="padding:60px;font:18px sans-serif;color:#eee">The Studio has quit. You can close this window.</div>`; return; }
  if (a === "installcompute") { const d = await call("install_compute", {}, "Installing…"); if (d) load(); return; }
  if (a === "trainfresh") { ui.trainFresh = !ui.trainFresh; render(); return; }
  if (a === "ballfresh") { ui.ballFresh = !ui.ballFresh; render(); return; }
  if (a === "trainball") { const gs = [...document.querySelectorAll("[data-ballgame]:checked")].map(x => x.dataset.ballgame); const m = +(document.querySelector("[data-ballmin]")?.value || 0);
    const d = await call("train_ball", { games: gs, fresh: !!ui.ballFresh, minutes: m || null }, "Training started"); if (d) load(); return; }
  if (a === "balluse") { const pth = e.target.closest("[data-path]").dataset.path; const d = await call("ball_use", { path: pth || null }, pth ? "This ball detector is used from now on" : "Back to the default ball detector"); if (d) load(); return; }
  if (a === "trainids") { const gs = [...document.querySelectorAll("[data-traingame]:checked")].map(x => x.dataset.traingame); const d = await call("train_ids", { games: gs, fresh: !!ui.trainFresh }, "Training started"); if (d) load(); return; }
  if (a === "altadd") { const ids = (g.cameras || []).map(c => c.id); let n = 2; while (ids.includes("alt" + n)) n++; const id = ids.length ? "alt" + n : "alt";
    const name = prompt("Name of the new camera (e.g. Behind the goal, Far side)", `Camera ${ids.length + 2}`); if (name == null) return;
    setGame(id === "alt" ? { alt_active: null, alt: { name } } : { alt_active: id, alt_cameras: { [id]: { name } } }, `${name} added: choose its files below`); return; }
  if (a === "altsources") { const fs = (await pick("files", "Choose the extra camera's files")).sort((x, y) => x.localeCompare(y, undefined, { numeric: true })); if (fs.length) setGame({ alt: { sources: fs } }, `${fs.length} files`); }
  if (a === "linkvideo") { const p = await pick("file", "Choose the game video (already straightened)"); if (p) { await call("link", { game: g.id, key: "video", path: p }, "Linked"); load(); } }
  if (a === "dest") { const x = G.exports.find(y => y.id === location.hash.split("/")[1]) || G.exports[0]; const ext = e.target.closest("[data-ext]").dataset.ext; const p = ext ? await pick("save", "Save as", defName(x, g, ext)) : await pick("folder", "Choose a folder"); if (p) { ui.dest[x.id] = ext && !p.endsWith(ext) ? p + ext : p; localStorage.setItem("gcs.expdir", ext ? p.replace(/\/[^/]*$/, "") : p); render(); } }
  if (a === "ldest") { const k = location.hash.split("/")[1], x = G.exports.find(y => y.id === k); const p = await pick("save", "Save the data file as", defName(x, g, ".json").replace(/\.json$/, "_data.json")); if (p) { ui.ldest[k] = p.endsWith(".json") ? p : p + ".json"; render(); } }
  if (a === "lowsave") { const k = e.target.closest("[data-kind]").dataset.kind, x = G.exports.find(y => y.id === k); const dest = ($("ldest").value || "").trim(); if (!dest) { toast("choose where the data file goes", true); return; }
    const o = optionsOf(x), ci = (OPT[k] || []).find(q => q[2] === "clips"); const index = ci ? +optVal(x, ci) : 0;
    const d = await call("clipfile_save", { game: g.id, kind: k, index, options: o, dest }); if (d) { toast(`Saved: ${d.name} → ${d.path}`); ui.ldest[k] = ""; render(); } return; }
  if (a === "rfadd") { const fs = await pick("files", "Choose the data files (.json)"); if (!fs.length) return; const d = await call("render_check", { files: fs }); if (d) { ui.rf = [...(ui.rf || []).filter(r => !fs.includes(r.file)), ...d.files]; render(); } return; }
  if (a === "rfdel") { ui.rf.splice(+e.target.closest("[data-i]").dataset.i, 1); render(); return; }
  if (a === "rdest") { const p = await pick("folder", "Folder for the videos"); if (p) { ui.rdest = p; render(); } return; }
  if (a === "rfgo") { const folder = ($("rdest").value || "").trim(); const fs = ui.rf.filter(r => r.game && !r.error && !r.missing?.length).map(r => r.file);
    const d = await call("render_files", { files: fs, folder }, "Rendering started"); if (d) { localStorage.setItem("gcs.expdir", folder); G.jobs = (await api("state?light=1")).jobs; lastRunning.add(d.job); render(); } return; }
  if (a === "folder-export") { const p = await pick("folder", "Where should the export go?"); if (p) { const d = await call("folder_export", { game: g.id, dest: p }, "Exported"); if (d) toast("Exported: " + d.path); } }
  if (a === "imp-zip" || a === "imp-folder") {
    const src = await pick(a === "imp-zip" ? "file" : "folder", "Choose the other copy"); if (!src) return;
    const d = await call("folder_import", { game: g.id, source: src, dry_run: true }); if (!d) return;
    const rows = ["new", "newer", "older", "conflict"].flatMap(k => (d[k] || []).map(f => [f, k]));
    $("impres").innerHTML = `<h2>${esc(src)}</h2><table><tr><th>File</th><th></th></tr>${rows.map(([f, k]) => `<tr><td>${esc(f)}</td><td><span class="tag">${k}</span></td></tr>`).join("") || "<tr><td>Nothing new</td></tr>"}</table>
      <div class="row" style="margin-top:12px"><span class="muted small">new and newer files are imported; yours go to backup/</span><span class="spacer"></span><button class="btn primary" data-act="imp-go" data-src="${esc(src)}" ${(d.new || []).length + (d.newer || []).length ? "" : "disabled"}>Import</button></div>`;
  }
  if (a === "imp-go") { const d = await call("folder_import", { game: g.id, source: e.target.closest("[data-src]").dataset.src }, "Imported"); if (d) load(); }
  if (a === "mediadir") { const p = await pick("folder", "Folder for videos and caches"); if (p) { await call("machine", { media_dir: p }, "Saved"); load(); } }
  if (a === "remove") { if (confirm("Remove this game from the list? The folder stays.")) { await call("remove", { game: g.id }, "Removed"); cur = null; load(); } }
  if (a === "ng-folder") { const p = await pick("folder", "Where should the game folder go?"); if (p) { $("ng-folder").dataset.parent = p; ngName(); } }
  if (a === "ng-create") {
    ngName();   // 0.4.1: never a folder named after the placeholders ("game OPP")
    if ($("ng-folder").value === $("ng-folder").dataset.auto && (!$("ng-date").value || !$("ng-short").value)) { toast("enter the date and the abbreviation first (they name the game folder)", true); return; }
    const folder = $("ng-folder").value.trim(); if (!folder) { toast("choose the game folder", true); return; }
    const st = { date: $("ng-date").value || null, flash_game_id: +$("ng-flash").value || null, camera: $("ng-cam").value, opponent: { name: $("ng-opp").value, short: $("ng-short").value || "OPP", color: $("ng-color").value } };
    const d = await call("new", { team: activeTeam, folder, settings: st }, "Game created"); if (d) { cur = d.game; localStorage.setItem("gcs.game." + activeTeam, cur); await load(); location.hash = "#tools/prepare_video"; }
  }
  if (a === "tool-save") { const tl2 = TOOLS[e.target.closest("[data-tool]").dataset.tool]; try { await tl2.save(g); toast("Saved"); T.key = null; await load(); } catch (err) { toast(err.message, true); } }
  if (a === "tool-reload") { T.key = null; render(); }
});
document.addEventListener("change", e => {
  const el = e.target, g = game();
  const tl = curTool();
  if (tl) { if (el.dataset.tsel && tl.sel) { tl.sel(el); rerenderTool(); return; } if (tl.input) { tl.input(el); return; } }
  if (el.dataset.set) {
    const path = el.dataset.set.split("."); let v = el.value;
    if (el.type === "number") v = v === "" ? null : +v;
    if (path[0] === "fps") v = v === "" ? null : +v;
    if (el.dataset.set === "alt.grade") v = v.split(/[ ,]+/).map(Number);
    if (path[0] === "flash_game_id" && v === 0) v = null;
    const ch = {}; let o = ch; path.slice(0, -1).forEach(p => o = o[p] = {}); o[path.at(-1)] = v === "" && !["title", "youtube", "score"].includes(path[0]) ? null : v;
    setGame(ch); return;
  }
  if (el.dataset.machine) { const [a, b] = el.dataset.machine.split("."); const us = { ...(G.us || {}) }; us[b] = el.value || undefined; call("machine", { [a]: us }, "Saved").then(load); return; }
  if (el.dataset.opt) { ui.opts[el.dataset.opt] = el.type === "number" || el.dataset.num ? +el.value : el.value;
    // 0.5.6: another clip chosen: the output file (and the low data mode's data file) takes that clip's name, in the same folder
    const [xid, on] = el.dataset.opt.split("."), x = G.exports.find(y => y.id === xid), oo = (OPT[xid] || []).find(q => q[0] === on), g = game();
    if (x && g && oo && oo[2] === "clips") {
      const ext = x.output.startsWith("file:") ? x.output.slice(5) : "", dir = p => /[\\/]/.test(p) ? p.replace(/[^\\/]*$/, "") : "";     // the folder part, / or \\ (Windows)
      if (ext && ui.dest?.[xid]) ui.dest[xid] = dir(ui.dest[xid]) + defName(x, g, ext);
      if (ui.ldest?.[xid]) ui.ldest[xid] = dir(ui.ldest[xid]) + defName(x, g, ".json").replace(/\.json$/, "_data.json");
      render();
    }
    return; }
  if (el.dataset.pair) { const k = el.dataset.pair; const [xid, o] = k.split("."); const x = G.exports.find(y => y.id === xid); const v = [...optVal(x, OPT[xid].find(q => q[0] === o))]; v[+el.dataset.i] = +el.value; ui.opts[k] = v; return; }
  if (el.id === "dest") { ui.dest[location.hash.split("/")[1] || G.exports[0].id] = el.value; }
  if (el.id === "ldest") { ui.ldest[location.hash.split("/")[1]] = el.value; }
  if (el.id === "rdest") { ui.rdest = el.value; }
});
document.addEventListener("input", e => { const tl = curTool(); if (tl?.input && e.target.closest('[data-ln]:not([type=checkbox]), [data-field="num"][data-player]')) tl.input(e.target); });
document.addEventListener("mousedown", e => { const tl = curTool(); if (tl?.down) tl.down(e); });
document.addEventListener("mouseup", e => { const tl = curTool(); if (tl?.up && tl.up(e)) rerenderTool(); });
document.addEventListener("keydown", e => {
  const tl = curTool();
  if (tl?.key && tl.key(e)) { rerenderTool(); return; }
  const v = $("vid"); if (!v || e.target.closest("input,select,textarea")) return;
  const fps = T.fps || 25;
  if (e.key === "ArrowLeft") { v.currentTime -= 1; e.preventDefault(); }
  if (e.key === "ArrowRight") { v.currentTime += 1; e.preventDefault(); }
  if (e.key === ",") v.currentTime -= 1 / fps;
  if (e.key === ".") v.currentTime += 1 / fps;
  if (e.key === " ") { v.paused ? v.play() : v.pause(); e.preventDefault(); }
});

// ------------------------------------------------------------ router
function render() {
  if (!G) return;
  const r = location.hash.slice(1) || "tools";
  const [a, b] = r.split("/");
  topbar(a);
  if (!G.games.length && a !== "new") {
    if (location.hash) history.replaceState(null, "", location.pathname + "?team=" + activeTeam);
    $("main").innerHTML = `<div class="pane" style="max-width:760px;margin:6vh auto">
      <h1>No games yet</h1>
      <p class="muted">Create a game for a new recording or open a saved game.</p>
      <div class="row" style="flex-wrap:wrap">
        <a class="btn primary" href="#new">${bi("plus-lg")}New game</a>
        <button class="btn" data-act="add">${bi("folder2-open")}Open game folder…</button>
        <button class="btn" data-act="openzip">${bi("file-earmark-zip")}Open exported game (.zip)…</button>
      </div></div>`;
    return;
  }
  $("main").innerHTML = a === "new" ? newGame()
    : a === "help" ? helpPage(b) : a === "low" ? lowPage(b) : a === "settings" ? settingsPage(b) : a === "export" ? exportsPage(b) : a === "open" ? openTool(b) : a === "job" ? jobPage(b) : tools(b);
  if (a !== "open") window.scrollTo(0, 0);
  if ($("qrep")) qReport();
}
const QI = { ok: "check-circle-fill s done", look: "exclamation-circle-fill s manual", bad: "x-circle-fill s stale" };
async function qReport() {
  const gid = game().id;
  const d = await api(`tool/report?game=${encodeURIComponent(gid)}`).catch(e => ({ error: e.message }));
  const el = $("qrep"); if (!el || game().id !== gid) return;
  if (d.error) { el.textContent = d.error; return; }
  el.className = "items";
  el.innerHTML = d.checks.map(r => `<div class="item"><i class="bi bi-${QI[r.level]}"></i><div>${esc(r.area)}: ${esc(r.check)}${r.hint ? `<div class="m">${esc(r.hint)}</div>` : ""}</div><span class="small">${esc(r.value)}</span></div>`).join("") || '<span class="muted small">Nothing to check yet</span>';
}
addEventListener("hashchange", () => { if (!location.hash.startsWith("#open/")) T.key = null; });   // #17: reopening a tool reloads its data
addEventListener("hashchange", render);
load().catch(e => { $("main").innerHTML = `<div class="pane err">The Studio's server does not answer: ${esc(e.message)}</div>`; });

// #2: the new game's folder name follows date + abbreviation until the person edits it
function ngName() {
  const f = $("ng-folder"); if (!f || !f.dataset.parent || f.dataset.edited) return;
  f.value = `${f.dataset.parent}/${$("ng-date").value || "game"} ${$("ng-short").value || "OPP"}`;
  f.dataset.auto = f.value;
}
document.addEventListener("input", e => {
  const id = e.target && e.target.id;
  if (id === "ng-date" || id === "ng-short") ngName();
  if (id === "ng-folder") e.target.dataset.edited = e.target.value !== e.target.dataset.auto ? "1" : "";
});
document.addEventListener("change", e => { const id = e.target && e.target.id; if (id === "ng-date" || id === "ng-short") ngName(); });
}
