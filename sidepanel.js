import { getSettings, fetchAll, flatten } from "./gpro-api.js";
import { renderPlayerData, renderTechnicalData, renderDashboard, headlineFor } from "./player-view.js";

const btnFetch = document.getElementById("fetch");
const btnDownload = document.getElementById("download");
const quota = document.getElementById("quota");
const progress = document.getElementById("progress");
const bar = document.getElementById("bar");
const plabel = document.getElementById("plabel");
const notice = document.getElementById("notice");
const tbody = document.querySelector("#status tbody");
const details = document.getElementById("details");

let lastResults = null;
// No mostrar errores antes de realizar la primera consulta.
const indicator = document.querySelector(".section-indicator");
if (indicator) indicator.textContent = "● SIN CONSULTAR";

document.getElementById("openOptions").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

function statusClass(status) {
  if (status === "OK") return "ok";
  if (status === "OMITIDO" || status === "SIN DATOS") return "skip";
  if (status.startsWith("ACCESO")) return "err";
  return "warn";
}

function renderStatus(results) {
  tbody.innerHTML = "";
  for (const r of results) {
    const tr = document.createElement("tr");
    const tdName = document.createElement("td");
    tdName.textContent = r.name;
    const tdStatus = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = "pill " + statusClass(r.status);
    pill.textContent = r.status;
    pill.title = r.note || (r.attempts || []).join("; ") || "";
    tdStatus.appendChild(pill);
    const tdFields = document.createElement("td");
    tdFields.textContent = r.fields ?? "—";
    tr.append(tdName, tdStatus, tdFields);
    tbody.appendChild(tr);
  }
}

const GROUPS = [
  ["Administrador", ["Oficina", "Historial economía"]],
  ["Coche", ["Coche", "Historial CCP", "Testing"]],
  ["Piloto", ["Piloto", "Perfil piloto privado"]],
  ["Carrera", ["Calendario", "Circuito siguiente", "Circuitos", "Práctica Q1", "Vuelta Q2", "Setup carrera", "Análisis carrera", "Repetición carrera", "Resumen carrera", "Resultados clasificación"]],
  ["Grupo", ["Clasificación grupo", "Niveles grupo", "Personal grupo", "Patrocinadores grupo"]],
  ["Personal e instalaciones", ["Personal e instalaciones", "Historial instalaciones", "Director actual", "Perfil DT privado"]],
  ["Mercado", ["Pilotos disponibles", "Directores técnicos", "Últimos fichajes", "Neumáticos proveedores"]],
  ["Patrocinadores", ["Patrocinadores disponibles", "Negociación patrocinadores", "Perfil patrocinador"]],
];
let viewMode = 'player';
function modeCaption(){
  const label=document.getElementById('view-mode-label');
  if(label)label.textContent=viewMode==='technical'?'Vista técnica · Cambiar en Ajustes':'Vista jugador · Cambiar en Ajustes';
}
async function initializeMode(){
  try{
    const settings=await getSettings();
    viewMode=settings.viewMode==='technical'?'technical':'player';
    modeCaption();
    if(lastResults)renderBlocks(lastResults);
  }catch(e){console.warn('No se pudo cargar la preferencia de vista:',e);}
}
// Se actualiza sin descargar datos de nuevo si se cambia desde Opciones.
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local'||!changes.viewMode)return;
  viewMode=changes.viewMode.newValue==='technical'?'technical':'player';
  modeCaption();
  if(lastResults)renderBlocks(lastResults);
});
initializeMode();

function renderBlocks(results){
  const root=document.getElementById('blocks');
  root.replaceChildren();
  // Resumen con tarjetas: lo esencial de un vistazo, sin desplegar nada.
  if(viewMode==='player'){
    const byName={};
    for(const r of results)if(r.status==='OK'&&r.data)byName[r.name]=r.data;
    const dash=renderDashboard(byName);
    if(dash)root.appendChild(dash);
  }
  const used=new Set();
  const groups=[...GROUPS];
  const unknown=results.filter(r=>!groups.some(([,names])=>names.includes(r.name)));
  if(unknown.length)groups.push(['Otros',unknown.map(r=>r.name)]);
  for(const [group,names] of groups){
    const items=names.map(n=>results.find(r=>r.name===n)).filter(Boolean);
    if(!items.length)continue;
    items.forEach(r=>used.add(r.name));
    const block=document.createElement('section');block.className='data-block';
    const head=document.createElement('button');head.type='button';head.className='block-head';
    const title=document.createElement('span');title.textContent=group;
    const count=document.createElement('span');count.className='count';
    count.textContent=`${items.filter(x=>x.status==='OK').length}/${items.length} disponibles`;
    head.append(title,count);
    const body=document.createElement('div');body.className='block-body';
    head.setAttribute('aria-expanded','true');
    head.addEventListener('click',()=>{const hidden=body.classList.toggle('hidden');head.setAttribute('aria-expanded',String(!hidden));});
    for(const r of items){
      const det=document.createElement('details');det.className='item';
      if(r.status==='OK'&&['Coche','Piloto','Oficina','Circuito siguiente'].includes(r.name))det.open=true;
      const sum=document.createElement('summary');
      const nm=document.createElement('span');nm.textContent=r.name;
      const state=document.createElement('span');state.className='status '+(r.status==='OK'?'ok':(r.status==='OMITIDO'||r.status==='SIN DATOS'?'skip':'err'));
      state.textContent=r.status==='OK'?'Disponible':r.status==='SIN DATOS'?'Aún sin datos':r.status==='OMITIDO'?'Sin configurar':'No disponible';
      state.title=r.note||r.status;
      sum.append(nm,state);
      // Titular de una línea: informa sin necesidad de desplegar.
      if(viewMode==='player'&&r.status==='OK'&&r.data){
        const hl=headlineFor(r.name,r.data);
        if(hl){const h=document.createElement('span');h.className='headline';h.textContent=hl;sum.appendChild(h);}
      }
      det.appendChild(sum);
      if(r.status==='OK' && r.data){
        det.appendChild(viewMode==='technical'?renderTechnicalData(r.name,r.data,r.route,r.fields):renderPlayerData(r.name,r.data));
      }else{
        const msg=document.createElement('p');msg.className='more';
        msg.textContent=r.note||'No se pudo recuperar esta sección.';
        det.appendChild(msg);
      }
      body.appendChild(det);
    }
    block.append(head,body);root.appendChild(block);
  }
}
function renderDetails(results){renderBlocks(results);}

