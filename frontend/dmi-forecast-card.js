/* DMI Forecast Card - DMI vs YR forecast charts for any city DMI covers. */

const HOUR = 3600e3;
const MAX_ICON_PX = 24;
const COLORS = {
  temp: "#c0392b", cold: "#2f8fe0", zero: "#222",
  dmiPrecip: "#2f5fe0", yrPrecip: "#9c7be0",
  wind: "#222", gust: "#f0a030",
};
const TEXT = {
  en: {
    noForecast: "No DMI forecast found",
    selectCity: "Select a city in the card editor.",
    loading: "Loading…",
    searchCity: "Search city…",
    updated: "Updated",
    todayLength: "Today's length",
    unchanged: "Unchanged",
    lengthened: "Increased by",
    shortened: "Decreased by",
    minimum: "min.",
    maximum: "max.",
    hours: "hours",
    minute: "min.",
    days10: "10 days",
    precip: "precip",
    wind: "wind",
    gust: "gust",
    editorPlaceholder: "Type a city name (min. 2 letters)…",
    selected: "Selected:",
    noCitySelected: "No city selected",
  },
  da: {
    noForecast: "Ingen DMI-prognose fundet",
    selectCity: "Vælg en by i korteditoren.",
    loading: "Indlæser…",
    searchCity: "Søg efter by…",
    updated: "Opdateret",
    todayLength: "Dagens længde",
    unchanged: "Uændret",
    lengthened: "Forlænget med",
    shortened: "Forkortet med",
    minimum: "min.",
    maximum: "maks.",
    hours: "timer",
    minute: "min.",
    days10: "10 dage",
    precip: "nedbør",
    wind: "vind",
    gust: "vindstød",
    editorPlaceholder: "Skriv et bynavn (mindst 2 bogstaver)…",
    selected: "Valgt:",
    noCitySelected: "Ingen by valgt",
  },
};
const tr = (lang, key) =>
  (TEXT[lang?.toLowerCase().split("-")[0]] || TEXT.en)[key];

const dmiSymbol = (code) => {
  const night = code >= 100;
  const c = code % 100;
  if (c === 1) return night ? "🌙" : "☀️";
  if (c === 2) return night ? "🌙" : "🌤️";
  if (c === 3) return night ? "☁️" : "⛅";
  if (c === 4 || c === 5) return "☁️";
  if (c === 6 || c === 45 || c === 48) return "🌫️";
  if (c >= 95) return "⛈️";
  if (c >= 80 && c < 90) return "🌨️";
  if (c >= 70 && c < 80) return "❄️";
  if (c >= 60 && c < 70) return c < 63 ? "🌦️" : "🌧️";
  if (c >= 7 && c < 60) return "🌦️";
  return "☁️";
};

const yrSymbol = (code) => {
  if (!code) return "";
  const night = code.endsWith("_night");
  if (code.includes("thunder")) return "⛈️";
  if (code.includes("sleet")) return "🌨️";
  if (code.includes("snow")) return "❄️";
  if (code.includes("showers")) return "🌦️";
  if (code.includes("rain")) return "🌧️";
  if (code.startsWith("fog")) return "🌫️";
  if (code.startsWith("clearsky")) return night ? "🌙" : "☀️";
  if (code.startsWith("fair")) return night ? "🌙" : "🌤️";
  if (code.startsWith("partlycloudy")) return night ? "☁️" : "⛅";
  return "☁️";
};

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hhmm = (n) => {
  const s = String(n).padStart(4, "0");
  return `${s.slice(0, 2)}:${s.slice(2)}`;
};
const hm = (mins, lang) => {
  const m = Math.round(mins);
  return `${Math.floor(m / 60)} ${tr(lang, "hours")} ${String(m % 60).padStart(2, "0")} ${tr(lang, "minute")}`;
};

