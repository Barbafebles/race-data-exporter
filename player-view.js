// Presentación de solo lectura: traducción de campos API a información para jugadores.
// No modifica respuestas originales ni infiere riesgo real de avería.
import { flatten } from './gpro-api.js';

const ELEMENTS = [
  ['Chasis','Chassis'], ['Motor','Engine'], ['Alerón delantero','FWing'],
  ['Alerón trasero','RWing'], ['Fondo plano','Underbody'],
  ['Pontones','Sidepods'], ['Refrigeración','Cooling'], ['Caja de cambios','Gear'],
  ['Frenos','Brakes'], ['Suspensión','Susp'], ['Electrónica','Electronics']
];
const FIELD_LABELS = {
  cash:'Dinero disponible', money:'Dinero', carPower:'Potencia', carHandl:'Manejo',
  carAccel:'Aceleración', season:'Temporada', race:'Carrera', group:'Grupo',
  name:'Nombre', driName:'Piloto', driverName:'Piloto', age:'Edad', overall:'Valoración',
  concentration:'Concentración', talent:'Talento', experience:'Experiencia',
  stamina:'Resistencia', motivation:'Motivación', energy:'Energía', salary:'Salario',
  aggressiveness:'Agresividad', charisma:'Carisma', weight:'Peso',
  trackName:'Circuito', track:'Circuito', laps:'Vueltas', distance:'Distancia',
  setFuel:'Combustible cargado', fuelLeft:'Combustible restante',
  setTyres:'Compuesto', tyreCond:'Estado de neumáticos', lapsDone:'Vueltas completadas',
  raceTime:'Tiempo de carrera', lapTime:'Tiempo por vuelta',
  setFWing:'Alerón delantero', setRWing:'Alerón trasero', setEngine:'Motor',
  setBrakes:'Frenos', setGear:'Caja de cambios', setSusp:'Suspensión',
  apiRequestsRemaining:'Consultas disponibles',
};
const EXPLAIN = {
  cash:'Presupuesto disponible según la última consulta a GPRO.',
  carPower:'Rendimiento de potencia que informa GPRO; no es un porcentaje.',
  carHandl:'Valor de manejo del coche proporcionado por GPRO.',
  carAccel:'Valor de aceleración del coche proporcionado por GPRO.',
  concentration:'Ayuda a la regularidad del piloto y a reducir errores.',
  talent:'Una de las características que influyen en su potencial de rendimiento.',
  experience:'Experiencia acumulada por el piloto.',
  energy:'Energía del piloto en el momento de la consulta.',
  setFuel:'Cantidad de combustible seleccionada. Confirma antes de interpretarla como estrategia final.',
  tyreCond:'Porcentaje de estado restante de los neumáticos, si así lo indica la respuesta.',
};
const SECTION_INTRO = {
  'Oficina':'Resumen de tu equipo y del momento de la temporada.',
  'Coche':'Nivel y desgaste de cada pieza, tal como los informa GPRO.',
  'Piloto':'Características de tu piloto. Los valores no son porcentajes salvo que se indique.',
  'Práctica Q1':'Vueltas de entrenamiento y datos usados para encontrar reglajes.',
  'Vuelta Q2':'Datos de la segunda clasificación, si ya está disponible.',
  'Setup carrera':'Configuración de carrera guardada o preparada en GPRO.',
  'Testing':'Pruebas para estudiar ajustes, combustible y neumáticos.',
  'Análisis carrera':'Resultados de una carrera: vueltas, paradas, combustible y desgaste.',
  'Repetición carrera':'Registro extenso de lo sucedido en carrera.',
  'Historial economía':'Movimientos económicos registrados en GPRO.',
  'Circuito siguiente':'Datos del circuito de la próxima carrera.',
  'Calendario':'Próximas carreras y eventos de la temporada.',
};
const SECTION_KEYS = {
  'Oficina':['season','race','group','cash','money','qual','practice','setup'],
  'Piloto':['name','driver','overall','concentration','talent','experience','stamina','motivation','energy','salary','age'],
  'Circuito siguiente':['name','track','laps','distance','fuel','tyre','overtak','pit'],
  'Práctica Q1':['lapsDone','driComments','lapTime','weather','setFWing','setRWing','setEngine','setBrakes','setGear','setSusp'],
  'Vuelta Q2':['setFuel','setTyres','setFWing','setRWing','lapData','lapTime','weather'],
  'Setup carrera':['setFuel','setTyres','setFWing','setRWing','setEngine','setBrakes','setGear','setSusp','weather'],
  'Testing':['lapsDone','setFuel','fuelLeft','tyreCond','setTyres'],
  'Análisis carrera':['startFuel','finishFuel','setFuel','fuelLoad','tyreCond','pits','startWear','finishWear'],
};

