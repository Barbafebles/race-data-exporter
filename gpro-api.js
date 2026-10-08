// Cliente de la API oficial de GPRO para la extensión.
// El token vive en chrome.storage.local y nunca sale de este navegador.

export const DEFAULT_SETTINGS = {
  token: "",
  baseUrl: "https://www.gpro.net/es/backend/api/v2/",
  viewMode: "player", // "player" para jugadores, "technical" JSON original
  format: "json", // "json" o "xlsx": formato de descarga elegido en Opciones
  sr: "", // "temporada,carrera" para análisis histórico, ej. "87,11"
  season: "", // temporada para historiales, ej. "87"
  group: "", // grupo para resultados históricos, ej. "Rookie - 34"
  race: "", // carrera para resultados históricos, ej. "11"
};

// Mapa de secciones -> rutas candidatas (heredado del exportador v7 en Python).
// "needs" indica ajustes que deben estar rellenos o la sección se omite.
// "usesSR" usa el parámetro SR (temporada,carrera) si está configurado.
export const JOBS = [
  { name: "Piloto", routes: ["DriProfile"] },
  { name: "Calendario", routes: ["Calendar"] },
  { name: "Circuito siguiente", routes: ["TrackProfile"] },
  { name: "Circuitos", routes: ["Tracks"] },
  { name: "Clasificación grupo", routes: ["Standings"] },
  { name: "Niveles grupo", routes: ["MoneyLevels"] },
  { name: "Personal grupo", routes: ["ViewStaff"] },
  { name: "Patrocinadores grupo", routes: ["ManSponsors"] },
  { name: "Neumáticos proveedores", routes: ["TyreSuppliers"] },
  { name: "Patrocinadores disponibles", routes: ["AvailSponsors"] },
  { name: "Pilotos disponibles", routes: ["AvailDrivers"] },
  { name: "Directores técnicos", routes: ["AvailTDs"] },
  { name: "Director actual", routes: ["TDProfile"] },
  { name: "Últimos fichajes", routes: ["LastTransfers"] },
  { name: "Coche", routes: ["UpdateCar"] },
  { name: "Historial CCP", routes: ["CCPHistory"], needs: ["season"] },
  { name: "Perfil piloto privado", routes: ["DriverProfile", "GetDriverProfile"] },
  { name: "Perfil DT privado", routes: ["TDProfile", "GetTDProfile"] },
  {
    name: "Negociación patrocinadores",
    routes: ["SponsorNegotiations", "GetSponsorNegotiations"],
  },
  { name: "Perfil patrocinador", routes: ["SponsorProfile", "GetSponsorProfile"] },
  { name: "Personal e instalaciones", routes: ["StaffAndFacilities"] },
  { name: "Historial instalaciones", routes: ["SFHistory"], needs: ["season"] },
  {
    name: "Análisis carrera",
    routes: ["RaceAnalysis", "GetRaceAnalysis"],
    usesSR: true,
  },
  {
    name: "Historial economía",
    routes: ["EconomyHistory", "GetEconomyHistory"],
  },
  { name: "Práctica Q1", routes: ["Practice"] },
  { name: "Vuelta Q2", routes: ["Qualify2"] },
  { name: "Testing", routes: ["Testing", "GetTesting"] },
  { name: "Setup carrera", routes: ["RaceSetup", "GetRaceSetup"] },
  {
    name: "Resultados clasificación",
    routes: ["QualifyResults"],
    needs: ["season", "group", "race"],
  },
  { name: "Repetición carrera", routes: ["RaceReplay", "GetRaceReplay"] },
  { name: "Resumen carrera", routes: ["RaceSummary", "GetRaceSummary"] },
  { name: "Oficina", routes: ["office"] },
];

export async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  const merged = { ...DEFAULT_SETTINGS, ...stored };
  // La versión visual anterior guardaba un host que daba 404 en esta cuenta.
  // Migrar únicamente ese valor conocido; respetar otras URLs personalizadas.
  if (merged.baseUrl.replace(/\/$/, "") === "https://api.gpro.net/es/backend/api/v2") {
    merged.baseUrl = DEFAULT_SETTINGS.baseUrl;
    await chrome.storage.local.set({ baseUrl: merged.baseUrl });
  }
  return merged;
}

export async function saveSettings(settings) {
  await chrome.storage.local.set(settings);
}

function buildUrl(baseUrl, route, params) {
  const base = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
  const url = new URL(encodeURI(route), base);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

async function fetchRoute(baseUrl, route, params, token) {
  const url = buildUrl(baseUrl, route, params);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  let res;
  try { res = await fetch(url, {
    signal: controller.signal,
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
    },
  }); } finally { clearTimeout(timeout); }
  const remaining = res.headers.get("x-ratelimit-remaining");
  let data = null;
  let isJson = false;
  try {
    data = await res.json();
    isJson = true;
  } catch {
    // respuesta no JSON: se trata como no disponible
  }
  const apiRemaining =
    isJson && data && typeof data.apiRequestsRemaining !== "undefined"
      ? Number(data.apiRequestsRemaining)
      : null;
  return { status: res.status, data, isJson, apiRemaining: Number.isFinite(apiRemaining) ? apiRemaining : null, headerRemaining: remaining };
}

