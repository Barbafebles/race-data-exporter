// Convierte los resultados en un Excel con tablas o en JSON, y los guarda.
import { cleanText } from "./text.js";
import { buildXlsx, sheetName } from "./xlsx-writer.js";

// Números de verdad para poder sumar y filtrar; el HTML de GPRO, como texto limpio.
export function cellValue(v) {
  if (v === null || v === undefined) return "";
  if (typeof v !== "string") return v;
  const t = v.trim();
  return /^[+-]?(0|[1-9]\d{0,14})(\.\d{1,10})?$/.test(t) ? Number(t) : cleanText(t);
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isNested = (v) => Array.isArray(v) && v.some((x) => x !== null && typeof x === "object");

// Estos campos solo sirven para dibujar la web. El JSON los conserva todos.
const LOOKS = /^(\w*[cC]olor|manArrow|separator|picPath|logo|livery\w*|detailedLivery|topLayer|disabled|selected)$/;
const INTERNAL = /^(loadingDataState|loadingData|segmentSelected|ignoreRefCheck|apiRequestsRemaining|debug\d*|show\w+|\w+Invalid|\w+Color)$/;
const SELECTORS = /^(groups|racesToSelect|lapsSelect|sections|seasons|Ranges|\w+Ranges)$/;
const RACE_SELECTORS = /^(races|nations|teams)$/;
// Columnas que identifican a qué fila pertenece una lista interior.
const KEYS = ["Vuelta", "lapNb", "idx", "name", "IDM"];

const LABELS = {
  managers: "Mánagers", managersSG: "Parrilla", managersQ1: "Q1", managersQ2: "Q2", q1Data: "Q1", q2Data: "Q2", sgData: "Parrilla",
  laps: "Vueltas", pits: "Paradas", practiceLaps: "Práctica", setupsUsed: "Reglajes", transactions: "Movimientos", problems: "Problemas",
  events: "Eventos", nextSeasonEvents: "Próxima", history: "Historial", tracks: "Lista", suppliers: "Proveedores", data: "Datos",
  drivers: "Pilotos", tds: "Directores", scatterData: "Resumen", driverTransfers: "Pilotos", tdTransfers: "Directores",
  sponsors: "Lista", carSpots: "Contratos", ongNegs: "Negociaciones", comms: "Mensajes", prevWork: "Equipos previos",
  availTrainings: "Formación", stintsDone: "Tandas", lapsDone: "Vueltas", friends: "Amigos", teammates: "Compañeros",
  replayData: "Vueltas", weather: "Clima", playerData: "Tu coche", blockingData: "Bloqueos", trackSections: "Tramos",
  participants: "Participantes", hours: "Horas", options: "Opciones", results: "Resultados", driComments: "Comentarios",
  dataGraph: "Gráfico", dataGraphPts: "Gráfico puntos",
};
const label = (key) => LABELS[key] || key;

// Convierte registros en una o varias tablas: las listas interiores van aparte, con la clave de su fila.
function toTables(key, records) {
  const rows = [];
  const inner = new Map();
  for (const record of records) {
    const row = {};
    const lists = [];
    const walk = (obj, prefix) => {
      for (const [k, v] of Object.entries(obj)) {
        const name = prefix ? `${prefix}.${k}` : k;
        if (!prefix && LOOKS.test(k)) continue;
        if (isObject(v)) walk(v, name);
        else if (isNested(v)) lists.push([name, v]);
        else row[name] = Array.isArray(v) ? v.map(cellValue).join(", ") : cellValue(v);
      }
    };
    if (isObject(record)) walk(record, "");
    else if (Array.isArray(record)) record.forEach((v, i) => { row[i + 1] = isObject(v) || Array.isArray(v) ? JSON.stringify(v) : cellValue(v); });
    else row.Valor = cellValue(record);
    rows.push(row);
    const parent = Object.fromEntries(KEYS.filter((k) => row[k] !== undefined).slice(0, 2).map((k) => [k, row[k]]));
    for (const [name, list] of lists) {
      if (!inner.has(name)) inner.set(name, []);
      list.forEach((item, i) => inner.get(name).push({ ...parent, "Nº": i + 1, ...(isObject(item) ? item : { Valor: Array.isArray(item) ? item.join(", ") : item }) }));
    }
  }
  const filled = rows.filter((r) => Object.keys(r).length);
  const columns = [...new Set(filled.flatMap(Object.keys))];
  const main = columns.length ? [{ suffix: label(key), rows: [columns, ...filled.map((r) => columns.map((c) => r[c] ?? ""))] }] : [];
  return [...main, ...[...inner].flatMap(([name, list]) => toTables(name, list).map((t, i) => (i ? t : { ...t, suffix: LABELS[name] || `${label(key)} ${name}` })))];
}

// La repetición guarda cada vuelta como { "12": … }: se convierte en filas con la columna Vuelta.
function unrollLaps(list) {
  if (!list.length || !list.every((r) => isObject(r) && Object.keys(r).length === 1 && /^\d+$/.test(Object.keys(r)[0]))) return list;
  return list.flatMap((r) => {
    const [[lap, value]] = Object.entries(r);
    const Vuelta = Number(lap);
    if (isObject(value)) return [{ Vuelta, ...value }];
    if (isNested(value)) return value.map((v) => ({ Vuelta, ...(Array.isArray(v) ? numbered(v) : v) }));
    if (Array.isArray(value)) return value.length ? [{ Vuelta, ...numbered(value) }] : [];
    return [{ Vuelta, Valor: value }];
  });
}
const numbered = (list, name = "Dato") => Object.fromEntries(list.map((v, i) => [`${name} ${i + 1}`.trim(), v]));

// replayData: cada vuelta trae una lista { IDM: [nombre, tiempo, …, posición, …] }.
// GPRO no documenta esos campos: solo se nombran los que se reconocen y el resto queda como «Dato n».
function replayRows(list) {
  return list.flatMap((lap) => (Array.isArray(lap?.managers) ? lap.managers : []).flatMap((m) =>
    Object.entries(m || {}).filter(([, v]) => Array.isArray(v)).map(([IDM, v]) => {
      const { "Dato 1": Nombre, "Dato 2": time, "Dato 11": pos, ...rest } = numbered(v);
      return { Vuelta: lap.lapNb, "Posición": pos, IDM, Nombre, "Tiempo acumulado (ms)": time, ...rest };
    })));
}

// Divide una sección en datos sueltos (Campo / Valor) y una tabla por cada lista.
export function sectionTables(data) {
  if (Array.isArray(data)) return data.length ? toTables("", data).map((t, i) => (i ? t : { ...t, suffix: "" })) : [];
  const scalars = [["Campo", "Valor"]];
  const tables = [];
  const options = [];
  const skip = (k) => SELECTORS.test(k) || ("racesToSelect" in data && RACE_SELECTORS.test(k));
  const walk = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (INTERNAL.test(k)) continue;
      if (/^dataGraph/.test(key)) {
        // De los gráficos interesan los valores, no su configuración.
        if (Array.isArray(v?.series)) tables.push(...toTables(k, v.series.filter(isObject).map((s) => ({ name: s.name, ...(Array.isArray(s.data) && !isNested(s.data) ? numbered(s.data, "") : { data: s.data }) }))));
      } else if (Array.isArray(v)) {
        if (!v.length || skip(k)) continue;
        if (/Options$/.test(k)) options.push(...v.map((o) => ({ Elemento: k.replace(/Options$/, ""), ...(isObject(o) ? o : { Valor: o }) })));
        else tables.push(...toTables(k, k === "replayData" ? replayRows(v) : unrollLaps(v)));
      } else if (isObject(v)) walk(v, key);
      else scalars.push([key, cellValue(v)]);
    }
  };
  walk(data, "");
  if (options.length) tables.push(...toTables("options", options));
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
      const name = sheetName(part.suffix ? `${r.name.slice(0, Math.max(10, 28 - part.suffix.length)).trim()} - ${part.suffix}` : r.name, used);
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
