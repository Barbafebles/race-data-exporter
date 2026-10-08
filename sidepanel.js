import { getSettings, fetchAll, flatten } from "./gpro-api.js";
import { renderPlayerData, renderTechnicalData } from "./player-view.js";
const btnFetch = document.getElementById("fetch");
const btnDownload = document.getElementById("download");
