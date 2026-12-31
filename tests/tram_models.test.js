import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { asset } from '../js/assets.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url));
const layouts = JSON.parse(read('models/trams.json'));
const modern = { ST12: [3,5,4,62], ST13: [3,5,4,73], ST14: [3,5,4,74], ST15: [5,7,6,100] };

for (const [id, [modules,doors,bogies,seats]] of Object.entries(modern)) {
  test(id + ': articulated model contract and layout', () => {
    const file = read('models/' + id + '.glb');
    assert.equal(file.readUInt32LE(0),0x46546c67);
    assert.equal(file.readUInt32LE(4),2);
    assert.equal(file.readUInt32LE(8),file.length);
    assert.equal(file.readUInt32LE(16),0x4e4f534a);
    const glb=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)).toString('utf8'));
    const layout=layouts[id], nodes=new Map(glb.nodes.map(n => [n.name,n]));
    assert.equal(layout.modules.length,modules);
    assert.equal(layout.doors.length,doors);
    assert.equal(layout.bogies.length,bogies);
    assert.equal(layout.seats.length,seats);
    for(let i=0;i<modules;i++) {
      const n=nodes.get('mod'+i); assert.ok(n);
      assert.deepEqual(n.translation??[0,0,0],[0,0,0]);
    }
    for(let i=0;i<modules-1;i++) {
      const n=nodes.get('bellow'+i); assert.ok(n);
      assert.deepEqual(n.translation??[0,0,0],[0,0,0]);
    }
    for(let i=0;i<bogies;i++) assert.ok(nodes.has('bogie'+i));
    layout.doors.forEach((d,i)=> {
      assert.ok(nodes.has('door'+i+'_f'));
      if(d.w>1) assert.ok(nodes.has('door'+i+'_r'));
    });
    for(const n of ['pantograph','lever','screen0','screen1','screen2']) assert.ok(nodes.has(n));
    const mats=new Set(glb.materials.map(m=>m.name));
    for(const name of ['glass_front','glass','dest','dest_side','lamp_head','lamp_tail','seat']) assert.ok(mats.has(name));
    for(const [mod,x,y,z] of layout.seats) {
      assert.ok(x>-1.2 && x<1.2);
      assert.ok(y>=layout.modules[mod].front && y<=layout.modules[mod].rear);
      if(z!==undefined) {
        const floor=layout.floorZones?.find(([a,b])=>y>=a && y<=b)?.[2]??layout.floor;
        assert.ok(Math.abs(z-floor)<.001);
      }
    }
    const filename='models/'+id+'.glb', version=createHash('sha256').update(file).digest('hex').slice(0,8);
    assert.equal(asset(filename),filename+'?v='+version);
  });
}
test('NGT8D running gear spacing and mixed-height floor zones',()=>{
  for(const id of ['ST13','ST14']) {
    const layout=layouts[id];
    [7.625,4.55,7.625].forEach((distance,i)=>assert.ok(Math.abs(layout.bogies[i+1]-layout.bogies[i]-distance)<.001));
    assert.equal(layout.floor,.35);
    assert.equal(layout.floorZones.length,2);
  }
  assert.equal(layouts.ST12.floor,.9);
  assert.equal(layouts.ST15.floor,.28);
  assert.equal(layouts.ST15.floorZones.length,6);
});
test('layout URL stamp matches revised model layout',()=>{
  const text=read('models/trams.json').toString('utf8').replaceAll('\r','');
  const hash=createHash('sha256').update(text).digest('hex').slice(0,8);
  assert.equal(asset('models/trams.json'),'models/trams.json?v='+hash);
});
