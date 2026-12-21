// Convierte los resultados en un Excel con tablas o en JSON, y los guarda.
import { buildXlsx, sheetName } from "./xlsx-writer.js";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", eacute: "é", hellip: "…" };
// Números de verdad para poder sumar y filtrar; el HTML de GPRO, como texto limpio.
export function cellValue(v) {
  if (v === null || v === undefined) return "";
  if (typeof v !== "string") return v;
  const t = v.trim();
  if (/^-?(0|[1-9]\d{0,14})(\.\d{1,10})?$/.test(t)) return Number(t);
  return t.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (m, e) => {
      if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
      const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }).trim();
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// Un registro -> una fila. Los objetos se abren en columnas y las listas quedan en una celda.
function toRow(record) {
  if (Array.isArray(record)) return Object.fromEntries(record.map((v, i) => [String(i + 1), typeof v === "object" && v !== null ? JSON.stringify(v) : cellValue(v)]));
  if (!isObject(record)) return { Valor: cellValue(record) };
  const row = {};
  const walk = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (isObject(v)) walk(v, key);
      else if (Array.isArray(v)) row[key] = v.some((x) => x !== null && typeof x === "object") ? JSON.stringify(v) : v.map(cellValue).join(", ");
      else row[key] = cellValue(v);
    }
  };
  walk(record, "");
  return row;
}

function table(list) {
  const rows = list.map(toRow);
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return [columns, ...rows.map((r) => columns.map((c) => r[c] ?? ""))];
}

// Listas de los desplegables de la web: no son datos de la sección.
const SELECTORS = /^(groups|racesToSelect|lapsSelect|Ranges|\w+Ranges)$/;
const RACE_SELECTORS = /^(seasons|races|nations|teams)$/;

// Divide una sección en datos sueltos (Campo / Valor) y una tabla por cada lista.
export function sectionTables(data) {
  if (Array.isArray(data)) return data.length ? [{ suffix: "", rows: table(data) }] : [];
  const scalars = [["Campo", "Valor"]];
  const tables = [];
  const skip = (k) => SELECTORS.test(k) || ("racesToSelect" in data && RACE_SELECTORS.test(k));
  const walk = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (Array.isArray(v)) {
        if (v.length && !skip(k)) tables.push({ suffix: key, rows: table(v) });
      } else if (isObject(v)) walk(v, key);
      else scalars.push([key, cellValue(v)]);
    }
  };
  walk(data, "");
  return [...(scalars.length > 1 ? [{ suffix: "", rows: scalars }] : []), ...tables];
}

export function buildSheets(results, { version = "", date = new Date() } = {}) {
  const used = new Set();
  const index = { name: sheetName("Índice", used), rows: [["Sección", "Estado", "Hoja", "Filas", "Nota"]], links: [] };
  const sheets = [index];
  for (const r of results) {
    const parts = r.status === "OK" ? sectionTables(r.data) : [];
    if (!parts.length) index.rows.push([r.name, r.status, "", "", r.note || ""]);
    for (const part of parts) {
      const name = sheetName(part.suffix ? `${r.name.slice(0, 18).trim()} - ${part.suffix}` : r.name, used);
      sheets.push({ name, rows: part.rows });
      index.rows.push([r.name, r.status, name, part.rows.length - 1, r.note || ""]);
      index.links.push({ ref: "C" + index.rows.length, sheet: name });
    }
  }
  index.rows.push(["Generado", "", "", "", `${date.toLocaleString("es-ES")} · versión ${version}`]);
  return sheets;
}

export function buildJson(results, { version = "", date = new Date() } = {}) {
  const sections = {};
  for (const r of results) if (r.status === "OK") sections[r.name] = { route: r.route, params: r.params || {}, data: r.data };
  return new Blob([JSON.stringify({ generated: date.toISOString(), version, sections }, null, 2)], { type: "application/json" });
}

export function fileName(format, date = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `GPRO_${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}_${p(date.getHours())}${p(date.getMinutes())}.${format}`;
}

// Devuelve true si se guardó y false si la persona canceló la ventana.
export async function saveResults(results, { format, askFolder }) {
  const info = { version: chrome.runtime.getManifest().version, date: new Date() };
  const blob = format === "json" ? buildJson(results, info) : await buildXlsx(buildSheets(results, info));
  const url = URL.createObjectURL(blob);
  try {
    const id = await chrome.downloads.download({ url, filename: fileName(format, info.date), saveAs: askFolder, conflictAction: "uniquify" });
    await finished(id);
    return true;
  } catch (e) {
    if (/cancel/i.test(e.message)) return false;
    throw e;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Espera a que el archivo esté en disco antes de liberar los datos.
async function finished(id) {
  let onChanged;
  try {
    await new Promise((resolve, reject) => {
      const check = (state, error) => {
        if (state === "complete") resolve();
        else if (state === "interrupted") reject(new Error(error || "No se pudo guardar"));
      };
      onChanged = (d) => { if (d.id === id && d.state) check(d.state.current, d.error?.current); };
      chrome.downloads.onChanged.addListener(onChanged);
      chrome.downloads.search({ id }).then(([d]) => d && check(d.state, d.error), reject);
    });
  } finally {
    chrome.downloads.onChanged.removeListener(onChanged);
  }
}
