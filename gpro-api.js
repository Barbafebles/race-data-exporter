// Cliente de solo lectura de la API oficial de GPRO.
// El token solo se envía a https://www.gpro.net, en la cabecera Authorization.
import { SECTIONS, DEFAULT_SELECTED, LANGS } from "./api-catalog.js";
import { readJson } from "./read-file.js";
import { cleanText } from "./text.js";

export const ORIGIN = "https://www.gpro.net";
export const MAX_PAGES = 50;
export const DEFAULT_SETTINGS = {
  token: "",
  lang: "es",
  viewMode: "player", // "player" o "technical"
  format: "xlsx", // "xlsx" o "json"
  askFolder: true, // true: "Guardar como"; false: carpeta de descargas
  season: "",
  race: "",
  group: "",
  selected: DEFAULT_SELECTED,
  options: {}, // { [sección]: { [parámetro]: valor } }
};

export async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  const settings = { ...DEFAULT_SETTINGS, ...stored };
  if (!LANGS.some(([code]) => code === settings.lang)) settings.lang = DEFAULT_SETTINGS.lang;
  return settings;
}

export async function saveSettings(settings) {
  await chrome.storage.local.set(settings);
}

// Parámetros de una sección a partir de los filtros comunes y sus opciones.
export function buildParams(section, settings) {
  const own = settings.options?.[section.name] || {};
  const params = {};
  const missing = [];
  const paired = settings.season && settings.race;
  for (const p of section.params || []) {
    if (p.common === "seasonRace") {
      if (paired) params[p.key] = `${settings.season},${settings.race}`;
    } else if (p.common) {
      if (settings[p.common] && (!p.pair || paired)) params[p.key] = settings[p.common];
    } else if (p.key === "scope") {
      if (own.scope) params.group = own.scope;
    } else if (own[p.key]) {
      params[p.key] = own[p.key];
    } else if (p.required) {
      missing.push(p.label);
    }
  }
  return { params, missing };
}

export function pagesFor(section, settings) {
  if (!section.pages) return 1;
  const n = Math.floor(Number(settings.options?.[section.name]?.maxPages));
  return Math.min(MAX_PAGES, Math.max(1, n || 1));
}

export function selectedSections(settings) {
  return SECTIONS.filter((s) => settings.selected.includes(s.name));
}

// Máximo de peticiones que gastará una descarga (el mercado completo no gasta).
export function estimateRequests(settings) {
  return selectedSections(settings).reduce((sum, s) => {
    if (s.market || buildParams(s, settings).missing.length) return sum;
    return sum + pagesFor(s, settings);
  }, 0);
}

