import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const directory = process.argv[2] || '.';
const load = name => import(pathToFileURL(resolve(directory,'src',name)).href);
const {sceneIdsForRoom, rankByActivation, sceneColors, roomBackgroundColors} = await load('hue-scenes.js');
const {environmentReadings} = await load('environment.js');
const states = {}, entities = {}, rooms = [], palettes = {};
for (let i=0;i<30;i++) {
  const id='light.room_'+i, area='room_'+i;
  rooms.push(id);
  states[id]={state:'on',attributes:{friendly_name:'Room '+i,brightness:128,entity_id:[]}};
  for (let j=0;j<8;j++) {
    const bulb=id+'_bulb_'+j;
    states[id].attributes.entity_id.push(bulb);
    states[bulb]={state:'on',attributes:{rgb_color:[255,44+j,0]}};
  }
  entities[id]={area_id:area,config_entry_id:'bridge_'+(i%2)};
  for (let j=0;j<20;j++) {
    const scene='scene.room_'+i+'_'+j;
    states[scene]={state:'2025-01-01T00:00:00Z',attributes:{group_name:'Room '+i}};
    entities[scene]={config_entry_id:'bridge_'+(i%2)};
    palettes[scene]=['#123456','#abcdef'];
  }
  for (const kind of ['temperature','humidity']) {
    const sensor='sensor.'+kind+'_'+i;
    states[sensor]={state:'42',attributes:{device_class:kind}};
    entities[sensor]={area_id:area};
  }
}
for (let i=0;i<4000;i++) {
  const id='sensor.extra_'+i;
  states[id]={state:'1',attributes:{}};
  entities[id]={area_id:'other'};
}
states['sensor.palette']={state:'600',attributes:{palette_provider:'hue_scene_palette_companion',palette_schema:1,palettes}};
const sample = [];
let count=0;
for(let n=0;n<110;n++) {
  const snapshot={...states};
  const start=performance.now();
  for (const entity of rooms) {
    const ids=sceneIdsForRoom(snapshot,entity,{},entities,{});
    rankByActivation(snapshot,ids);
    roomBackgroundColors(snapshot,entity,ids);
    environmentReadings({states:snapshot,entities,devices:null},{entity,environment_mode:'auto'});
    for(const id of ids) sceneColors(snapshot,id);
    count+=ids.length;
  }
  if(n>=10) sample.push(performance.now()-start);
}
sample.sort((a,b)=>a-b);
if(count!==110*600) throw new Error('unexpected scene count '+count);
console.log(JSON.stringify({rooms:30,scenes:600,other_entities:4000,snapshots:100,median_ms:+sample[50].toFixed(2),p95_ms:+sample[95].toFixed(2)},null,2));
