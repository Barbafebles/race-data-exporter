import assert from 'node:assert/strict';
import {renderPlayerData, renderTechnicalData} from '../player-view.js';
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.style={};this.textContent='';this.className='';this.childElementCount=0;this.events={};}
  appendChild(ch){this.children.push(ch);this.childElementCount=this.children.length;return ch;}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,f){this.events[k]=f;}
  querySelector(cl){return this.children.find(x=>x.className?.includes(cl.substring(1))) || this.children.map(x=>x.querySelector?.(cl)).find(Boolean);}
}
globalThis.document={createElement:t=>new Element(t)};
const allText=e=>[e.textContent,...e.children.flatMap(allText)].join(' ');
const car=renderPlayerData('Coche',{cash:25510967,carPower:19,carHandl:16,carAccel:15,lvlEngine:2,usaEngine:55,lvlRWing:1,usaRWing:82});
assert.match(allText(car),/Motor/);assert.match(allText(car),/55% desgaste/);assert.match(allText(car),/82% desgaste/);assert.match(allText(car),/25\.510\.967/);
const tech=renderTechnicalData('Coche',{lvlRWing:1,usaRWing:82},'UpdateCar',2);
assert.match(allText(tech),/"usaRWing": 82/);
const driver=renderPlayerData('Piloto',{name:'Piloto Test',concentration:177,loadingDataState:'1'});
assert.match(allText(driver),/Concentración/);
assert.doesNotMatch(allText(driver),/loadingDataState/);
console.log('Pruebas de vista jugador/técnica: 3 correctas');

import {formatTime, headlineFor, renderDashboard} from '../player-view.js';
// v6: formato de tiempos
assert.strictEqual(formatTime(95.123),'1:35.123');
assert.strictEqual(formatTime(61.5),'1:01.500');
assert.strictEqual(formatTime('nope'),'nope');
// v6: titulares por sección
const hlCar=headlineFor('Coche',{carPower:19,carHandl:16,carAccel:15,lvlRWing:1,usaRWing:82,lvlEngine:2,usaEngine:55});
assert.match(hlCar,/19\/16\/15/);assert.match(hlCar,/Alerón trasero/);assert.match(hlCar,/82%/);
const hlOff=headlineFor('Oficina',{season:112,race:17,group:'Rookie - 34',cash:25510967});
assert.match(hlOff,/T112/);assert.match(hlOff,/Carrera 17/);assert.match(hlOff,/25\.510\.967/);
// v6: piezas ordenadas por desgaste (la peor primero)
const car2=renderPlayerData('Coche',{lvlEngine:2,usaEngine:55,lvlRWing:1,usaRWing:82});
const t2=allText(car2);
assert.match(t2,/La pieza más desgastada es Alerón trasero \(82%\)/);
assert.ok(t2.indexOf('Alerón trasero')<t2.indexOf('Motor'),'las piezas van ordenadas por desgaste');
// v6: tabla de stints con cálculos (120-75=45 usado, 100-80=20 desgaste)
const st=renderPlayerData('Testing',{stints:[{setFuel:120,fuelLeft:75,tyreCond:80,setTyres:'Blando',laps:12}]});
const t3=allText(st);
assert.match(t3,/Stints: combustible y neumáticos/);
assert.match(t3,/Comb\. usado/);assert.match(t3,/\b45\b/);assert.match(t3,/\b20\b/);
// v6: tabla de meteo por intervalos
const wt=renderPlayerData('Práctica Q1',{weather:{raceQ1:{temp:28,condition:'Seco'},raceQ2:{temp:30,condition:'Seco'}}});
const t4=allText(wt);
assert.match(t4,/Meteo por intervalos/);assert.match(t4,/Seco/);assert.match(t4,/\b28\b/);
// v6: dashboard con tarjetas
const dash=renderDashboard({'Oficina':{cash:25510967,season:112,race:17},'Coche':{carPower:19,carHandl:16,carAccel:15,usaRWing:82,lvlRWing:1}});
assert.ok(dash,'el dashboard se genera con Oficina y Coche');
assert.match(allText(dash),/25\.510\.967/);assert.match(allText(dash),/19 · 16 · 15/);
console.log('Pruebas vista jugador v6: 6 correctas');
