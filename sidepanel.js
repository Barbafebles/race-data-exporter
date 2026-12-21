import { GROUPS } from "./api-catalog.js";
import { DEFAULT_SETTINGS, MAX_PAGES, estimateRequests, fetchAll, getSettings, saveSettings } from "./gpro-api.js";
import { saveResults } from "./export.js";
import { renderDashboard, renderPlayerData, renderTechnicalData, headlineFor } from "./player-view.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

let settings = { ...DEFAULT_SETTINGS };
let results = null;
const boxes = new Map();

// ---- Selección de secciones y opciones ----

function updateEstimate() {
  const n = estimateRequests(settings);
  $("estimate").textContent = `${settings.selected.length} secciones · máx. ${n} ${n === 1 ? "petición" : "peticiones"}`;
  $("fetch").disabled = settings.selected.length === 0;
}

function store(changes) {
  Object.assign(settings, changes);
  updateEstimate();
  return saveSettings(changes);
}

function setOption(section, key, value) {
  const own = { ...settings.options[section], [key]: value };
  if (!value) delete own[key];
  store({ options: { ...settings.options, [section]: own } });
}

function optionField(section, p) {
  const value = settings.options[section.name]?.[p.key] ?? "";
  const input = p.type === "select"
    ? el("select", {}, ...p.options.map(([v, text]) => el("option", { value: v, textContent: text })))
    : el("input", { type: p.type, placeholder: p.hint || "", ...(p.type === "number" ? { min: p.min ?? 0 } : {}) });
  if (p.max) input.max = p.max;
  input.value = value;
  input.addEventListener("change", () => setOption(section.name, p.key, input.value.trim()));
  return el("label", {}, p.label + " ", input);
}

function sectionRow(section) {
  const box = el("input", { type: "checkbox", checked: settings.selected.includes(section.name) });
  boxes.set(section.name, box);
  box.addEventListener("change", () => {
    const rest = settings.selected.filter((n) => n !== section.name);
    store({ selected: box.checked ? [...rest, section.name] : rest });
  });
  const label = el("label", { className: "pick" }, box, el("span", { textContent: section.name }));
  if (section.supporter) label.append(el("small", { textContent: "Supporter" }));
  const row = el("div", { className: "pick-row" }, label);
  if (section.note) row.append(el("small", { className: "pick-note", textContent: section.note }));

  const fields = (section.params || []).filter((p) => !p.common);
  if (section.pages) fields.unshift({ key: "maxPages", label: "Páginas", type: "number", hint: "1", min: 1, max: MAX_PAGES });
  if (fields.length) {
    row.append(el("details", { className: "pick-options" },
      el("summary", { textContent: "Opciones" }),
      el("div", { className: "option-grid" }, ...fields.map((p) => optionField(section, p)))));
  }
  return row;
}

function renderPicker() {
  boxes.clear();
  $("sections").replaceChildren(...GROUPS.map(([title, sections]) =>
    el("fieldset", { className: "pick-group" }, el("legend", { textContent: title }), ...sections.map(sectionRow))));
  for (const id of ["season", "race", "group", "format"]) $(id).value = settings[id];
  updateEstimate();
}

function selectAll(names) {
  for (const [name, box] of boxes) box.checked = names.includes(name);
  store({ selected: names });
}

// ---- Resultados ----

function statusLabel(r) {
  if (r.status === "OK") return ["ok", "Descargado"];
  if (r.status === "SIN DATOS") return ["skip", "Sin datos"];
  if (r.status === "OMITIDO") return ["skip", "Omitido"];
  return ["err", r.status.startsWith("ACCESO") ? "Sin acceso" : "No disponible"];
}

function resultItem(r) {
  const [css, label] = statusLabel(r);
  const headline = settings.viewMode === "player" && r.status === "OK" ? headlineFor(r.name, r.data) : "";
  const item = el("details", { className: "item" },
    el("summary", {},
      el("span", {}, r.name, ...(headline ? [el("span", { className: "headline", textContent: headline })] : [])),
      el("span", { className: "status " + css, textContent: label })));
  // El contenido se dibuja al desplegar: algunas secciones son muy grandes.
  item.addEventListener("toggle", () => {
    if (!item.open || item.childElementCount > 1) return;
    if (r.note) item.append(el("p", { className: "more", textContent: r.note }));
    if (r.status === "OK") item.append(settings.viewMode === "technical" ? renderTechnicalData(r.name, r.data, r.route, r.fields) : renderPlayerData(r.name, r.data));
  });
  return item;
}

