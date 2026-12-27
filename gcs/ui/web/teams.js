const params = new URLSearchParams(location.search);
const activeTeam = params.get("team") || (location.hash && sessionStorage.getItem("studio.team"));
(async function start() {
  const main = document.getElementById("main");
  const brand = document.getElementById("brand");
  const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]));
  const logoURL = token => token === "builtin" ? "assets/logo.png" : "/api/logo?id=" + token;
  const title = p => p.sport === "soccer" ? "Soccer" : "Floorball";
  const size = r => r.preset === "large" ? "40 × 20" : r.preset === "small" ? "24 × 14" : r.length + " × " + r.width;
  const modes = {"5+1":"5 + goalkeeper", "4v4":"4v4 · no goalkeepers", "3+1":"3 + goalkeeper"};
  const soccerModes = {"5+1":"5+1 · 5 outfield + goalkeeper", "6+1":"6+1 · 6 outfield + goalkeeper"};
  const identity = p => `<div class="identity" style="background:${p.color};color:${p.text_color};font-family:${p.font}">
    ${p.logo ? `<img alt="" style="background:${p.light}" src="${p.logo.startsWith("data:") ? p.logo : logoURL(p.logo)}">` :
    `<div class="badge" style="background:${p.light};color:${p.color}">${esc(p.short)}</div>`}
    <div>${esc(p.name || "Team name")}<small>${esc(p.short)} · ${title(p)}</small></div></div>`;
  try {
    const teams = await (await fetch("/api/teams")).json();
    const current = teams.find(p => p.id === activeTeam);
    const profile = current || teams.find(p => p.id === (params.get("edit") || params.get("roster")));
    if (profile) applyTeamTheme(profile);
    if (current?.sport === "floorball") {
      sessionStorage.setItem("studio.team", current.id);
      const {color, text_color, light} = current;
      sessionStorage.setItem("studio.palette", JSON.stringify({color, text_color, light}));
      brand.innerHTML = `<a href="/" title="All teams"><i class="bi bi-grid"></i> Teams</a>
        <a href="/?edit=${current.id}" title="Team settings">${current.logo ? `<img alt="" src="${logoURL(current.logo)}">` : ""}${esc(current.short)}</a>`;
      const script = document.createElement("script");
      script.src = "app.js";
      document.body.append(script);
      return;
    }
    document.querySelectorAll("#top nav,#gamebtn").forEach(el => el.style.display = "none");
    brand.innerHTML = '<a href="/"><i class="bi bi-grid"></i> Game Center Studio</a>';
    main.innerHTML = '<section id="teams"></section>';
    const root = main.firstChild;
    if (profile && params.has("roster")) return await manageRoster(root, profile, esc);
    const editing = teams.find(p => p.id === params.get("edit"));
    if (!editing && !params.has("new")) {
      root.innerHTML = `<div class="row"><h1>My teams</h1><span class="spacer"></span><a class="btn primary" href="/?new"><i class="bi bi-plus-lg"></i> Create team</a></div>
        <div class="team-grid">${teams.map(p => `<article class="pane team-card">${identity(p)}
        <div class="details"><div>${p.sport === "soccer" ? p.mode + " · Half field" : modes[p.mode]} · ${size(p.rink)} m</div>
        <div class="muted">${p.sport === "soccer" ? "Profile only" : p.count + (p.count === 1 ? " game" : " games")}</div>
        <div class="actions"><a class="btn" href="/?roster=${p.id}">Roster</a><a class="btn" href="/?edit=${p.id}"><i class="bi bi-gear"></i> Settings</a>
        ${p.sport === "floorball" ? `<a class="btn primary" href="/?team=${p.id}">Open team →</a>` : '<span class="muted unavailable">Soccer processing coming later</span>'}</div></div></article>`).join("")}</div>`;
      return;
    }
    const p = editing || {name:"", short:"", sport:"floorball", mode:"5+1", rink:{preset:"large"},
      color:"#24576d", text_color:"#ffffff", light:"#e7eef1", font:"League Spartan", logo:""};
    let logo = p.logo;
    root.innerHTML = `<form class="pane editor">
      <a class="btn ghost" href="/">← All teams</a><h1>${editing ? "Team settings" : "Create team"}</h1>
      <div class="form"><label class="f">Team name<input name="teamName" type="text" required maxlength="80" value="${esc(p.name)}"></label>
      <label class="f">Abbreviation<input name="short" type="text" required minlength="2" maxlength="5" value="${esc(p.short)}"></label>
      <label class="f">Sport<select name="sport" ${p.id === "ibkw" || p.count ? "disabled" : ""}><option value="floorball">Floorball</option><option value="soccer">Soccer</option></select></label></div>
      <h2>Playing format</h2><p class="muted" id="hint"></p>
      <div class="form"><label class="f">Players per team<select name="mode"></select></label>
      <label class="f">Field<select name="preset"><option value="large">Large · 40 × 20 m</option><option value="small">Small · 24 × 14 m</option><option value="custom">Custom dimensions</option></select></label>
      ${["length","width"].map(k => `<label class="f">Field ${k} (m)<input name="${k}" type="number" step="0.1" required></label>`).join("")}</div>
      <h2>Branding</h2><div class="form">
      ${[["color","Primary"],["text_color","Text"],["light","Light background"]].map(([k,label]) => `<label class="f">${label}<input type="color" name="${k}" value="${p[k]}"></label>`).join("")}
      <label class="f">Team card font<select name="font">${["League Spartan","sans-serif","serif","monospace"].map(f => `<option>${f}</option>`).join("")}</select></label>
      <label class="f">Logo<input name="image" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <button type="button" class="btn" id="clearLogo">Remove logo</button></div>
      <div class="preview" style="overflow:hidden"></div>
      <div role="alert" style="color:var(--bad)"></div>
      <div class="actions"><a class="btn" href="/">Cancel</a><button class="btn primary">${editing ? "Save changes" : "Create team"}</button></div></form>`;
    const form = root.querySelector("form"), f = form.elements;
    const error = root.querySelector("[role=alert]");
    f.sport.value = p.sport;
    f.font.value = p.font;
    function dimensions() {
      for (const k of ["length","width"]) {
        f.namedItem(k).disabled = f.namedItem(k).parentElement.hidden = f.preset.value !== "custom";
      }
    }
    function format() {
      const soccer = f.sport.value === "soccer";
      const initial = f.sport.value === p.sport;
      f.mode.innerHTML = Object.entries(soccer ? soccerModes : modes)
        .map(([key, label]) => `<option value="${key}">${label}</option>`).join("");
      if (initial) f.mode.value = p.mode;
      f.preset.disabled = soccer;
      f.preset.value = initial ? p.rink.preset : soccer ? "custom" : "large";
      f.namedItem("length").value = initial && p.rink.length || (soccer ? 50 : 40);
      f.width.value = initial && p.rink.width || (soccer ? 35 : 20);
      root.querySelector("#hint").textContent = soccer ? "Half field. Check the dimensions for your pitch. Soccer game processing is not available yet." : "Defaults for new games. Change the format for any match in Game settings.";
      dimensions();
    }
    function read() {
      const data = Object.fromEntries(new FormData(form));
      return {id:p.id, name:data.teamName, short:data.short.toUpperCase(), sport:f.sport.value, mode:data.mode,
        rink:{preset:f.preset.value, length:+data.length, width:+data.width}, logo,
        color:data.color, text_color:data.text_color, light:data.light, font:data.font};
    }
    function preview() { root.querySelector(".preview").innerHTML = identity(read()); }
    f.sport.onchange = () => { format(); preview(); };
    f.preset.onchange = dimensions;
    f.mode.onchange = () => {
      if (f.preset.value !== "custom") f.preset.value = f.mode.value === "5+1" ? "large" : "small";
    };
    form.oninput = preview;
    f.image.onchange = async () => {
      const file = f.image.files[0];
      if (!file) return;
      const submit = form.querySelector(".primary");
      submit.disabled = true;
      try {
        const image = await createImageBitmap(file);
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 512 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        image.close();
        logo = canvas.toDataURL();
        error.textContent = "";
        preview();
      } catch { error.textContent = "Could not read that image. Choose a PNG, JPEG or WebP file."; }
      finally { submit.disabled = false; }
    };
    root.querySelector("#clearLogo").onclick = () => { logo = f.image.value = ""; preview(); };
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector(".primary");
      button.disabled = true;
      try {
        const res = await fetch("/api/team", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(read())});
        const result = await res.json();
        if (!res.ok) throw Error(result.error);
        location.href = "/";
      } catch (e) { error.textContent = e.message; button.disabled = false; }
    };
    format();
    preview();
  } catch (e) { main.textContent = "Could not load teams. " + e.message; }
})();
