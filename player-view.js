// Presentación de solo lectura: traducción de campos API a información para jugadores.
// No modifica respuestas originales ni infiere riesgo real de avería.
import { flatten } from './gpro-api.js';
import { cleanText } from './text.js';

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
  return cleanText(v ?? '—');
}
// Ayudas para la vista jugador v6.
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:undefined;};
const round1=v=>Math.round(v*10)/10;
// Segundos -> "m:ss.mmm" (p. ej. 95.123 -> "1:35.123").
export function formatTime(sec){
  const n=Number(sec);
  if(!Number.isFinite(n)||n<0)return String(sec);
  const m=Math.floor(n/60);
  const s=(n-m*60).toFixed(3).padStart(6,'0');
  return `${m}:${s}`;
}
// Primer valor definido entre una lista de nombres de campo alternativos.
function findVal(data,keys){
  for(const k of keys){if(data[k]!==undefined&&data[k]!==null&&data[k]!=='')return data[k];}
  return undefined;
}
const TIME_KEY=/^(lapTime|bestLap|raceTime|avgLap|fastestLap)$/i;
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
function worstPart(data){
  let worst=null;
  for(const [name,key] of ELEMENTS){
    const wear=num(data[`usa${key}`]);
    if(isNum(wear)&&(!worst||wear>worst.wear))worst={name,wear};
  }
  return worst;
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
  // Ordenar por desgaste descendente: lo más urgente primero.
  entries.sort((a,b)=>(num(b.wear)??-1)-(num(a.wear)??-1));
  if(entries.length){
    addText(root,'h4','player-subhead','Estado de las piezas');
    const worst=worstPart(data);
    if(worst)addText(root,'p','player-worst',`La pieza más desgastada es ${worst.name} (${worst.wear}%).`);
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
      const display=TIME_KEY.test(k)&&isNum(num(v))?formatTime(v):printable(v);
      addText(item,'strong','fact-value',display);grid.appendChild(item);
    }
    root.appendChild(grid);
  }else if(!root.querySelector('.record-summary')){
    addText(root,'p','player-hint','Esta sección contiene datos detallados. Puedes exportarlos o cambiar a Vista técnica para examinarlos.');
  }
  // Tablas legibles en vez de volcado de campos.
  if(section==='Práctica Q1'||section==='Vuelta Q2'||section==='Setup carrera'||section==='Circuito siguiente'){
    const wt=weatherTable(data);if(wt)root.appendChild(wt);
  }
  if(section==='Testing'||section==='Análisis carrera'||section==='Repetición carrera'){
    const st=stintTable(data);if(st)root.appendChild(st);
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

// ---- Vista jugador v6: titulares, resumen, meteo y stints ----

// Resumen de una línea por sección, para mostrar sin desplegar.
export function headlineFor(section,data){
  if(!data||typeof data!=='object')return '';
  const money=findVal(data,['cash','money','balance']);
  switch(section){
    case 'Oficina':{
      const parts=[];
      const s=findVal(data,['season','seasonNb']),r=findVal(data,['race','raceNb']),g=findVal(data,['group']);
      if(s!==undefined)parts.push('T'+s);
      if(r!==undefined)parts.push('Carrera '+r);
      if(g!==undefined)parts.push(String(g));
      if(money!==undefined)parts.push(formatNumber(money)+' $');
      return parts.join(' · ');
    }
    case 'Coche':{
      const parts=[];
      const p=findVal(data,['carPower']),h=findVal(data,['carHandl']),a=findVal(data,['carAccel']);
      if(p!==undefined&&h!==undefined&&a!==undefined)parts.push(`${p}/${h}/${a}`);
      const w=worstPart(data);
      if(w)parts.push(`peor pieza: ${w.name} (${w.wear}%)`);
      return parts.join(' · ');
    }
    case 'Piloto':{
      const n=findVal(data,['name','driName','driverName']);
      const o=findVal(data,['overall']);
      return [n!==undefined?cleanText(n):'',o!==undefined?`valoración ${o}`:''].filter(Boolean).join(' · ');
    }
    case 'Circuito siguiente':case 'Calendario':{
      const t=findVal(data,['trackName','track','circuit']);
      const laps=findVal(data,['laps','totalLaps']);
      return [t!==undefined?String(t):'',laps!==undefined?`${laps} vueltas`:''].filter(Boolean).join(' · ');
    }
    case 'Práctica Q1':case 'Vuelta Q2':{
      const laps=findVal(data,['lapsDone','laps']);
      const best=findVal(data,['bestLap','lapTime']);
      return [laps!==undefined?`${laps} vueltas`:'',best!==undefined&&isNum(num(best))?`mejor vuelta ${formatTime(best)}`:''].filter(Boolean).join(' · ');
    }
    default:return '';
  }
}

// Tarjetas de resumen con lo esencial: dinero, coche, próxima carrera y piloto.
export function renderDashboard(byName){
  const cards=[];
  const office=byName['Oficina'],car=byName['Coche'];
  const driver=byName['Piloto'];
  const next=byName['Circuito siguiente']||byName['Calendario'];
  if(office&&typeof office==='object'){
    const money=findVal(office,['cash','money','balance']);
    if(money!==undefined)cards.push({icon:'💰',title:'Dinero disponible',value:formatNumber(money)+' $',hint:headlineFor('Oficina',office)});
  }
  if(car&&typeof car==='object'){
    const p=findVal(car,['carPower']),h=findVal(car,['carHandl']),a=findVal(car,['carAccel']);
    if(p!==undefined&&h!==undefined&&a!==undefined){
      const w=worstPart(car);
      cards.push({icon:'🏎️',title:'Coche (Potencia · Manejo · Aceleración)',value:`${p} · ${h} · ${a}`,hint:w?`Peor pieza: ${w.name} (${w.wear}%)`:''});
    }
  }
  if(next&&typeof next==='object'){
    const t=findVal(next,['trackName','track','circuit']);
    const laps=findVal(next,['laps','totalLaps']);
    if(t!==undefined)cards.push({icon:'📍',title:'Próxima carrera',value:String(t),hint:laps!==undefined?`${laps} vueltas`:''});
  }
  if(driver&&typeof driver==='object'){
    const n=findVal(driver,['name','driName','driverName']);
    const o=findVal(driver,['overall']);
    if(n!==undefined)cards.push({icon:'🧑‍✈️',title:'Piloto',value:cleanText(n),hint:o!==undefined?`Valoración: ${o}`:''});
  }
  if(cards.length<2)return null;
  const wrap=node('div','dashboard');
  for(const c of cards){
    const card=node('div','dash-card');
    addText(card,'span','dash-icon',c.icon);
    addText(card,'span','dash-title',c.title);
    addText(card,'strong','dash-value',c.value);
    if(c.hint)addText(card,'small','dash-hint',c.hint);
    wrap.appendChild(card);
  }
  return wrap;
}

// Tabla de meteo por intervalos (raceQ1…raceQ4) en vez del objeto en bruto.
function weatherTable(data){
  const w=data&&typeof data==='object'?data.weather:null;
  if(!w||typeof w!=='object'||Array.isArray(w))return null;
  const rows=Object.entries(w);
  if(!rows.length)return null;
  const subKeys=[];
  for(const [,info] of rows){
    if(info&&typeof info==='object'&&!Array.isArray(info))
      for(const k of Object.keys(info))if(!subKeys.includes(k))subKeys.push(k);
  }
  const wrap=node('div','table-wrap');
  addText(wrap,'h4','player-subhead','Meteo por intervalos');
  const table=node('table','data-table');
  const thead=node('thead'),hr=node('tr');
  addText(hr,'th','','Intervalo');
  if(subKeys.length)for(const k of subKeys.slice(0,4))addText(hr,'th','',fieldLabel(k));
  else addText(hr,'th','','Detalle');
  thead.appendChild(hr);table.appendChild(thead);
  const tb=node('tbody');
  for(const [interval,info] of rows.slice(0,8)){
    const tr=node('tr');
    addText(tr,'td','',String(interval).replace(/^race/i,''));
    if(subKeys.length)for(const k of subKeys.slice(0,4)){
      const v=info&&typeof info==='object'?info[k]:undefined;
      addText(tr,'td','',v===undefined?'—':printable(v));
    }
    else addText(tr,'td','',printable(info));
    tb.appendChild(tr);
  }
  table.appendChild(tb);wrap.appendChild(table);
  return wrap;
}

// Localiza un array de stints (objetos con combustible/neumáticos/vueltas).
const STINT_KEYS=['setFuel','fuelLeft','startFuel','finishFuel','tyreCond','tyreWear','laps','lapsDone','lapTime','setTyres'];
function findStints(data){
  for(const v of Object.values(data)){
    if(Array.isArray(v)&&v.length&&v[0]&&typeof v[0]==='object'){
      if(Object.keys(v[0]).some(k=>STINT_KEYS.includes(k)))return v;
    }
  }
  return null;
}

// Tabla de stints con combustible usado y desgaste calculados de tus datos.
function stintTable(data){
  const stints=findStints(data);
  if(!stints)return null;
  const get=(s,keys)=>{for(const k of keys){if(s[k]!==undefined&&s[k]!==null&&s[k]!=='')return s[k];}return undefined;};
  const rows=stints.map((s,i)=>{
    const fuelStart=num(get(s,['setFuel','startFuel']));
    const fuelEnd=num(get(s,['fuelLeft','finishFuel']));
    const tyre=num(get(s,['tyreCond']));
    return {
      n:i+1,
      laps:get(s,['laps','lapsDone']),
      fuelStart:isNum(fuelStart)?round1(fuelStart):undefined,
      fuelEnd:isNum(fuelEnd)?round1(fuelEnd):undefined,
      fuelUsed:isNum(fuelStart)&&isNum(fuelEnd)?round1(fuelStart-fuelEnd):undefined,
      tyre:isNum(tyre)?round1(tyre):undefined,
      tyreWear:isNum(tyre)?round1(100-tyre):undefined,
      compound:get(s,['setTyres','tyre','compound']),
      lap:get(s,['lapTime','bestLap']),
    };
  });
  const cols=[
    ['#','n'],['Vueltas','laps'],['Comb. inicial','fuelStart'],['Comb. final','fuelEnd'],
    ['Comb. usado','fuelUsed'],['Estado neum.','tyre'],['Desgaste neum.','tyreWear'],
    ['Compuesto','compound'],['Vuelta','lap'],
  ].filter(([,k])=>rows.some(r=>r[k]!==undefined));
  if(cols.length<=1)return null;
  const wrap=node('div','table-wrap');
  addText(wrap,'h4','player-subhead','Stints: combustible y neumáticos');
  addText(wrap,'p','player-hint','El combustible usado y el desgaste se calculan de tus datos (inicial − final).');
  const table=node('table','data-table');
  const thead=node('thead'),hr=node('tr');
  for(const [label] of cols)addText(hr,'th','',label);
  thead.appendChild(hr);table.appendChild(thead);
  const tb=node('tbody');
  for(const r of rows.slice(0,24)){
    const tr=node('tr');
    for(const [,k] of cols){
      let v=r[k];
      if(v!==undefined)v=(k==='lap'&&isNum(num(v)))?formatTime(v):printable(v);
      addText(tr,'td','',v===undefined?'—':String(v));
    }
    tb.appendChild(tr);
  }
  table.appendChild(tb);wrap.appendChild(table);
  return wrap;
}
