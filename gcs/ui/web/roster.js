function playerPortrait(player) {
  return player.photo ? `<img class="portrait" src="/api/player-photo?id=${encodeURIComponent(player.photo)}" alt="">`
    : '<span class="portrait"><i class="bi bi-person"></i></span>';
}

async function manageRoster(root, team, esc) {
  async function request(url, data) {
    const response = await fetch(url, data ? {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)
    } : {});
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    return result;
  }
  let players = await request("/api/roster?team=" + team.id);
  function show(player = {}) {
    root.innerHTML = `<div class="row"><a class="btn ghost" href="/">← Teams</a>
      <span class="spacer"></span>${team.sport === "floorball" ? `<a class="btn" href="/?team=${team.id}">Open team →</a>` : ""}</div>
      <h1>${esc(team.name)} · Roster</h1>
      <form class="pane"><h2>${player.id ? "Edit player" : "Add player"}</h2>
      <div class="form"><label class="f">Player name<input name="playerName" type="text" maxlength="100" required value="${esc(player.name || "")}"></label>
      <label class="f">Usual jersey number (optional)<input name="num" type="text" inputmode="numeric" pattern="[0-9]{1,3}" maxlength="3" value="${esc(player.num || "")}"></label>
      <label class="f">Photo (optional)<input name="image" type="file" accept="image/png,image/jpeg,image/webp"></label></div>
      <div class="actions"><div id="portrait">${playerPortrait(player)}</div>
      <button type="button" class="btn sm ghost" id="clearPhoto">Clear photo</button>
      <label><input name="goalie" type="checkbox" ${player.goalie ? "checked" : ""}> Goalkeeper by default</label>
      ${player.id ? '<button class="btn ghost" type="button" id="cancelPlayer">Cancel</button>' : ""}
      <button class="btn primary">${player.id ? "Save changes" : "Add player"}</button></div>
      <div role="alert" class="err"></div></form>
      <section class="pane"><h2>Players (${players.length})</h2>
      ${players.map((p,i) => `<div class="item">${playerPortrait(p)}
        <div><b>${p.num ? "#" + esc(p.num) + " · " : ""}${esc(p.name)}</b>${p.goalie ? " · Usually in goal" : ""}</div>
        <div class="row"><button class="btn sm" data-edit="${i}">Edit</button>
        <button class="btn sm ghost" data-remove="${i}">Remove</button></div></div>`).join("") ||
        '<p class="muted">Add players here, then select who played in each game under Tools → Lineup.</p>'}</section>`;
    const form = root.querySelector("form"), fields = form.elements;
    const portrait = root.querySelector("#portrait"), error = root.querySelector("[role=alert]");
    let photo;
    async function save(changes) {
      const buttons = root.querySelectorAll("button");
      buttons.forEach(b => b.disabled = true);
      try {
        players = await request("/api/player", {team:team.id, ...changes});
        show();
      } catch (e) {
        buttons.forEach(b => b.disabled = false);
        error.textContent = e.message;
      }
    }
    form.onsubmit = e => {
      e.preventDefault();
      save({id:player.id, name:fields.playerName.value, num:fields.num.value, goalie:fields.goalie.checked, photo});
    };
    fields.image.onchange = async () => {
      const file = fields.image.files[0];
      if (!file) return;
      const submit = form.querySelector(".primary");
      submit.disabled = true;
      try {
        const image = await createImageBitmap(file);
        if (fields.image.files[0] !== file) { image.close(); return; }
        try {
          const result = await cropPortrait(image);
          if (result) {
            photo = result;
            portrait.innerHTML = `<img class="portrait" alt="Player preview" src="${photo}">`;
          }
        } finally {
          image.close();
          fields.image.value = "";
        }
        error.textContent = "";
      } catch { error.textContent = "Choose a readable PNG, JPEG or WebP photo."; }
      finally { submit.disabled = false; }
    };
    root.querySelector("#clearPhoto").onclick = () => {
      photo = fields.image.value = "";
      portrait.innerHTML = playerPortrait({});
    };
    if (player.id) root.querySelector("#cancelPlayer").onclick = () => show();
    root.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
      show(players[b.dataset.edit]);
      root.querySelector("input").focus();
    });
    root.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => {
      const p = players[b.dataset.remove];
      if (confirm(`Remove ${p.name} from the team? Saved game lineups will stay unchanged.`)) save({id:p.id, remove:true});
    });
  }
  show();
}