// Day length in minutes from latitude and day of year (standard approximation).
const dayLength = (lat, date) => {
  const n = Math.floor((date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5);
  const decl = (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI / 365) * (n - 81));
  const cosH = Math.max(-1, Math.min(1, -Math.tan(lat * Math.PI / 180) * Math.tan(decl)));
  return (2 * Math.acos(cosH) * 180 / Math.PI / 15) * 60;
};

async function searchCities(hass, query) {
  return hass.callWS({
    type: "dmi_forecast/search", query,
    language: hass.locale?.language || "en",
  });
}

function optionsHtml(list, lang) {
  return list.length
    ? list.map((c) => `<div class="opt" data-id="${esc(c.id)}" data-name="${esc(c.name)}">
        ${esc(c.name)} <small>${esc([c.region, c.country].filter(Boolean).join(", "))}</small></div>`).join("")
    : `<div class="opt none">${tr(lang, "noForecast")}</div>`;
}

function bindSearch(root, getHass, onPick) {
  const input = root.querySelector("input[type=search]");
  const results = root.querySelector(".results");
  if (!input) return;
  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2) { results.innerHTML = ""; return; }
      try {
        const hass = getHass();
        results.innerHTML = optionsHtml(await searchCities(hass, q), hass.locale?.language || "en");
        results.querySelectorAll(".opt[data-id]").forEach((el) =>
          el.addEventListener("click", () => {
            results.innerHTML = "";
            input.value = "";
            onPick({ id: el.dataset.id, name: el.dataset.name });
          }));
      } catch (e) {
        results.innerHTML = `<div class="opt none">${esc(e.message)}</div>`;
      }
    }, 300);
  });
}

class DmiForecastCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("dmi-forecast-card-editor");
  }

  static getStubConfig() {
    return { city_id: "2618425", city_name: "København" };
  }

  connectedCallback() {
    this._resizeObserver = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width > 0 && width !== this._observedWidth) {
        this._observedWidth = width;
        if (this._config) this._render();
      }
    });
    this._resizeObserver.observe(this);
  }

  setConfig(config) {
    this._config = { show_search: true, ...config };
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem("dmi-forecast-toggles")) || {}; } catch (e) { /* ignore */ }
    this._show = { dmi: true, yr: true, days10: true, ...saved };
    this._data = null;
    this._yr = null;
    this._error = null;
    this._loadedId = null;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._loadedId || this._loadedId !== this._cityId()) this._load();
    if (!this._timer) this._timer = setInterval(() => this._load(), 15 * 60 * 1000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    this._timer = null;
    this._resizeObserver?.disconnect();
    this._observedWidth = null;
  }

  getCardSize() {
    return 12;
  }

  _cityId() {
    return this._override?.id ?? this._config?.city_id;
  }

  async _load() {
    const id = this._cityId();
    if (!id || !this._hass) return;
    this._loadedId = id;
    try {
      this._data = await this._hass.callWS({ type: "dmi_forecast/forecast", city_id: String(id) });
      this._error = null;
    } catch (err) {
      this._error = err.message || "Could not load forecast";
      this._render();
      return;
    }
    try {
      this._yr = await this._hass.callWS({
        type: "dmi_forecast/yr", lat: this._data.latitude, lon: this._data.longitude,
      });
    } catch (err) {
      this._yr = null;
    }
    this._render();
  }

  _render() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const d = this._data;
    const lang = this._hass?.locale?.language || "en";
    let body;
    if (!this._cityId()) body = `<div class="msg">${tr(lang, "selectCity")}</div>`;
    else if (this._error) body = `<div class="msg">${esc(this._error)}</div>`;
    else if (!d) body = `<div class="msg">${tr(lang, "loading")}</div>`;
    else body = this._body(d, lang);

    const title = d?.city ?? this._override?.name ?? this._config?.city_name ?? "DMI";
    const search = this._config?.show_search
      ? `<div class="search"><input type="search" placeholder="${tr(lang, "searchCity")}" /><div class="results"></div></div>`
      : "";
    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <ha-card>
        <div class="head"><div class="city">${esc(title)}${d ? `, ${esc(d.country)}` : ""}</div>${search}</div>
        ${body}
        ${d ? `<div class="foot">${tr(lang, "updated")} ${esc(this._updated(d))} · DMI${this._yr ? " · YR/MET Norway" : ""}</div>` : ""}
      </ha-card>`;
    bindSearch(this.shadowRoot, () => this._hass, (c) => {
      this._override = c;
      this._data = null;
      this._yr = null;
      this._load();
      this._render();
    });
    this.shadowRoot.querySelectorAll(".tg input").forEach((el) =>
      el.addEventListener("change", () => {
        this._show[el.dataset.key] = el.checked;
        try { localStorage.setItem("dmi-forecast-toggles", JSON.stringify(this._show)); } catch (e) { /* ignore */ }
        this._render();
      }));
  }

  _updated(d) {
    const s = d.lastupdate || "";
    return s.length >= 12 ? `${s.slice(6, 8)}/${s.slice(4, 6)} ${s.slice(8, 10)}:${s.slice(10, 12)}` : "";
  }

  _body(d, lang) {
    const hasYr = !!this._yr;
    const show = { dmi: this._show.dmi, yr: this._show.yr && hasYr, days10: this._show.days10 };
    const dmi = this._dmiSeries(d);
    const yr = hasYr ? this._yrSeries(this._yr) : [];
    const tz = d.timezone || "UTC";
    const t0 = dmi[0].t;
    const t1 = t0 + 48 * HOUR;
    const tEnd = Math.max(dmi[dmi.length - 1].t, yr.length ? yr[yr.length - 1].t : 0);
    const ctx = { dmi, yr, show, tz, lang };
    const panels = [this._chart({ ...ctx, a: t0, b: t1, hourly: true, id: "p1" })];
    if (show.days10 && tEnd > t1 + 6 * HOUR) {
      panels.push(this._chart({ ...ctx, a: t1, b: tEnd, hourly: false, id: "p2" }));
    }
    return `${this._header(d, show, lang)}${panels.join("")}`;
  }

  _header(d, show, lang) {
    const lat = d.latitude;
    const today = new Date();
    const len = dayLength(lat, today);
    const delta = len - dayLength(lat, new Date(today - 864e5));
    const ds = Math.round(Math.abs(delta) * 60);
    const change = ds === 0 ? tr(lang, "unchanged") :
      `${tr(lang, delta > 0 ? "lengthened" : "shortened")} ${ds >= 60 ? `${Math.floor(ds / 60)} ${tr(lang, "minute")} ` : ""}${ds % 60} s`;
    const a = (d.aggData || [])[0];
    const temps = a
      ? `<div class="mm">${tr(lang, "minimum")} <b class="lo">${a.minTemp}°</b> ${tr(lang, "maximum")} <b class="hi">${a.maxTemp}°</b></div>` : "";
    const sw = (key, label) => `
      <label class="tg"><span>${label}</span>
        <input type="checkbox" data-key="${key}" ${show[key] ? "checked" : ""}/><i></i></label>`;
    return `<div class="info">
      <div class="sun">🌅 ${hhmm(d.sunrise)} &nbsp; 🌇 ${hhmm(d.sunset)}</div>
      <div>${tr(lang, "todayLength")}: ${hm(len, lang)} ${change}.</div>${temps}
      <div class="toggles">${sw("dmi", "DMI")}${this._yr ? sw("yr", "YR") : ""}${sw("days10", tr(lang, "days10"))}</div>
    </div>`;
  }

  _dmiSeries(d) {
    const pts = (d.timeserie || []).map((p) => ({
      t: Date.parse(p.localTimeIso), temp: p.temp, wind: p.windSpeed, gust: p.windGust,
      dir: p.windDegree, sym: dmiSymbol(p.symbol),
      p: p.precip1 ?? (p.precip3 != null ? p.precip3 / 3 : p.precip6 != null ? p.precip6 / 6 : null),
    }));
    pts.forEach((p, i) => {
      p.pa = i ? pts[i - 1].t : p.t - HOUR;
      p.pb = p.t;
    });
    return pts;
  }

  _yrSeries(list) {
    return list.map((p) => {
      const t = Date.parse(p.time);
      return {
        t, temp: p.temp, wind: p.wind, gust: p.gust, dir: p.dir, sym: yrSymbol(p.symbol),
        p: p.precip, pa: t, pb: t + (p.span || 1) * HOUR,
      };
    });
  }

  _chart({ dmi, yr, show, tz, lang, a, b, hourly, id }) {
    const W = 480, L = 40, R = 40, X0 = L, X1 = W - R;
    const x = (t) => X0 + ((t - a) / (b - a)) * (X1 - X0);
    const inRange = (p) => p.t >= a - HOUR && p.t <= b + HOUR;
    const series = [];
    if (show.dmi) series.push({ key: "dmi", pts: dmi.filter(inRange), dash: "", label: "DMI", pc: COLORS.dmiPrecip, po: 1 });
    if (show.yr) series.push({ key: "yr", pts: yr.filter(inRange), dash: "5 3", label: "YR", pc: COLORS.yrPrecip, po: 0.6 });
    if (!series.length) return "";

    const fmtParts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    const localHM = (t) => {
      const parts = fmtParts.formatToParts(new Date(t));
      return [Number(parts.find((p) => p.type === "hour").value),
              Number(parts.find((p) => p.type === "minute").value)];
    };
    const midnights = [];
    for (let t = Math.ceil(a / 9e5) * 9e5; t < b; t += 9e5) {
      const [h, m] = localHM(t);
      if (h === 0 && m === 0) midnights.push(t);
    }
    const iconStep = hourly ? 3 : 6;
    const iconTimes = [];
    for (let t = Math.ceil(a / 9e5) * 9e5; t <= b; t += 9e5) {
      const [h, m] = localHM(t);
      if (m === 0 && h % iconStep === 0 && t >= a) iconTimes.push([t, h]);
    }
    const chartWidth = this.clientWidth ? Math.max(1, this.clientWidth - 26) : W;
    const scale = chartWidth / W;
    // Lower panel: icons grow with the chart up to MAX_ICON_PX, then extra intervals are shown instead.
    // Once every interval fits, icons grow again to fill the available spacing.
    const stepPx = (X1 - X0) * scale * iconStep * HOUR / (b - a);
    const iconPx = hourly ? 15 * scale : Math.min(15 * scale, Math.max(MAX_ICON_PX, stepPx / 1.7));
    const iconSize = iconPx / scale;
    const minIconGap = hourly ? Math.max(18, 24 / scale) : Math.max(24, iconPx * 1.6) / scale;
    let lastIconX = -Infinity;
    const weatherIconTimes = iconTimes.filter(([t]) => {
      const position = x(t);
      if (position - lastIconX < minIconGap - 0.01) return false;
      lastIconX = position;
      return true;
    });
    const nearest = (pts, t) => {
      let best = null;
      for (const p of pts) if (!best || Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
      return best && Math.abs(best.t - t) <= 4 * HOUR ? best : null;
    };

    const parts = [];
    let y = 0;
    const text = (px, py, s, extra = "") => `<text x="${px}" y="${py}" ${extra}>${s}</text>`;

    if (hourly) {
      y += 14;
      parts.push(weatherIconTimes.map(([t, h]) => text(x(t), y, h, `class="hr" text-anchor="middle"`)).join(""));
    }
    for (const s of series) {
      y += 20;
      parts.push(weatherIconTimes.map(([t]) => {
        const p = nearest(s.pts, t);
        return p ? text(x(t), y, p.sym, `class="ico" text-anchor="middle"`) : "";
      }).join(""));
    }
    y += 16;
    const bounds = [a, ...midnights, b];
    const dayFmt = new Intl.DateTimeFormat(lang, { timeZone: tz, weekday: hourly ? "long" : "short" });
    for (let i = 0; i < bounds.length - 1; i++) {
      const w = x(bounds[i + 1]) - x(bounds[i]);
      if (w < 30) continue;
      parts.push(text((x(bounds[i]) + x(bounds[i + 1])) / 2, y,
        esc(dayFmt.format(new Date((bounds[i] + bounds[i + 1]) / 2))), `class="day" text-anchor="middle"`));
    }
    y += 6;

    const gridV = (top, h) => midnights.map((t) =>
      `<line x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${top + h}" class="sep"/>`).join("");
    const pathOf = (pts, fy, key) => {
      let dstr = "", pen = false;
      for (const p of pts) {
        if (p[key] == null) { pen = false; continue; }
        dstr += `${pen ? "L" : "M"}${x(p.t).toFixed(1)} ${fy(p[key]).toFixed(1)}`;
        pen = true;
      }
      return dstr;
    };

    // Temperature chart with precipitation bars
    const tH = 110, tTop = y;
    const temps = series.flatMap((s) => s.pts.map((p) => p.temp)).filter((v) => v != null);
    let lo = Math.floor((Math.min(...temps, 0) - 0.5) / 5) * 5;
    let hi = Math.ceil((Math.max(...temps, 5) + 0.5) / 5) * 5;
    if (hi - lo < 15) hi = lo + 15;
    const ty = (v) => tTop + tH - ((v - lo) / (hi - lo)) * tH;
    const precs = series.flatMap((s) => s.pts.map((p) => p.p)).filter((v) => v != null);
    const pMax = Math.max(2, Math.ceil(Math.max(0, ...precs) / 2) * 2);
    const py = (v) => tTop + tH - (Math.min(v, pMax) / pMax) * tH;
    const y0 = ty(0);
    let g = `<rect x="${X0}" y="${tTop}" width="${X1 - X0}" height="${tH}" class="plot"/>`;
    for (let v = lo; v <= hi; v += 5) {
      g += `<line x1="${X0}" x2="${X1}" y1="${ty(v)}" y2="${ty(v)}" class="grid"/>` +
        text(X0 - 4, ty(v) + 3, `${v}°C`, `class="ax" text-anchor="end"`);
    }
    for (let v = 0; v <= pMax; v += pMax / 2) {
      g += text(X1 + 4, py(v) + 3, `${v}mm`, `class="ax"`);
    }
    for (const s of series) {
      g += s.pts.filter((p) => p.p).map((p) => {
        const x1 = Math.max(x(p.pa), X0), x2 = Math.min(x(p.pb), X1);
        return x2 > x1
          ? `<rect x="${x1.toFixed(1)}" y="${py(p.p).toFixed(1)}" width="${Math.max(x2 - x1 - 0.5, 0.5).toFixed(1)}"
              height="${(tTop + tH - py(p.p)).toFixed(1)}" fill="${s.pc}" opacity="${s.po}"/>` : "";
      }).join("");
    }
    g += gridV(tTop, tH);
    g += `<clipPath id="${id}up"><rect x="${X0}" y="${tTop}" width="${X1 - X0}" height="${y0 - tTop}"/></clipPath>
          <clipPath id="${id}dn"><rect x="${X0}" y="${y0}" width="${X1 - X0}" height="${tTop + tH - y0}"/></clipPath>`;
    for (const s of series) {
      const dd = pathOf(s.pts, ty, "temp");
      g += `<path d="${dd}" clip-path="url(#${id}up)" stroke="${COLORS.temp}" stroke-dasharray="${s.dash}" class="ln"/>
            <path d="${dd}" clip-path="url(#${id}dn)" stroke="${COLORS.cold}" stroke-dasharray="${s.dash}" class="ln"/>`;
    }
    g += `<line x1="${X0}" x2="${X1}" y1="${y0}" y2="${y0}" class="zero"/>`;
    parts.push(g);
    y = tTop + tH + 16;

    const legend = (items) => {
      const step = (W - 20) / items.length;
      return items.map((it, i) => {
        const lx = 10 + i * step;
        const swatch = it.bar
          ? `<rect x="${lx}" y="${y - 9}" width="8" height="10" fill="${it.color}" opacity="${it.op || 1}"/>`
          : `<line x1="${lx}" x2="${lx + 18}" y1="${y - 4}" y2="${y - 4}" class="${it.cls || ""}"
              ${it.color ? `stroke="${it.color}"` : ""} stroke-width="2.5" stroke-dasharray="${it.dash || ""}"/>`;
        return swatch + text(lx + (it.bar ? 12 : 22), y, it.label, `class="lg"`);
      }).join("");
    };
    const tLegend = [];
    for (const s of series) {
      tLegend.push({ color: COLORS.temp, dash: s.dash, label: s.label });
      tLegend.push({ bar: true, color: s.pc, op: s.po, label: `${s.label} ${tr(lang, "precip")}` });
    }
    parts.push(legend(tLegend));
    y += 10;

    // Wind chart
    const wH = 90, wTop = y;
    const winds = series.flatMap((s) => s.pts.flatMap((p) => [p.wind, p.gust])).filter((v) => v != null);
    const wMax = Math.max(10, Math.ceil(Math.max(...winds) / 5) * 5);
    const wy = (v) => wTop + wH - (v / wMax) * wH;
    let w = `<rect x="${X0}" y="${wTop}" width="${X1 - X0}" height="${wH}" class="plot"/>`;
    for (let v = 0; v <= wMax; v += 5) {
      w += `<line x1="${X0}" x2="${X1}" y1="${wy(v)}" y2="${wy(v)}" class="grid"/>` +
        text(X0 - 4, wy(v) + 3, `${v}m/s`, `class="ax" text-anchor="end"`);
    }
    w += gridV(wTop, wH);
    for (const s of series) {
      w += `<path d="${pathOf(s.pts, wy, "gust")}" stroke="${COLORS.gust}" stroke-dasharray="${s.dash}" class="ln"/>
            <path d="${pathOf(s.pts, wy, "wind")}" stroke-dasharray="${s.dash}" class="ln wind"/>`;
    }
    parts.push(w);
    y = wTop + wH + 16;
    const wLegend = [];
    for (const s of series) {
      wLegend.push({ cls: "wind", dash: s.dash, label: `${s.label} ${tr(lang, "wind")}` });
      if (s.pts.some((p) => p.gust != null)) wLegend.push({ color: COLORS.gust, dash: s.dash, label: `${s.label} ${tr(lang, "gust")}` });
    }
    parts.push(legend(wLegend));
    y += 8;

    // Wind direction arrows
    for (const s of series) {
      y += 18;
      parts.push(text(4, y, s.label, `class="lg"`));
      parts.push(iconTimes.map(([t]) => {
        const p = nearest(s.pts, t);
        return p && p.dir != null
          ? `<text x="${x(t)}" y="${y}" class="arrow" text-anchor="middle"
              transform="rotate(${(p.dir + 180) % 360} ${x(t)} ${y - 5})">↑</text>` : "";
      }).join(""));
    }
    y += 8;
    const iconStyle = hourly ? "" : ` style="--icon-size:${iconSize.toFixed(2)}px"`;
    return `<div class="panel"><svg viewBox="0 0 ${W} ${y}"${iconStyle} xmlns="http://www.w3.org/2000/svg">${parts.join("")}</svg></div>`;
  }
}

class DmiForecastCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
  }

  _render() {
    if (!this._built) {
      this._built = true;
      this.innerHTML = `
        <style>
          .ed input[type=search]{width:100%;box-sizing:border-box;padding:10px;font-size:16px;
            border:1px solid var(--divider-color);border-radius:6px;
            background:var(--card-background-color);color:var(--primary-text-color)}
          .ed .opt{padding:8px 10px;cursor:pointer;border-bottom:1px solid var(--divider-color)}
          .ed .opt:hover{background:var(--secondary-background-color)}
          .ed small,.ed .cur{color:var(--secondary-text-color)}
          .ed .cur{margin:8px 0}
        </style>
        <div class="ed"><div class="cur"></div>
          <input type="search" placeholder="${tr(this._hass?.locale?.language || "en", "editorPlaceholder")}" />
          <div class="results"></div></div>`;
      bindSearch(this, () => this._hass, (c) => {
        this._config = { ...this._config, city_id: c.id, city_name: c.name };
        this.dispatchEvent(new CustomEvent("config-changed", {
          detail: { config: this._config }, bubbles: true, composed: true,
        }));
        this._render();
      });
    }
    const lang = this._hass?.locale?.language || "en";
    this.querySelector(".cur").textContent = this._config?.city_name
      ? `${tr(lang, "selected")} ${this._config.city_name} (id ${this._config.city_id})`
      : tr(lang, "noCitySelected");
  }
}