btnFetch.addEventListener("click", async () => {
  const settings = await getSettings();
  if (!settings.token) {
    notice.textContent = "⚠️ Configura tu token primero en Opciones.";
    return;
  }
  if (indicator) indicator.textContent = "● CONSULTANDO";
  btnFetch.disabled = true;
  btnDownload.disabled = true;
  notice.textContent = "";
  tbody.innerHTML = "";
  document.getElementById("blocks").innerHTML = `<div class="empty">Consultando datos…</div>`;
  document.getElementById("metric-total").textContent = "…";
  document.getElementById("metric-ok").textContent = "…";
  document.getElementById("metric-pending").textContent = "…";
  progress.classList.remove("hidden");

  try {
    const { results, minRemaining, stopped } = await fetchAll(
      settings,
      ({ done, total, current }) => {
        bar.style.width = `${Math.round((done / total) * 100)}%`;
        plabel.textContent = `${done}/${total} — ${current}`;
      }
    );
    lastResults = results;
    document.getElementById("metric-total").textContent = results.length;
    document.getElementById("metric-ok").textContent = results.filter(r => r.status === "OK").length;
    document.getElementById("metric-pending").textContent = results.filter(r => r.status !== "OK").length;
    renderStatus(results);
    if (indicator) indicator.textContent = "● ÚLTIMA CONSULTA";
    renderDetails(results);
    quota.textContent =
      minRemaining !== null ? `⏳ ${minRemaining} restantes` : "—";
    const oks = results.filter((r) => r.status === "OK").length;
    const blocked = results.filter((r) => r.status === "SIN DATOS").length;
    notice.textContent = stopped
      ? `⛔ Detenido por la API (${oks} secciones OK). Revisa el token y el límite.`
      : `✅ ${oks}/${results.length} secciones con datos; ${blocked} respuestas sin datos utilizables.`;
    btnDownload.disabled = oks === 0;
    btnDownload.textContent =
      settings.format === "xlsx" ? "💾 Exportar Excel" : "💾 Exportar JSON";
  } catch (e) {
    notice.textContent = "❌ Error de conexión: " + e.message + ". Comprueba la URL de la API en Ajustes.";
    if (indicator) indicator.textContent = "● ERROR DE CONEXIÓN";
  } finally {
    btnFetch.disabled = false;
    progress.classList.add("hidden");
  }
});

btnDownload.addEventListener("click", async () => {
  if (!lastResults) return;
  const settings = await getSettings();
  if (settings.format === "xlsx") {
    downloadXlsx(lastResults);
  } else {
    downloadJson(lastResults);
  }
});

function downloadJson(results) {
  const payload = {};
  for (const r of results) {
    if (r.status === "OK") payload[r.name] = { route: r.route, data: r.data };
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "GPRO_Datos_extension.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// Genera un Excel como el del exportador v7: hoja "Estado" + una hoja
// por sección con los campos aplanados (Campo / Valor).
function downloadXlsx(results) {
  const wb = XLSX.utils.book_new();
  const estado = [["Sección", "Resultado", "Ruta", "Campos", "Nota", "API restante"]];
  const meta = [["Concepto", "Valor"], ["Generado", new Date().toISOString()], ["Versión extensión", "0.3.0"], ["Nota", "Las respuestas 200 pueden no contener datos utilizables. Revisar hoja Estado."]];
  const used = new Set(["Estado"]);
  for (const r of results) {
    estado.push([
      r.name,
      r.status,
      r.route || "",
      r.fields ?? 0,
      r.note || (r.attempts || []).join("; "),
      r.apiRemaining ?? "",
    ]);
    if (r.status !== "OK" || !r.data) continue;
    const rows = [["Campo", "Valor"]];
    for (const [k, v] of flatten(r.data)) {
      // Como en el v7: evita que Excel interprete el valor como fórmula.
      rows.push([k, /^[=+\-@]/.test(v) ? "'" + v : v]);
    }
    let name = r.name.slice(0, 31);
    let i = 2;
    while (used.has(name)) name = r.name.slice(0, 28) + "_" + i++;
    used.add(name);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(meta), "Información");
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(estado),
    "Estado"
  );
  // Hojas derivadas: no inventan métricas; permiten filtrar campos relevantes.
  const relevant = [["Sección", "Campo", "Valor"]];
  const pattern = /fuel|tyre|tire|wear|pit|lap|weather|temp|rain|setFWing|setRWing/i;
  for (const r of results) {
    if (r.status !== "OK" || !r.data) continue;
    if (!/Análisis carrera|Testing|Práctica Q1|Vuelta Q2|Coche|Setup carrera|Repetición carrera/.test(r.name)) continue;
    for (const [key, value] of flatten(r.data)) {
      if (pattern.test(key)) relevant.push([r.name, key, /^[=+\-@]/.test(value) ? "'" + value : value]);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(relevant), "Datos estrategia");
  XLSX.writeFile(wb, "GPRO_Datos_extension_v3.xlsx");
}