async function request(url, token) {
  const headers = { Accept: "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const res = await fetch(url, { headers, credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(30000) });
  const buffer = await res.arrayBuffer();
  let data;
  let problem = "";
  try {
    data = await readJson(buffer);
  } catch (e) {
    problem = `${e.message} (${res.headers.get("content-type") || "sin tipo"}, ${buffer.byteLength} bytes)`;
  }
  const left = data?.apiRequestsRemaining;
  const remaining = left === undefined || left === null || left === "" ? NaN : Number(left);
  return { status: res.status, data, problem, remaining: Number.isFinite(remaining) ? remaining : null };
}

export function apiUrl(route, params, lang) {
  const url = new URL(`/${lang}/backend/api/v2/${route}`, ORIGIN);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

// Mensaje de la propia API, p. ej. en secciones solo para Supporters.
export function apiMessage(data) {
  if (!data || typeof data !== "object") return "";
  for (const key of ["errorMsg", "error", "errorMessage", "message"]) {
    if (typeof data[key] === "string" && data[key].trim()) return cleanText(data[key]).replace(/\s+/g, " ").replace(/^• /, "").slice(0, 240);
  }
  return "";
}

const META = /^(loadingDataState|loadingData|apiRequestsRemaining|error|errorMsg|errorMessage|message|status|code|isSupporter|debug\d*)$/;
export function hasContent(data) {
  if (Array.isArray(data)) return data.length > 0;
  return !!data && typeof data === "object" && Object.keys(data).some((k) => !META.test(k));
}

// Quita lo que no aporta datos: el dibujo de la cara del piloto y el correo de la cuenta.
export function cleanData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  const { faceSVG, faceJSON, email, ...rest } = data;
  return rest;
}

export const pause = { ms: 350 };
const wait = () => new Promise((r) => setTimeout(r, pause.ms));

export async function fetchSection(section, settings) {
  const base = { name: section.name, route: section.route || "GetMarketFile.asp" };
  const { params, missing } = buildParams(section, settings);
  if (missing.length) return { ...base, status: "OMITIDO", note: "Falta: " + missing.join(", ") };
  try {
    let r;
    let note = "";
    if (section.market) {
      const query = `GetMarketFile.asp?market=${section.market}&type=json`;
      r = await request(`${ORIGIN}/${query}`);
      if (r.status === 404) r = await request(`${ORIGIN}/${settings.lang}/${query}`);
    } else {
      r = await request(apiUrl(section.route, params, settings.lang), settings.token);
    }
    if (r.status !== 200) {
      const status = [401, 403, 429].includes(r.status) ? "ACCESO " + r.status : "NO DISPONIBLE";
      return { ...base, status, note: apiMessage(r.data) || `GPRO respondió ${r.status}`, apiRemaining: r.remaining };
    }
    if (r.data === undefined) return { ...base, status: "NO DISPONIBLE", note: "La respuesta no se pudo leer: " + r.problem, apiRemaining: null };
    let data = cleanData(r.data);
    let remaining = r.remaining;

    // QStandings llama a su lista managersQ1, managersQ2 o managersSG.
    const list = section.pages && Object.keys(data).find((k) => k.startsWith(section.pages.list) && Array.isArray(data[k]));
    if (list) {
      const { param, total } = section.pages;
      const available = Number(data[total]) || 1;
      const last = Math.min(available, pagesFor(section, settings));
      let done = 1;
      const rows = [...data[list]];
      for (let page = 2; page <= last; page++) {
        if (remaining !== null && remaining <= 2) break;
        await wait();
        const next = await request(apiUrl(section.route, { ...params, [param]: page }, settings.lang), settings.token);
        if (next.remaining !== null) remaining = next.remaining;
        if (next.status !== 200 || !Array.isArray(next.data?.[list])) break;
        rows.push(...next.data[list]);
        done = page;
      }
      data = { ...data, [list]: rows };
      if (done < available) note = `Páginas ${done} de ${available}`;
    }
    const message = apiMessage(data);
    const locked = section.supporter && message && !Object.values(data).some((v) => Array.isArray(v) && v.length);
    if (locked || !hasContent(data)) return { ...base, status: "SIN DATOS", note: message || "Respuesta vacía", data, apiRemaining: remaining };
    return { ...base, status: "OK", note: [note, message].filter(Boolean).join(" · "), data, params, fields: countFields(data), apiRemaining: remaining };
  } catch (e) {
    return { ...base, status: "NO DISPONIBLE", note: e.name === "TimeoutError" ? "Tiempo agotado" : "Error de red", apiRemaining: null };
  }
}

// Descarga las secciones elegidas. Se detiene con 403/429, si el token no vale o si quedan 2 peticiones o menos.
// Un 401 aislado no detiene el resto: TrackProfile lo devuelve al final de temporada.
export async function fetchAll(settings, onProgress = () => {}) {
  const sections = selectedSections(settings);
  const results = [];
  let minRemaining = null;
  let stopped = "";
  let tokenWorks = false;
  for (const [i, section] of sections.entries()) {
    onProgress({ done: i, total: sections.length, current: section.name });
    const usesToken = !section.market;
    if (stopped && usesToken) {
      results.push({ name: section.name, route: section.route, status: "OMITIDO", note: stopped });
      continue;
    }
    const r = await fetchSection(section, settings);
    results.push(r);
    if (typeof r.apiRemaining === "number") minRemaining = minRemaining === null ? r.apiRemaining : Math.min(minRemaining, r.apiRemaining);
    if (usesToken) {
      if (r.status === "OK" || r.status === "SIN DATOS") tokenWorks = true;
      if (r.status === "ACCESO 429") stopped = "Límite de peticiones alcanzado";
      else if (r.status === "ACCESO 403") stopped = "GPRO ha denegado el acceso";
      else if (r.status === "ACCESO 401" && !tokenWorks) stopped = "GPRO no acepta el token";
      else if (r.apiRemaining !== null && r.apiRemaining !== undefined && r.apiRemaining <= 2) stopped = "Quedan muy pocas peticiones";
    }
    if (i < sections.length - 1) await wait();
  }
  onProgress({ done: sections.length, total: sections.length, current: "" });
  return { results, minRemaining, stopped };
}

export function* flatten(data, prefix = "") {
  if (data !== null && typeof data === "object") {
    for (const [k, v] of Object.entries(data)) {
      yield* flatten(v, Array.isArray(data) ? `${prefix}[${k}]` : prefix ? `${prefix}.${k}` : k);
    }
  } else {
    yield [prefix, data === null || data === undefined ? "" : String(data)];
  }
}
function countFields(data) {
  let n = 0;
  for (const _ of flatten(data)) n++;
  return n;
}
