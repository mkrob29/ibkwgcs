// Keep the dark workspace, tinting its surfaces from the team's primary colour.
function applyTeamTheme({color, text_color, light}) {
  if (![color, text_color, light].every(c => /^#[0-9a-f]{6}$/i.test(c))) return;
  if (color === "#4a1d71" && text_color === "#eeebde" && light === "#eeebde") return;
  const rgb = hex => hex.slice(1).match(/../g).map(c => parseInt(c, 16));
  const mix = (a, b, weight) => {
    const target = rgb(b);
    return "#" + rgb(a).map((v, i) => Math.round(v + weight * (target[i] - v)).toString(16).padStart(2, "0")).join("");
  };
  function luminance(hex) {
    const [r, g, b] = rgb(hex).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  function readable(background, preferred) {
    const a = luminance(background) + .05, b = luminance(preferred) + .05;
    if (Math.max(a, b) / Math.min(a, b) >= 4.5) return preferred;
    return a > .229 ? "#000000" : "#ffffff";
  }
  const tint = (base, weight) => mix(base, color, weight);
  const primaryText = readable(color, text_color);
  const accent = mix(color, "#ffffff", .67);
  const text = readable("#454545", light);
  const hover = mix(color, primaryText === "#000000" ? "#ffffff" : "#000000", .15);
  const palette = {
    bg: tint("#101010", .07), panel: tint("#181818", .10), panel2: tint("#222222", .13),
    line: tint("#454545", .24), hl: tint("#343434", .22), hl2: tint("#282828", .17),
    text, muted: mix(accent, "#bbbbbb", .65), own: accent, accent,
    purple: color, "purple-l": color, "on-primary": primaryText, hover,
    stage: tint("#080808", .04), waiting: tint("#777777", .24),
    us: color, us2: accent, ink: text, ink2: accent, sec: primaryText
  };
  const root = document.documentElement;
  root.dataset.themed = "";
  for (const [key, value] of Object.entries(palette)) root.style.setProperty("--" + key, value);
}

function teamColor(key, fallback) {
  return document.documentElement.style.getPropertyValue("--" + key) || fallback;
}

// Full-window tools inherit only this tab's active workspace.
if (document.currentScript.hasAttribute("data-tool")) {
  const saved = sessionStorage.getItem("studio.palette");
  if (saved) applyTeamTheme(JSON.parse(saved));
}