function renderResults() {
  if (!results) return;
  $("results").hidden = false;
  $("view-mode-label").textContent = `Vista ${settings.viewMode === "technical" ? "técnica" : "jugador"} · Cambiar en Ajustes`;
  const blocks = [];
  if (settings.viewMode === "player") {
    const dash = renderDashboard(Object.fromEntries(results.filter((r) => r.status === "OK").map((r) => [r.name, r.data])));
    if (dash) blocks.push(dash);
  }
  for (const [title, sections] of GROUPS) {
    const items = sections.map((s) => results.find((r) => r.name === s.name)).filter(Boolean);
    if (!items.length) continue;
    blocks.push(el("section", { className: "data-block" },
      el("div", { className: "block-head" }, el("span", { textContent: title }),
        el("span", { className: "count", textContent: `${items.filter((r) => r.status === "OK").length}/${items.length}` })),
      el("div", { className: "block-body" }, ...items.map(resultItem))));
  }
  $("blocks").replaceChildren(...blocks);
}

// ---- Descarga ----

async function save(summary = "") {
  $("save").disabled = true;
  try {
    const saved = await saveResults(results, settings);
    $("notice").textContent = [summary, saved ? "Archivo guardado." : "No se guardó el archivo. Pulsa «Guardar otra vez» para elegir la carpeta."].filter(Boolean).join(" ");
  } catch (e) {
    $("notice").textContent = `${summary} No se pudo guardar el archivo: ${e.message}`.trim();
  } finally {
    $("save").disabled = false;
  }
}

async function download() {
  settings = await getSettings();
  if (!settings.token && settings.selected.some((n) => !n.startsWith("Mercado completo"))) {
    $("notice").textContent = "Falta tu token de la API de GPRO. Pégalo en Ajustes.";
    return;
  }
  if (settings.race && !settings.season) {
    $("notice").textContent = "Para una carrera concreta, indica también la temporada.";
    return;
  }
  $("fetch").disabled = true;
  $("save").disabled = true;
  $("progress").classList.remove("hidden");
  $("notice").textContent = "Descargando…";
  try {
    const r = await fetchAll(settings, ({ done, total, current }) => {
      $("bar").style.width = `${Math.round((done / total) * 100)}%`;
      $("plabel").textContent = `${done}/${total} ${current}`;
    });
    results = r.results;
    if (r.minRemaining !== null) $("quota").textContent = `API: quedan ${r.minRemaining}`;
    renderResults();
    const ok = results.filter((x) => x.status === "OK").length;
    const summary = `${ok} de ${results.length} secciones descargadas.${r.stopped ? ` ${r.stopped}.` : ""}`;
    if (ok) {
      $("picker").open = false;
      await save(summary);
    } else {
      $("notice").textContent = summary;
    }
  } catch (e) {
    $("notice").textContent = "Error inesperado: " + e.message;
  } finally {
    $("progress").classList.add("hidden");
    updateEstimate();
  }
}

$("fetch").addEventListener("click", download);
$("save").addEventListener("click", () => save());
$("openOptions").addEventListener("click", (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
$("all").addEventListener("click", () => selectAll([...boxes.keys()]));
$("none").addEventListener("click", () => selectAll([]));
for (const id of ["season", "race", "group", "format"]) $(id).addEventListener("change", () => store({ [id]: $(id).value.trim() }));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  for (const key of ["viewMode", "lang", "askFolder", "token"]) if (changes[key]) settings[key] = changes[key].newValue ?? DEFAULT_SETTINGS[key];
  if (changes.viewMode) renderResults();
});

settings = await getSettings();
renderPicker();
if (!settings.token) $("notice").textContent = "Para empezar, pega tu token de la API de GPRO en Ajustes.";