// Descarga una sección probando sus rutas candidatas en orden.
export async function fetchSection(job, settings) {
  const missing = (job.needs || []).filter((k) => !settings[k]);
  if (missing.length) {
    return {
      name: job.name,
      status: "OMITIDO",
      note: "Faltan ajustes: " + missing.join(", "),
      attempts: [],
    };
  }
  const attempts = [];
  for (const route of job.routes) {
    const params = {};
    if (job.usesSR && settings.sr) params.SR = settings.sr;
    if (job.needs && job.needs.includes("season") && settings.season)
      params.season = settings.season;
    if (job.needs && job.needs.includes("group") && settings.group)
      params.group = settings.group;
    if (job.needs && job.needs.includes("race") && settings.race)
      params.race = settings.race;
    try {
      const r = await fetchRoute(settings.baseUrl, route, params, settings.token);
      attempts.push(`${route}: ${r.status}`);
      if ([401, 403, 429].includes(r.status)) {
        return {
          name: job.name,
          status: "ACCESO " + r.status,
          route,
          attempts,
          note: "Detenido para evitar más peticiones.",
        };
      }
      if (r.status !== 200 || !r.isJson) continue;
      const issue = detectApiIssue(r.data);
      if (issue) {
        return { name: job.name, status: "SIN DATOS", route, attempts, note: issue, apiRemaining: r.apiRemaining, data: r.data };
      }
      const fields = [...flatten(r.data)].length;
      return {
        name: job.name,
        status: "OK",
        route,
        fields,
        data: r.data,
        attempts,
        apiRemaining: r.apiRemaining,
      };
    } catch (e) {
      attempts.push(`${route}: ${e.name === "AbortError" ? "tiempo agotado" : "error de red"}`);
    }
  }
  return {
    name: job.name,
    status: "NO DISPONIBLE",
    attempts,
    note: attempts.join("; "),
  };
}

// Descarga todas las secciones con una pequeña pausa entre peticiones.
// onProgress({done, total, current}) se llama tras cada sección.
// Devuelve { results, minRemaining, stopped }.
export function detectApiIssue(data) {
  if (data === null || typeof data !== "object") return "Respuesta sin objeto de datos";
  const flags = ["error", "errorMessage", "message", "warning", "alert", "statusMessage"];
  for (const key of flags) {
    const v = data[key];
    if (typeof v !== "string") continue;
    if (/must (first|complete)|not (available|allowed|qualified)|cannot|blocked|error|primero|debes|todav[ií]a no|no puedes|no disponible|completa.*(q1|clasificaci[oó]n)/i.test(v)) return `${key}: ${v.slice(0, 240)}`;
  }
  if (Array.isArray(data) && data.length === 0) return "Lista vacía";
  return null;
}

function readField(data, keys) {
  if (!data || typeof data !== "object") return null;
  for (const k of keys) {
    if (data[k] !== undefined && data[k] !== null && String(data[k]).trim() !== "") return String(data[k]);
  }
  return null;
}

export function deriveSettingsFromOffice(settings, office) {
  if (!office || typeof office !== "object") return settings;
  const updated = { ...settings };
  updated.season ||= readField(office, ["season", "seasonNumber", "currentSeason"] ) || "";
  updated.race ||= readField(office, ["race", "raceNumber", "currentRace"] ) || "";
  updated.group ||= readField(office, ["group", "groupName", "currentGroup"] ) || "";
  return updated;
}

export async function fetchAll(settings, onProgress) {
  const results = [];
  let minRemaining = null;
  let stopped = false;
  let activeSettings = { ...settings };
  // Office se consulta primero para rellenar temporada/carrera/grupo si existen.
  const officeJob = JOBS.find((job) => job.name === "Oficina");
  if (officeJob) {
    const officeResult = await fetchSection(officeJob, activeSettings);
    results.push(officeResult);
    if (officeResult.status === "OK") activeSettings = deriveSettingsFromOffice(activeSettings, officeResult.data);
    if (typeof officeResult.apiRemaining === "number") minRemaining = officeResult.apiRemaining;
    if (onProgress) onProgress({ done: 1, total: JOBS.length, current: "Oficina" });
    if (officeResult.status.startsWith("ACCESO")) return { results, minRemaining, stopped: true };
  }
  const remainingJobs = JOBS.filter((job) => job.name !== "Oficina");
  for (let i = 0; i < remainingJobs.length; i++) {
    const job = remainingJobs[i];
    const r = await fetchSection(job, activeSettings);
    results.push(r);
    if (typeof r.apiRemaining === "number") {
      minRemaining =
        minRemaining === null
          ? r.apiRemaining
          : Math.min(minRemaining, r.apiRemaining);
    }
    if (onProgress) onProgress({ done: i + 2, total: JOBS.length, current: job.name });
    if (r.status.startsWith("ACCESO") || (typeof r.apiRemaining === "number" && r.apiRemaining <= 2)) {
      stopped = true;
      break;
    }
    await new Promise((res) => setTimeout(res, 350));
  }
  return { results, minRemaining, stopped };
}

// Aplana un objeto JSON en pares [ruta, valor], como las hojas del Excel v7.
export function* flatten(data, prefix = "") {
  if (data !== null && typeof data === "object") {
    if (Array.isArray(data)) {
      for (let i = 0; i < data.length; i++)
        yield* flatten(data[i], `${prefix}[${i}]`);
    } else {
      for (const [k, v] of Object.entries(data))
        yield* flatten(v, prefix ? `${prefix}.${k}` : String(k));
    }
  } else {
    yield [prefix, data === null ? "" : String(data)];
  }
}
