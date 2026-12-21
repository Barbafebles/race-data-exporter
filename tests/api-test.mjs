import assert from "node:assert/strict";
import { test } from "node:test";
import { SECTIONS } from "../api-catalog.js";
import { DEFAULT_SETTINGS, buildParams, estimateRequests, fetchAll, pause } from "../gpro-api.js";
import { buildJson, buildSheets, cellValue, fileName, sectionTables } from "../export.js";
import { buildXlsx, columnName, sheetName } from "../xlsx-writer.js";
import { readJson } from "../read-file.js";
import { mockFetch } from "./mock-api.mjs";

pause.ms = 0;
const section = (name) => SECTIONS.find((s) => s.name === name);
async function run(changes = {}, mock = {}) {
  const m = mockFetch(mock);
  globalThis.fetch = m.fetch;
  return { ...(await fetchAll({ ...DEFAULT_SETTINGS, token: "secreto", ...changes })), calls: m.calls };
}

test("cubre las 35 rutas documentadas sin repetir nombres", () => {
  const documented = "AvailDrivers AvailSponsors AvailTDs CCPHistory Calendar DriProfile EconomyHistory History LastTransfers ManSponsors Menu MoneyLevels NegOverview NegotiateSponsor Practice QStandings Qualify2 QualifyResults QualifyStats RaceAnalysis RaceReplay RaceSetup RaceSummary SFHistory StaffAndFacilities Standings TDProfile Testing TestingStandings TrackProfile Tracks TyreSuppliers UpdateCar ViewStaff office";
  assert.deepEqual(SECTIONS.filter((s) => s.route).map((s) => s.route).sort(), documented.split(" ").sort());
  assert.equal(new Set(SECTIONS.map((s) => s.name)).size, SECTIONS.length);
});

test("los filtros comunes llegan con el nombre que usa cada ruta", () => {
  const s = { ...DEFAULT_SETTINGS, season: "98", race: "2", group: "Pro - 1", options: { "Parrilla y clasificación": { scope: "all", part: "q1" } } };
  assert.deepEqual(buildParams(section("Análisis carrera"), s).params, { SR: "98,2" });
  assert.deepEqual(buildParams(section("Calendario"), s).params, { Group: "Pro - 1" });
  assert.deepEqual(buildParams(section("Resumen carrera"), s).params, { group: "Pro - 1", season: "98", race: "2" });
  assert.deepEqual(buildParams(section("Parrilla y clasificación"), s).params, { group: "all", part: "q1" });
  assert.deepEqual(buildParams(section("Resumen carrera"), { ...s, race: "" }).params, { group: "Pro - 1" });
  assert.deepEqual(buildParams(section("Análisis carrera"), DEFAULT_SETTINGS).params, {});
});

test("la estimación coincide con las peticiones reales y el token solo va a la API", async () => {
  const options = { "Parrilla y clasificación": { maxPages: "2" } };
  const { calls, results } = await run({ options });
  const api = calls.filter((c) => c.route !== "GetMarketFile");
  assert.equal(api.length, estimateRequests({ ...DEFAULT_SETTINGS, options }));
  assert.ok(api.every((c) => c.auth === "Bearer secreto"));
  assert.ok(calls.every((c) => c.url.startsWith("https://www.gpro.net/")));
  assert.ok(calls.filter((c) => c.route === "GetMarketFile").every((c) => !c.auth));
  const grid = results.find((r) => r.name === "Parrilla y clasificación");
  assert.equal(grid.data.managersSG.length, 2);
  assert.equal(grid.note, "Páginas 2 de 3");
});

test("un aviso no descarta datos y una sección solo para Supporters queda explicada", async () => {
  const { results } = await run();
  const driver = results.find((r) => r.name === "Piloto");
  assert.equal(driver.status, "OK");
  assert.equal(driver.note, "This driver has already signed a contract with you.");
  assert.ok(!("faceSVG" in driver.data));
  const ccp = results.find((r) => r.name === "Historial CCP");
  assert.deepEqual([ccp.status, ccp.note], ["SIN DATOS", "Función solo para supporters"]);
  assert.ok(!JSON.stringify(results).includes("privado@example.com"));
});

test("un 401 aislado no detiene la descarga; un token malo sí", async () => {
  const end = await run({}, { override: { TrackProfile: 401 } });
  assert.equal(end.stopped, "");
  assert.equal(end.results.find((r) => r.name === "Circuitos").status, "OK");
  const bad = await run({}, { override: { office: 401 } });
  assert.equal(bad.stopped, "GPRO no acepta el token");
  assert.equal(bad.calls.filter((c) => c.route !== "GetMarketFile").length, 1);
});

test("se detiene con 429 y cuando quedan 2 peticiones", async () => {
  assert.equal((await run({}, { override: { Menu: 429 } })).stopped, "Límite de peticiones alcanzado");
  const low = await run({}, { quota: 6 });
  assert.equal(low.calls.filter((c) => c.route !== "GetMarketFile").length, 4);
});

test("el perfil de patrocinador no gasta petición sin ID", async () => {
  const none = await run({ selected: ["Perfil patrocinador"] });
  assert.deepEqual([none.calls.length, none.results[0].status], [0, "OMITIDO"]);
  const one = await run({ selected: ["Perfil patrocinador"], options: { "Perfil patrocinador": { id: "31012" } } });
  assert.deepEqual(one.calls[0].params, { id: "31012" });
});

