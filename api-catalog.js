// Catálogo de la API oficial de GPRO: qué se puede descargar y con qué opciones.
// Los nombres de rutas y parámetros son los de la documentación de GPRO.
// "common" indica que el valor sale de los filtros comunes (temporada, carrera, grupo).

const any = ["", "Cualquiera"];
const SKILL = [any, ["0", "0-49"], ["1", "50-99"], ["2", "100-149"], ["3", "150-199"], ["4", "200-250"]];
// La documentación repite dos límites en estas claves; se muestran tal como las describe.
const EXP = [any, ["0", "0-49"], ["1", "50-99"], ["2", "100-149"], ["3", "150-199"], ["4", "200-250"], ["5", "250-300"], ["6", "350+"]];
const OFFERS = [any, ["0", "0"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4+"]];
const SALARY = [any, ["0", "Hasta 0,5 M"], ["1", "0,5-1 M"], ["2", "1-1,5 M"], ["3", "1,5-2 M"], ["4", "2-2,5 M"], ["5", "2,5-3 M"], ["6", "3-3,5 M"], ["7", "3,5-4 M"], ["8", "4-4,5 M"], ["9", "4,5-5 M"], ["10", "5-5,5 M"], ["11", "5,5-6 M"], ["12", "6 M+"]];
const AGE_DRIVER = [any, ["0", "17-20"], ["1", "21-24"], ["2", "25-28"], ["3", "29-32"], ["4", "33-36"], ["5", "37+"]];
const AGE_TD = [any, ["0", "Hasta 35"], ["1", "36-49"], ["2", "50-64"], ["3", "65-74"], ["4", "75-79"], ["5", "80+"]];
const WEIGHT = [any, ["0", "40-59"], ["1", "60-79"], ["2", "80-99"], ["3", "100-119"], ["4", "120-139"], ["5", "140+"]];
const SORT_DRIVER = [["", "Por defecto"], ["Overall", "Valoración"], ["Con", "Concentración"], ["Tal", "Talento"], ["Aggresiven", "Agresividad"], ["Exp", "Experiencia"], ["TechInsight", "Conocimiento técnico"], ["Stamina", "Resistencia"], ["Charisma", "Carisma"], ["Motivation", "Motivación"], ["Reputation", "Reputación"]];
const SORT_TD = [["", "Por defecto"], ["Overall", "Valoración"], ["Leadership", "Liderazgo"], ["Mechanics", "Mecánica"], ["Electronics", "Electrónica"], ["Aerodynamics", "Aerodinámica"], ["Exp", "Experiencia"], ["PitStop", "Paradas"], ["Motivation", "Motivación"], ["Age", "Edad"], ["Salary", "Salario"]];
const SCOPE = [["", "Tu grupo o el del filtro"], ["all", "Todos los grupos"], ["m", "Todos los Master"], ["p", "Todos los Pro"], ["a", "Todos los Amateur"], ["r", "Todos los Rookie"]];

const select = (key, label, options, hint) => ({ key, label, type: "select", options, hint });
const number = (key, label, hint) => ({ key, label, type: "number", hint });
const text = (key, label, hint) => ({ key, label, type: "text", hint });
const group = (key) => ({ key, common: "group" });
const season = { key: "season", common: "season" };
const race = { key: "race", common: "race" };
const pages = (param, total, list) => ({ param, total, list });

export const GROUPS = [
  ["Mi equipo", [
    { name: "Oficina", route: "office" },
    { name: "Menú", route: "Menu" },
    { name: "Coche", route: "UpdateCar" },
    { name: "Historial CCP", route: "CCPHistory", params: [season], supporter: true },
    { name: "Piloto", route: "DriProfile", params: [number("id", "ID de otro piloto", "Vacío = tu piloto")] },
    { name: "Director actual", route: "TDProfile", params: [number("id", "ID de otro director", "Vacío = tu director")] },
    { name: "Personal e instalaciones", route: "StaffAndFacilities" },
    { name: "Historial instalaciones", route: "SFHistory", params: [season], supporter: true },
    { name: "Historial economía", route: "EconomyHistory", params: [
      number("Page", "Página", "Vacío = la primera"),
      select("show", "Formato", [["", "Tabla"], ["graph", "Gráfico de saldo"], ["sgraph", "Gráfico de gastos"], ["egraph", "Gráfico de ingresos"]]),
      select("display", "Movimientos del gráfico", [["", "Todos"], ["raceonly", "Solo saldo tras la carrera"]]),
    ] },
  ]],
  ["Preparar la carrera", [
    { name: "Práctica Q1", route: "Practice" },
    { name: "Vuelta Q2", route: "Qualify2" },
    { name: "Setup carrera", route: "RaceSetup" },
    { name: "Testing", route: "Testing" },
  ]],
  ["Resultados de carrera", [
    { name: "Análisis carrera", route: "RaceAnalysis", params: [{ key: "SR", common: "seasonRace" }] },
    { name: "Repetición carrera", route: "RaceReplay", params: [group("group"), season, race] },
    { name: "Resumen carrera", route: "RaceSummary", params: [group("group"), { ...season, pair: true }, { ...race, pair: true },
      text("nat", "País", "Código de 2 letras, ej. es"), number("team", "ID de equipo")] },
    { name: "Resultados clasificación", route: "QualifyResults", params: [group("group"), season, race] },
    { name: "Parrilla y clasificación", route: "QStandings", pages: pages("page", "totPages", "managers"), params: [
      group("group"), select("scope", "Alcance", SCOPE),
      select("part", "Sesión", [["", "Parrilla de salida"], ["q1", "Q1"], ["q2", "Q2"]]),
    ] },
    { name: "Estadísticas clasificación", route: "QualifyStats" },
    { name: "Clasificación testing", route: "TestingStandings", pages: pages("page", "totPages", "managers"), params: [group("group"), select("scope", "Alcance", SCOPE)] },
  ]],
  ["Temporada y circuitos", [
    { name: "Calendario", route: "Calendar", params: [group("Group")] },
    { name: "Circuito siguiente", route: "TrackProfile", params: [number("id", "ID de otro circuito", "Vacío = próxima carrera")] },
    { name: "Circuitos", route: "Tracks", params: [select("mode", "Circuitos", [["", "Todos"], ["calendar", "Calendario actual"], ["nextcalendar", "Próximo calendario"]])] },
    { name: "Neumáticos proveedores", route: "TyreSuppliers", params: [season] },
    { name: "Estadísticas históricas", route: "History", params: [
      group("group"), season,
      select("table", "Tabla", [["", "Clasificación"], ["ManResults", "Resultados de mánagers"], ["Calendar", "Calendario"], ["CupStandings", "Copa"], ["TeamsStandings", "Equipos"], ["TeamCupStandings", "Copa de equipos"], ["NationsKnockoutCup", "Copa de naciones"], ["Stats", "Estadísticas"]]),
    ], note: "Sin filtros: Elite, última temporada terminada" },
  ]],
  ["Grupo", [
    { name: "Clasificación grupo", route: "Standings", params: [group("Group")] },
    { name: "Niveles grupo", route: "MoneyLevels", params: [group("Group")] },
    { name: "Personal grupo", route: "ViewStaff", params: [group("Group")] },
    { name: "Patrocinadores grupo", route: "ManSponsors", params: [group("Group")] },
  ]],
  ["Patrocinadores", [
    { name: "Negociación patrocinadores", route: "NegOverview" },
    { name: "Patrocinadores disponibles", route: "AvailSponsors", params: [group("Group")] },
    { name: "Perfil patrocinador", route: "NegotiateSponsor", optional: true, params: [{ ...number("id", "ID del patrocinador", "Obligatorio"), required: true }] },
  ]],
  ["Mercado", [
    { name: "Mercado completo pilotos", market: "drivers", note: "No gasta peticiones" },
    { name: "Mercado completo directores", market: "tds", note: "No gasta peticiones" },
    { name: "Pilotos disponibles", route: "AvailDrivers", pages: pages("Page", "pageCount", "drivers"), note: "Los filtros y el orden requieren ser Supporter", params: [
      number("MinOA", "Valoración mínima"), number("MaxOA", "Valoración máxima"),
      select("Sort", "Ordenar por", SORT_DRIVER), select("Sort2", "Segundo orden", SORT_DRIVER), select("Sort3", "Tercer orden", SORT_DRIVER),
      select("con", "Concentración", SKILL), select("tal", "Talento", SKILL), select("agr", "Agresividad", SKILL),
      select("exp", "Experiencia", EXP), select("tei", "Conocimiento técnico", SKILL), select("sta", "Resistencia", SKILL),
      select("cha", "Carisma", SKILL), select("mot", "Motivación", SKILL), select("rep", "Reputación", SKILL),
      select("wei", "Peso", WEIGHT), select("age", "Edad", AGE_DRIVER), select("minsal", "Salario mínimo", SALARY), select("off", "Ofertas", OFFERS),
    ] },
    { name: "Directores técnicos", route: "AvailTDs", pages: pages("Page", "pageCount", "tds"), note: "Los filtros y el orden requieren ser Supporter", params: [
      number("MinOA", "Valoración mínima"), number("MaxOA", "Valoración máxima"), select("Sort", "Ordenar por", SORT_TD),
      select("lea", "Liderazgo", SKILL), select("mec", "Mecánica", SKILL), select("ele", "Electrónica", SKILL), select("aer", "Aerodinámica", SKILL),
      select("exp", "Experiencia", EXP), select("pit", "Paradas", SKILL), select("mot", "Motivación", SKILL),
      select("age", "Edad", AGE_TD), select("minsal", "Salario mínimo", SALARY), select("off", "Ofertas", OFFERS),
    ] },
    { name: "Últimos fichajes", route: "LastTransfers", params: [group("group")] },
  ]],
];

export const SECTIONS = GROUPS.flatMap(([, sections]) => sections);
export const DEFAULT_SELECTED = SECTIONS.filter((s) => !s.optional).map((s) => s.name);
export const LANGS = [["es", "Español"], ["gb", "English"], ["bg", "Български"], ["de", "Deutsch"], ["ro", "Română"], ["it", "Italiano"], ["pt", "Português"], ["fr", "Français"], ["pl", "Polski"], ["ru", "Русский"]];