const STYLE = `
  :host{display:block}
  ha-card{padding:12px;overflow:hidden}
  .head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px}
  .city{font-size:1.4em;font-weight:500}
  .search{position:relative;min-width:140px}
  .search input{width:100%;box-sizing:border-box;padding:6px 8px;border-radius:6px;
    border:1px solid var(--divider-color);background:var(--card-background-color);color:var(--primary-text-color)}
  .results{position:absolute;right:0;left:0;z-index:5;background:var(--card-background-color);
    box-shadow:0 2px 8px rgba(0,0,0,.3);border-radius:6px}
  .opt{padding:6px 8px;cursor:pointer}.opt:hover{background:var(--secondary-background-color)}
  .opt small{color:var(--secondary-text-color)}
  .msg{padding:24px 0;text-align:center;color:var(--secondary-text-color)}
  .info{border:1px solid var(--divider-color);border-radius:10px;padding:8px;margin-bottom:10px;
    text-align:center;background:var(--secondary-background-color);line-height:1.5}
  .sun{font-size:1.15em;font-weight:500}
  .lo{color:#2f8fe0}.hi{color:#c0392b}
  .toggles{display:flex;justify-content:flex-start;gap:18px;margin-top:6px}
  .tg{display:flex;align-items:center;gap:8px;cursor:pointer}
  .tg input{display:none}
  .tg i{width:44px;height:24px;border-radius:12px;background:var(--disabled-text-color,#999);position:relative;transition:.2s}
  .tg i::after{content:"";position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.2s}
  .tg input:checked + i{background:var(--primary-color,#2f5fe0)}
  .tg input:checked + i::after{left:22px}
  .panel{border:1px solid var(--divider-color);border-radius:10px;margin-bottom:10px;
    background:var(--secondary-background-color);padding:6px 0}
  svg{display:block;width:100%;height:auto;font-family:inherit}
  svg text{fill:var(--primary-text-color)}
  svg line,svg path{vector-effect:non-scaling-stroke}
  .hr{font-size:11px;font-weight:600}
  .ico{font-size:var(--icon-size,15px)}
  .day{font-size:11px;font-weight:600}
  .ax{font-size:8.5px;fill:var(--secondary-text-color)}
  .lg{font-size:9.5px}
  .arrow{font-size:14px}
  .plot{fill:var(--card-background-color);opacity:.7}
  .grid{stroke:var(--divider-color);stroke-width:.6}
  .sep{stroke:var(--primary-text-color);stroke-width:1.2;opacity:.6}
  .ln{fill:none;stroke-width:1.8;stroke-linejoin:round}
  .wind{stroke:var(--primary-text-color)}
  .zero{stroke:var(--primary-text-color);stroke-width:1.6}
  .foot{font-size:.75em;color:var(--secondary-text-color);text-align:center}
`;

customElements.define("dmi-forecast-card", DmiForecastCard);
customElements.define("dmi-forecast-card-editor", DmiForecastCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "dmi-forecast-card",
  name: "DMI Forecast",
  description: "DMI vs YR forecast charts for any city DMI covers",
});