// Keep the existing line grid for guests and old games. Registered players
// occupy slots alongside those entries and are merged back into lines on save.
function matchSquad(data) {
  const slots = data.slots;
  const lines = data.lineup?.lines?.length ? data.lineup.lines : [{}, {}, {}];
  const saved = new Map((data.lineup?.players || []).map(p => [p.id, p]));
  const players = data.players.map(p => ({...p, ...saved.get(p.id)}));
  for (const p of saved.values()) {
    if (!players.some(row => row.id === p.id)) players.push({...p, former:true});
  }
  const numbers = value => Array.isArray(value) ? value : value == null ? [] : [String(value)];
  function place(p) {
    // When linking an existing manually entered number, keep its original slot.
    for (const [i, line] of lines.entries()) {
      for (const slot of slots) {
        const values = numbers(line[slot]);
        if (p.num && values.some(n => String(n) === p.num)) {
          const rest = values.filter(n => String(n) !== p.num);
          if (rest.length) line[slot] = rest.length === 1 ? rest[0] : rest;
          else delete line[slot];
          return {line:i, slot};
        }
      }
    }
    const choices = slots.filter(s => p.goalie && slots.includes("G") ? s === "G" : s !== "G");
    for (const [i, line] of lines.entries()) {
      const slot = choices.find(s => !line[s] && !players.some(q => q.place?.line === i && q.place.slot === s));
      if (slot) return {line:i, slot};
    }
    lines.push({});
    return {line:lines.length-1, slot:choices[0]};
  }
  for (const p of players) if (saved.has(p.id)) p.place = place(p);

  function view(esc) {
    const option = (v, label, selected) => `<option value="${v}" ${v === selected ? "selected" : ""}>${label}</option>`;
    return `<div class="pane"><div class="phead"><h2>Played this game · ${players.filter(p => p.place).length}</h2>
      <span class="spacer"></span><a class="btn sm" href="/?roster=${activeTeam}" target="_blank" rel="noopener">Manage roster ↗</a>
      <button class="btn sm" data-t="refresh">Refresh roster</button></div>
      <p class="muted">Select players and check their jersey, line and position. Changes here apply only to this game.${slots.includes("G") ? " Choose G for goalkeeper or a field position for any player." : ""}</p>
      <div class="squad">${players.map((p,i) => `<div class="participant ${p.place ? "selected" : ""}">
        <label><input type="checkbox" data-player="${i}" data-field="played" ${p.place ? "checked" : ""}>
        ${playerPortrait(p)}<span>${esc(p.name)}${p.former ? " (former)" : ""}${!p.place && p.num ? " · #" + esc(p.num) : ""}</span></label>
        ${p.place ? `<input type="text" inputmode="numeric" maxlength="3" placeholder="#" aria-label="Game jersey" data-player="${i}" data-field="num" value="${esc(p.num)}">
        <select aria-label="Line" data-player="${i}" data-field="line">${lines.map((l,j) => option(j, l.extra ? "Rotation" : "Line " + lines.slice(0,j+1).filter(x=>!x.extra).length, p.place.line)).join("")}</select>
        <select aria-label="Position" data-player="${i}" data-field="slot">${slots.map(s => option(s,s === "G" ? "G · Goalkeeper" : s,p.place.slot)).join("")}</select>` : ""}</div>`).join("") ||
        '<span class="muted">Add players in Manage roster, then refresh here. You can also enter numbers below.</span>'}</div></div>`;
  }
  function change(el) {
    const p = players[el.dataset.player];
    switch (el.dataset.field) {
      case "played": p.place = el.checked ? place(p) : null; break;
      case "num": p.num = el.value.trim(); break;
      case "line": p.place.line = Number(el.value); break;
      case "slot": p.place.slot = el.value; break;
    }
  }
  function occupants(i, slot) {
    return players.filter(p => p.place?.line === i && p.place.slot === slot);
  }
  function removeLine(i) {
    if (players.some(p => p.place?.line === i)) throw Error("Move or deselect players before deleting their line.");
    lines.splice(i,1);
    for (const p of players) if (p.place?.line > i) p.place.line--;
  }
  function payload() {
    const selected = players.filter(p => p.place);
    const output = lines.map((line,i) => {
      const row = {...line};
      for (const slot of slots) {
        const values = numbers(row[slot]).map(String);
        for (const p of occupants(i,slot)) {
          if (!/^[0-9]{1,3}$/.test(p.num)) throw Error("Enter a jersey number for " + p.name);
          values.push(String(Number(p.num)));
        }
        if (values.length) row[slot] = values.length === 1 ? values[0] : values;
      }
      return row;
    });
    return {lines:output.filter(l => slots.some(s => l[s])), players:selected.map(p => ({id:p.id,num:p.num}))};
  }
  function refresh(rows) {
    for (const p of rows) {
      const existing = players.find(q => q.id === p.id);
      if (!existing) players.push(p);
      else if (!existing.place) Object.assign(existing,p);
      else existing.photo = p.photo;
    }
    for (let i=players.length-1; i>=0; i--) {
      const p = players[i];
      if (!rows.some(q => q.id === p.id)) {
        if (saved.has(p.id)) p.former = true;
        else players.splice(i,1);
      }
    }
  }
  return {lines, view, change, occupants, removeLine, payload, refresh};
}

