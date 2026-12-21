import { zip } from "../xlsx-writer.js";

// Respuestas inventadas con la forma de la documentación de GPRO. No contienen datos reales.
const face = "<svg>" + "x".repeat(40000) + "</svg>";
const DATA = {
  office: { loadingDataState: 1, seasonNb: "99", raceNb: "8", trackName: "Baku City", cash: 23000000, pos: "34" },
  Menu: { email: "privado@example.com", fName: "Beta", group: "Rookie - 31", cash: 23000000, teammates: [] },
  UpdateCar: { carPower: 13, carHandl: 12, carAccel: 11, lvlEngine: 1, usaEngine: 55, lvlRWing: 1, usaRWing: 82, engineOptions: [{ level: 2, cost: 1500000 }], cash: 32166980 },
  DriProfile: { driName: "Piloto Prueba", overall: 75, faceSVG: face, faceJSON: { a: 1 }, salary: "370000", errorMsg: '<font color="orange">This driver has already signed a contract with you.</font>', favTrack1: { name: "Spa", id: "7" } },
  Testing: { stintsDone: [{ setFuel: 120, fuelLeft: 75, tyreCond: 80, laps: 12 }], weather: "Cloudy" },
  RaceAnalysis: { selSeasonNb: "99", total: -250000, laps: [{ lap: 1, time: "1:59.502", weather: { temp: "28", hum: "40" } }, { lap: 2, time: "1:58.100", events: ["a", "b"] }], pits: [], transactions: [{ desc: "=SUM(A1)", amount: "-1200" }], racesToSelect: [{ id: 1 }] },
  TrackProfile: { trackName: "Mexico City", laps: 69, lapDistance: "4.42", trackDesc: "Mexico&rsquo;s circuit \r<br>\r<br>1992" },
  CCPHistory: { loadingDataState: 1, minSeason: 1, maxSeason: 3, errorMsg: "Funci&#243;n solo para <b>supporters</b>", data: [], apiRequestsRemaining: 50 },
  Standings: { group: "Rookie - 1", managers: [{ name: "Ana", pos: "1", manBgColor: "#070", results: [{ pos: "1", pts: "10" }, { pos: "2", pts: "8" }] }], dataGraph: { chart: { height: 7 }, series: [{ name: "Ana", color: "#f00", data: [1, 2] }] } },
  RaceReplay: { racesToSelect: [], replayData: [{ lapNb: 0, managers: [{ 11: ["O&#287;uz", 0, 0, 0, 0, 0, 9, 0, 0, 0, 1, "tr"] }] }, { lapNb: 1, managers: [{ 22: ["Eva", 76309, 0, 0, 0, 0, 7, 0, 0, 0, 1] }, { 11: ["O&#287;uz", 76542, 0, 0, 0, 0, 9, 0, 0, 0, 2] }] }], events: [{ 0: [{ idm1: 0, commentTxt: "&#161;Salida!" }] }, { 1: [] }], weather: [{ 0: [8, 2] }, { 1: [8, 3] }], playerData: [{ 0: { t: 100, f: 36 } }], teammates: [{ 0: [] }] },
  QStandings: { totPages: 3, managersSG: [{ name: "M", pos: "1" }], groups: ["Elite"] },
  GetMarketFile: { drivers: [{ ID: 1, NAME: "Uno", OA: "80" }, { ID: 2, NAME: "Dos", OA: "79" }] },
};

export function mockFetch({ override = {}, quota = 99 } = {}) {
  const calls = [];
  const fetch = async (input, init = {}) => {
    const url = new URL(input);
    const route = url.pathname.split("/").pop().replace(".asp", "");
    calls.push({ url: url.toString(), route, params: Object.fromEntries(url.searchParams), auth: init.headers?.Authorization });
    if (override[route]) return new Response(JSON.stringify({ message: "x" }), { status: override[route] });
    const market = route === "GetMarketFile";
    if (!market) quota--;
    const body = { ...(DATA[route] || { loadingDataState: 1, managers: [{ name: route, pts: "10" }] }), ...(market ? {} : { apiRequestsRemaining: quota }) };
    return new Response(market ? await zip([["market.json", JSON.stringify(body)]]) : JSON.stringify(body), { status: 200 });
  };
  return { fetch, calls };
}