test("los números son números y el HTML queda limpio", () => {
  assert.equal(cellValue("-250000"), -250000);
  assert.equal(cellValue("4.42"), 4.42);
  assert.equal(cellValue("007"), "007");
  assert.equal(cellValue("1:59.502"), "1:59.502");
  assert.equal(cellValue("Mexico&rsquo;s<br>GP"), "Mexico’s\nGP");
  assert.equal(cellValue("G&ouml;tz Lo&iuml;c &Aacute;lvaro Lagard&egrave;re Stra&szlig;e &Oslash;st"), "Götz Loïc Álvaro Lagardère Straße Øst");
  assert.equal(cellValue("AT&AT &nada; &constructor;"), "AT&AT &nada; &constructor;");
  assert.equal(cellValue("a < b"), "a < b");
  assert.equal(cellValue("&#999999999;"), "&#999999999;");
});

test("cada lista se convierte en una tabla", () => {
  const t = sectionTables({ total: "5", laps: [{ lap: 1, w: { temp: "28" } }, { lap: 2, ev: ["a", "b"] }], groups: ["x"], pits: [] });
  assert.deepEqual(t[0].rows, [["Campo", "Valor"], ["total", 5]]);
  assert.deepEqual(t[1], { suffix: "Vueltas", rows: [["lap", "w.temp", "ev"], [1, 28, ""], [2, "", "a, b"]] });
  assert.equal(t.length, 2);
  assert.equal(sectionTables({ teams: [{ id: 1 }] }).length, 1, "teams es un dato fuera de los selectores de carrera");
});

test("nombres de hoja válidos y únicos", () => {
  const used = new Set();
  assert.equal(sheetName("a/b:c", used), "a b c");
  assert.equal(sheetName("A b C", used), "A b C 2");
  assert.ok(sheetName("x".repeat(60), used).length <= 31);
  assert.deepEqual([0, 25, 26, 702].map(columnName), ["A", "Z", "AA", "AAA"]);
});

test("genera Excel y JSON, sin el token", async () => {
  const { results } = await run();
  const sheets = buildSheets(results, { version: "t" });
  assert.equal(new Set(sheets.map((s) => s.name.toLowerCase())).size, sheets.length);
  const bytes = new Uint8Array(await (await buildXlsx(sheets)).arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 3, 4]);
  const json = await buildJson(results).text();
  assert.ok(!json.includes("secreto") && JSON.parse(json).sections.Coche);
  assert.match(fileName("xlsx", new Date(2026, 0, 5, 9, 3)), /^GPRO_2026-01-05_0903\.xlsx$/);
});

test("lee el mercado en zip, gzip, UTF-8 con BOM o Windows-1252", async () => {
  const { results } = await run({ selected: ["Mercado completo pilotos"] });
  assert.equal(results[0].data.drivers.length, 2);
  const gz = await new Response(new Blob(['{"a":1}']).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  assert.deepEqual(await readJson(gz), { a: 1 });
  assert.deepEqual(await readJson(new TextEncoder().encode('\ufeff{"a":"ñ"}')), { a: "ñ" });
  assert.deepEqual(await readJson(Uint8Array.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xf1, 0x22, 0x7d])), { a: "ñ" });
  await assert.rejects(readJson(new TextEncoder().encode("<html>")), /empieza por «<html>»/);
});

test("la repetición sale por vuelta y mánager", async () => {
  const { results } = await run({ selected: ["Repetición carrera"] });
  const t = Object.fromEntries(sectionTables(results[0].data).map((x) => [x.suffix, x.rows]));
  assert.deepEqual(t.Vueltas[0].slice(0, 5), ["Vuelta", "Posición", "IDM", "Nombre", "Tiempo acumulado (ms)"]);
  assert.deepEqual(t.Vueltas[3].slice(0, 5), [1, 2, 11, "Oğuz", 76542]);
  assert.deepEqual(t.Eventos, [["Vuelta", "idm1", "commentTxt"], [0, 0, "¡Salida!"]]);
  assert.deepEqual(t.Clima[2], [1, 8, 3]);
  assert.deepEqual(t["Tu coche"], [["Vuelta", "t", "f"], [0, 100, 36]]);
  assert.ok(!t["Compañeros"]);
});

test("las listas interiores, los gráficos y las opciones quedan en tablas útiles", async () => {
  const { results } = await run({ selected: ["Clasificación grupo", "Coche"] });
  const by = (n) => Object.fromEntries(sectionTables(results.find((r) => r.name === n).data).map((x) => [x.suffix, x.rows]));
  const group = by("Clasificación grupo");
  assert.deepEqual(group["Mánagers"], [["name", "pos"], ["Ana", 1]]);
  assert.deepEqual(group.Resultados, [["name", "Nº", "pos", "pts"], ["Ana", 1, 1, 10], ["Ana", 2, 2, 8]]);
  assert.deepEqual(group["Gráfico"], [["1", "2", "name"], [1, 2, "Ana"]]);
  assert.deepEqual(by("Coche").Opciones, [["Elemento", "level", "cost"], ["engine", 2, 1500000]]);
});