// Preview and export share the same source rectangle. Only the crop is saved.
function cropPortrait(image) {
  const dialog = document.createElement("dialog");
  dialog.className = "photo-crop";
  dialog.setAttribute("aria-labelledby", "crop-title");
  dialog.innerHTML = `<h2 id="crop-title">Frame player photo</h2>
    <p class="muted">Drag the photo or use the arrow keys to position the player.</p>
    <canvas width="512" height="512" tabindex="0" autofocus aria-label="Move photo with arrow keys"></canvas>
    <label class="row">Zoom <input type="range" min="1" max="6" step=".05" value="1"><output>1×</output></label>
    <footer class="row"><button class="btn ghost" data-reset>Reset</button><span class="spacer"></span>
      <button class="btn" data-cancel>Cancel</button><button class="btn primary">Use photo</button></footer>`;
  const canvas = dialog.querySelector("canvas"), zoom = dialog.querySelector("input");
  const ctx = canvas.getContext("2d");
  let x, y, side, drag;
  function paint() {
    side = Math.min(image.width, image.height) / Number(zoom.value);
    x = Math.max(side/2, Math.min(image.width - side/2, x));
    y = Math.max(side/2, Math.min(image.height - side/2, y));
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, x-side/2, y-side/2, side, side, 0, 0, canvas.width, canvas.height);
    dialog.querySelector("output").textContent = zoom.value + "×";
  }
  function reset() {
    x = image.width/2;
    y = image.height/2;
    zoom.value = 1;
    paint();
  }
  zoom.oninput = paint;
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, left:e.clientX, top:e.clientY, x, y};
  };
  canvas.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const scale = side / canvas.getBoundingClientRect().width;
    x = drag.x - (e.clientX - drag.left) * scale;
    y = drag.y - (e.clientY - drag.top) * scale;
    paint();
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onkeydown = e => {
    const delta = {ArrowLeft:[1,0], ArrowRight:[-1,0], ArrowUp:[0,1], ArrowDown:[0,-1]}[e.key];
    if (!delta) return;
    e.preventDefault();
    x += delta[0] * side / 50;
    y += delta[1] * side / 50;
    paint();
  };
  dialog.querySelector("[data-reset]").onclick = reset;
  dialog.querySelector("[data-cancel]").onclick = () => dialog.close();
  dialog.querySelector(".primary").onclick = () => dialog.close("apply");
  reset();
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === "apply" ? canvas.toDataURL("image/jpeg", .95) : null);
    };
    dialog.showModal();
  });
}
