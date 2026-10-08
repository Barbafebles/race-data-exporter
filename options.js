import { getSettings, saveSettings } from "./gpro-api.js";

const fields = ["token", "baseUrl", "format", "viewMode", "sr", "season", "group", "race"];
const msg = document.getElementById("msg");

async function load() {
  const s = await getSettings();
  for (const f of fields) document.getElementById(f).value = s[f] || "";
}

document.getElementById("save").addEventListener("click", async () => {
  const s = {};
  for (const f of fields) s[f] = document.getElementById(f).value.trim();
  await saveSettings(s);
  msg.textContent = "✅ Guardado.";
  setTimeout(() => (msg.textContent = ""), 2500);
});

load();
