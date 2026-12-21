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
  CCPHistory: { loadingDataState: 1, errorMsg: "Only for supporters", apiRequestsRemaining: 50 },
  QStandings: { totPages: 3, managers: [{ name: "M", pos: "1" }], groups: ["Elite"] },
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
    return new Response(JSON.stringify(body), { status: 200 });
  };
  return { fetch, calls };
}
