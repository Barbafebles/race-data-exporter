import { LANGS } from "./api-catalog.js";
import { getSettings, saveSettings } from "./gpro-api.js";

const $ = (id) => document.getElementById(id);
for (const [value, name] of LANGS) $("lang").add(new Option(name, value));

const settings = await getSettings();
$("token").value = settings.token;
$("lang").value = settings.lang;
$("viewMode").value = settings.viewMode;
$("askFolder").value = settings.askFolder ? "yes" : "no";

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await saveSettings({
    token: $("token").value.trim().replace(/^Bearer\s+/i, ""),
    lang: $("lang").value,
    viewMode: $("viewMode").value,
    askFolder: $("askFolder").value === "yes",
  });
  $("msg").textContent = "Ajustes guardados.";
});

$("clear").addEventListener("click", async () => {
  $("token").value = "";
  await saveSettings({ token: "" });
  $("msg").textContent = "Token borrado de este navegador.";
});