function node(tag, className, text) {
  const e=document.createElement(tag);
  if(className) e.className=className;
  if(text !== undefined && text !== null) e.textContent=String(text);
  return e;
}
function addText(parent, tag, css, text){const e=node(tag,css,text);parent.appendChild(e);return e;}
function formatNumber(v){const n=Number(v);return Number.isFinite(n) ? new Intl.NumberFormat('es-ES').format(n) : String(v);}
function printable(v){
  if(v===true || v==='true')return 'Sí';
  if(v===false || v==='false')return 'No';
  if(typeof v==='number')return formatNumber(v);
  return String(v ?? '—');
}
function fieldLabel(k){
  const last=k.split('.').pop().replace(/\[\d+\]/g,'');
  if(FIELD_LABELS[last])return FIELD_LABELS[last];
  const converted=last.replace(/([a-z\d])([A-Z])/g,'$1 $2').replace(/_/g,' ').trim();
  return converted.charAt(0).toUpperCase()+converted.slice(1);
}
function metric(parent,label,value,description){
  const b=node('div','player-metric');
  addText(b,'span','player-metric-title',label);
  addText(b,'strong','player-metric-value',printable(value));
  if(description)addText(b,'small','player-hint',description);
  parent.appendChild(b);
}
function carView(root,data){
  let shown=0;
  const stats=node('div','player-stats');
  for(const [k,label] of [['carPower','Potencia'],['carHandl','Manejo'],['carAccel','Aceleración']]){
    if(data[k] !== undefined){metric(stats,label,data[k],EXPLAIN[k]);shown++;}
  }
  if(stats.childElementCount)root.appendChild(stats);
  if(data.cash !== undefined)metric(root,'Dinero disponible',`${formatNumber(data.cash)} $`,EXPLAIN.cash);
  const entries=[];
  for(const [name,key] of ELEMENTS){
    const level=data[`lvl${key}`],wear=data[`usa${key}`];
    if(level === undefined && wear===undefined)continue;
    entries.push({name,level,wear});
  }
  if(entries.length){
    addText(root,'h4','player-subhead','Estado de las piezas');
    addText(root,'p','player-hint','La barra indica desgaste acumulado, no una predicción de avería.');
    const group=node('div','wear-list');
    for(const e of entries){
      const line=node('div','wear-line');
      const header=node('div','wear-header');
      addText(header,'strong','',e.name);
      addText(header,'span','',`${e.level!==undefined?'Nivel '+e.level:'Nivel —'} · ${e.wear!==undefined?e.wear+'% desgaste':'desgaste sin dato'}`);
      line.appendChild(header);
      if(e.wear !== undefined && e.wear !== null && Number.isFinite(Number(e.wear))){
        const wear=Math.max(0,Math.min(100,Number(e.wear)));
        const track=node('div','wear-track');track.setAttribute('role','meter');track.setAttribute('aria-label',`Desgaste de ${e.name}`);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(wear));
        const fill=node('div',wear>=75?'wear-fill high':wear>=45?'wear-fill medium':'wear-fill low');fill.style.width=wear+'%';track.appendChild(fill);line.appendChild(track);
      }
      group.appendChild(line);
    }
    root.appendChild(group);
    shown += entries.length;
  }
  if(!shown)addText(root,'p','player-hint','No se identificaron niveles o valores de coche en esta respuesta.');
}
function recSummary(root,data){
  const counts=[];
  for(const [key,value] of Object.entries(data)){
    if(Array.isArray(value) && value.length)counts.push([key,value.length]);
  }
  if(!counts.length)return;
  const stats=node('div','record-summary');
  counts.slice(0,6).forEach(([k,length])=>{
    const line=node('div','record-row');addText(line,'strong','',fieldLabel(k));addText(line,'span','',`${formatNumber(length)} registros`);stats.appendChild(line);
  });
  root.appendChild(stats);
}
function commonView(root,data,section){
  // Para estructuras extensas, primero contar registros y mostrar campos del nivel superior.
  recSummary(root,data);
  const pairs=[];
  for(const [key,v] of Object.entries(data)){
    if(v!==null && typeof v!=='object' && key !== 'apiRequestsRemaining' && key !== 'loadingDataState' && !/^(?:can|show|is|has|undo|credits|updateInProgress|raceInProgress)/i.test(key) && String(v).length < 140) pairs.push([key,v]);
  }
  // Seleccionar solo información resumible; nunca usar los primeros campos aleatorios
  // de miles de vueltas/competidores.
  const wanted=SECTION_KEYS[section]||[];
  const selected=pairs.filter(([k])=>wanted.some(w=>k.toLowerCase().includes(w.toLowerCase())));
  const chosen=(selected.length?selected:pairs).slice(0,12);
  if(chosen.length){
    const grid=node('div','player-facts');
    for(const [k,v] of chosen){
      const item=node('div','fact-row');
      const title=addText(item,'span','fact-name',fieldLabel(k));
      if(EXPLAIN[k])title.title=EXPLAIN[k];
      addText(item,'strong','fact-value',printable(v));grid.appendChild(item);
    }
    root.appendChild(grid);
  }else if(!root.querySelector('.record-summary')){
    addText(root,'p','player-hint','Esta sección contiene datos detallados. Puedes exportarlos o cambiar a Vista técnica para examinarlos.');
  }
  if((section==='Análisis carrera'||section==='Repetición carrera') && Object.keys(data).some(k=>Array.isArray(data[k]))){
    addText(root,'p','player-hint','Las vueltas y paradas detalladas se conservan en la exportación y en Vista técnica.');
  }
}
export function renderPlayerData(section,data){
  const root=node('div','player-view');
  if(SECTION_INTRO[section])addText(root,'p','player-intro',SECTION_INTRO[section]);
  if(data===null || typeof data!=='object'){
    addText(root,'p','player-hint','No hay un objeto de datos reconocible.');return root;
  }
  if(section==='Coche')carView(root,data);
  else commonView(root,data,section);
  return root;
}
export function renderTechnicalData(section,data,route,fields){
  const root=node('div','dev-view');
  addText(root,'p','player-hint',`Ruta: ${route||'—'} · Campos: ${fields??[...flatten(data)].length}`);
  const copy=node('button','copy-json','Copiar JSON de esta sección');
  copy.type='button';
  copy.addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(JSON.stringify(data,null,2));copy.textContent='JSON copiado';}
    catch{copy.textContent='No se pudo copiar';}
  });
  root.appendChild(copy);
  const code=node('pre','json-output',JSON.stringify(data,null,2));
  code.setAttribute('tabindex','0');root.appendChild(code);
  return root;
}