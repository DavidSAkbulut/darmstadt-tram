import * as THREE from 'three';
import { Tiles, flatPolygon, hash, signedArea } from './geo.js';

// Cephe türleri: 0 sıvalı konut, 1 şerit pencereli ofis, 2 cam cephe, 3 taş çerçeveli tarihi, 4 penceresiz, 5 otopark, 6 kule
const STYLE = { office: 1, commercial: 1, hotel: 1, university: 1, hospital: 1, retail: 2, government: 3, church: 3, castle: 3, train_station: 3, public: 3, industrial: 4, garage: 4, garages: 4, shed: 4, service: 4, substation: 4, roof: 4, carport: 4, bridge: 4, parking: 5 };
const PLASTER = [0xcfc6b2, 0xd8d2c4, 0xc9b99a, 0xbfb8ab, 0xd6c3a4, 0xc4a98a, 0xb9bdb9, 0xcdbfb4, 0xd9cfae, 0xa9b0ad];
const HOME = 10; // Eberstadt evleri: 10 sıvalı, 11 ahşap karkaslı
const VILLAGE = [0xe4e1d8, 0xddd3bb, 0xe8e4da, 0xd9c79c, 0xcfc8ba, 0xe2d6bf, 0xc9b7a0, 0xdcd9d2];
const OFFICE = [0x9ea3a3, 0xb4b2ab, 0x8d9496, 0xc3beb4, 0xa79c8e];
const TILES = [0x6d3b2c, 0x5c3a30, 0x4a4341, 0x744333, 0x3e3f43];

const color = (value, fallback) => {
  if (!value) return new THREE.Color(fallback);
  const named = { sandstone: '#c0906a', brown: '#7d5a44', yellow: '#d8c083', white: '#dcd9d0', red: '#9a4b3b', grey: '#9a9b99', gray: '#9a9b99', beige: '#cfc0a2', black: '#36373a' };
  const c = new THREE.Color(named[value] ?? (/^#[0-9a-f]{3,6}$/i.test(value) ? value : fallback));
  // OSM renkleri sık sık fazla doygun; gerçek sıva tonuna yaklaştır.
  const hsl = c.getHSL({});
  return c.setHSL(hsl.h, Math.min(hsl.s, 0.38), Math.min(hsl.l, 0.72));
};

// Dükkân camı yalnız caddeye bakan yüzdedir; yan ve arka yüzler ev gibi kalır
const isFront = ({ f }, [ax, az], [cx, cz], n) => {
  if (!f) return true;
  const [x, z, nx, nz, long] = f; const [dx, dz] = [(ax + cx) / 2 - x, (az + cz) / 2 - z];
  return n[0] * nx + n[2] * nz > 0.95 && Math.abs(dx * nx + dz * nz) < 1 && Math.hypot(dx, dz) < long / 2 + 1;
};

function walls(batch, b, rgb, style, seed, wallTop) {
  const base = b.m ?? 0;
  for (const ring of b.r) {
    const flip = (signedArea(ring) > 0) !== (ring !== b.r[0]);
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const [a, c] = flip ? [q, p] : [p, q];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 0.05) return;
      const n = [-(c[1] - a[1]) / len, 0, (c[0] - a[0]) / len];
      const h = wallTop - base;
      const wall = [[0, 0], [len, 0], [len, h], [0, h]].map(([u, v]) => [u, v, len, h]);
      const info = [style, style >= HOME ? seed : seed + i * 0.013, base, b.shop && isFront(b, a, c, n) ? 1 : 0];
      batch.quad([[a[0], base, a[1]], [c[0], base, c[1]], [c[0], wallTop, c[1]], [a[0], wallTop, a[1]]], n,
        { color: Array(4).fill(rgb), aWall: wall, aInfo: Array(4).fill(info) });
    });
  }
}

function principalAxis(ring) {
  let best = null;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 0.5) return;
    const [ux, uz] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    const us = ring.map(([x, z]) => x * ux + z * uz);
    const vs = ring.map(([x, z]) => -x * uz + z * ux);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ux, uz, u0, u1, v0, v1 };
  });
  if (best.v1 - best.v0 > best.u1 - best.u0) {
    const { ux, uz, u0, u1, v0, v1 } = best;
    return { ...best, ux: -uz, uz: ux, u0: v0, u1: v1, v0: -u1, v1: -u0 };
  }
  return best;
}

// Kırma/beşik çatı: her köşeyi mahya çizgisine izdüşürür.
// face: alınlığı duvar olarak ören işlev; verilmezse alınlık da çatı kaplamasıdır
function pitchedRoof(batch, b, rgb, eave, face) {
  const ring = b.r[0];
  const ax = principalAxis(ring);
  const w = (ax.v1 - ax.v0) / 2;
  const isGable = b.rs === 'gabled';
  const pull = isGable ? 0.05 : Math.min(w, (ax.u1 - ax.u0) / 2 - 0.05);
  const mid = (ax.v0 + ax.v1) / 2;
  const ridge = ([x, z]) => {
    const u = Math.max(ax.u0 + pull, Math.min(ax.u1 - pull, x * ax.ux + z * ax.uz));
    return [u * ax.ux - mid * ax.uz, b.h, u * ax.uz + mid * ax.ux];
  };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const pts = [[p[0], eave, p[1]], [q[0], eave, q[1]], ridge(q), ridge(p)];
    if (face && isGable && Math.hypot(pts[2][0] - pts[3][0], pts[2][2] - pts[3][2]) < 0.4) { face(pts, signedArea(ring) > 0); return; }
    const [A, B, C, D] = pts.map((v) => new THREE.Vector3(...v));
    const n = B.clone().sub(A).cross((C.distanceTo(B) > 0.1 ? C : D).clone().sub(A)).normalize();
    const ordered = n.y < 0 ? [pts[1], pts[0], pts[3], pts[2]] : pts;
    if (n.y < 0) n.negate();
    batch.quad(ordered, n.toArray(), { color: Array(4).fill(rgb) });
  });
}

// Girintili evlerin çatısı: her kenardan içeri eğimli kiremit, ortası düz. Sokaktan bütün bir çatı gibi görünür.
function skirtRoof(batch, b, rgb, eave) {
  const ring = b.r[0]; const turn = Math.sign(signedArea(ring)) || 1;
  const lines = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { p, q, dx: (q[0] - p[0]) / l, dz: (q[1] - p[1]) / l }; });
  const reach = Math.min(3, (0.55 * Math.abs(signedArea(ring))) / lines.reduce((sum, { p, q }) => sum + Math.hypot(q[0] - p[0], q[1] - p[1]), 0) * 1.6);
  const inner = lines.map((next, i) => { // iki komşu kenarın içeri kaydırılmış kesişimi
    const last = lines.at(i - 1);
    const [ax, az] = [-(last.dz + next.dz), last.dx + next.dx]; const l = Math.hypot(ax, az) || 1;
    const long = Math.min(1.8, 1 / Math.max(0.3, (-ax * next.dz + az * next.dx) / l));
    return [next.p[0] + (ax / l) * reach * long * turn, next.p[1] + (az / l) * reach * long * turn];
  });
  lines.forEach(({ p, q, dx, dz }, i) => {
    const [a, c] = [inner[i], inner[(i + 1) % inner.length]];
    const n = new THREE.Vector3(dz * turn * (b.h - eave), reach, -dx * turn * (b.h - eave)).normalize();
    const pts = [[p[0], eave, p[1]], [q[0], eave, q[1]], [c[0], b.h, c[1]], [a[0], b.h, a[1]]];
    batch.quad(turn > 0 ? [pts[1], pts[0], pts[3], pts[2]] : pts, n.toArray(), { color: Array(4).fill(rgb) });
  });
  flatPolygon(batch, [inner], b.h, () => ({ color: rgb.map((v) => v * 0.8) }));
}

function dome(batch, b, rgb, eave) {
  const ring = b.r[0];
  const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
  const steps = 7;
  const at = (p, k) => { const t = (k / steps) * Math.PI / 2; return [c[0] + (p[0] - c[0]) * Math.cos(t), eave + (b.h - eave) * Math.sin(t), c[1] + (p[1] - c[1]) * Math.cos(t)]; };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    for (let k = 0; k < steps; k++) {
      const pts = [at(p, k), at(q, k), at(q, k + 1), at(p, k + 1)];
      const n = new THREE.Vector3((p[0] + q[0]) / 2 - c[0], (b.h - eave) * (k + 0.5) / steps * 1.4, (p[1] + q[1]) / 2 - c[1]).normalize();
      batch.quad(signedArea(ring) > 0 ? [pts[1], pts[0], pts[3], pts[2]] : pts, n.toArray(), { color: Array(4).fill(rgb) });
    }
  });
}

const FACADE = /* glsl */`
varying vec4 vWall; flat varying vec4 vInfo; uniform sampler2D uGrime; uniform float uLit, uWet, uSnow;
float gGlass = 0.0; vec3 gGlow = vec3(0.0);
float h1(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
// kenarı yumuşatılmış dikdörtgen; uzakta ortalama kaplamaya döner
float slot(float x, float a, float b, float w){ w = max(w, 0.0005); return clamp((x-a)/w+0.5,0.0,1.0)*clamp((b-x)/w+0.5,0.0,1.0); }
`;
const FACADE_MAIN = /* glsl */`
#include <color_fragment>
{ float st = floor(vInfo.x+0.5), seed = vInfo.y; float u = vWall.x, v = vWall.y, L = vWall.z, H = max(vWall.w, 0.1);
  vec3 gr = texture2D(uGrime, vec2(u/9.0+seed*3.1, v/9.0)).rgb; vec3 gr2 = texture2D(uGrime, vec2(u/31.0+seed, v/31.0)).rgb;
  // Adım 3: yağmur izi, genel leke, dip kiri, çatlak
  float dirt = gr.r*0.28*smoothstep(0.0,H,v+1.0) + (0.55-gr2.g)*0.5 + smoothstep(1.6,0.0,v)*0.32*(0.5+gr.g) + gr.b*0.22;
  diffuseColor.rgb *= clamp(1.0-dirt, 0.35, 1.15);
  bool isHome = st>=10.0; bool attic0 = vInfo.w < -0.5;
  bool isCourt = st==7.0 || st==8.0; // kırmızı kumtaşı çerçeveli mahkemeler
  float gh = vInfo.w>0.5 ? 4.2 : (st==3.0 ? 4.4 : isCourt ? 5.2 : 3.5), fh = st==3.0 ? 4.0 : isCourt ? 4.2 : 3.2; if(isHome){ gh = 3.5; fh = 3.1; } bool low = vInfo.z < 1.0;
  float bay = st==1.0 ? 2.4 : st==2.0 ? 1.7 : st==3.0 ? 3.1 : st==5.0 ? 5.0 : st==6.0 ? 2.3 : isCourt ? 3.3 : st==9.0 ? 1.9 : isHome ? 2.6+0.5*fract(seed*17.0) : 2.75;
  float n = max(1.0, floor((L-0.6)/bay)); float bw = max((L-0.6)/n, 0.05); // kısa köşede sıfıra bölme tüm kareyi karartır
  float x = (u-0.3)/bw; float cx = fract(x);
  bool ground = low && v < gh; float yy = ground ? v/gh : (v-(low?gh:0.0))/fh; float cy = fract(yy); float fl = ground ? -1.0 : floor(yy);
  float wx = fwidth(x), wy = fwidth(yy); float top = (low?gh:0.0)+(fl+1.0)*fh;
  float ok = (L > 1.5 && (ground || top < H+0.35) && x > 0.0 && x < n) ? 1.0 : 0.0;
  if(attic0) ok = (abs(x-n*0.5) < min(1.0,n*0.3) && fl == floor((H-gh)/fh+0.5) && L > 5.0) ? 1.0 : 0.0;
  vec4 r = st==1.0 ? vec4(0.05,0.95,0.3,0.86) : st==2.0 ? vec4(0.03,0.97,0.05,0.95) : st==3.0 ? vec4(0.29,0.71,0.2,0.8) : st==5.0 ? vec4(0.03,0.97,0.38,0.92) : st==6.0 ? vec4(0.13,0.87,0.22,0.84) : vec4(0.27,0.73,0.28,0.82);
  if(ground) r = vInfo.w>0.5 ? vec4(0.04,0.96,0.1,0.8) : st==3.0 ? vec4(0.28,0.72,0.24,0.78) : vec4(0.27,0.73,0.32,0.78);
  if(isCourt){
    bool attic = v > gh+2.0*fh; r = attic ? vec4(0.2,0.8,0.24,0.62) : ground ? vec4(0.31,0.69,0.3,0.76) : vec4(0.31,0.69,0.22,0.78);
    float around = attic ? 0.0 : slot(cx,r.x-0.11,r.y+0.11,wx)*slot(cy,r.z-0.09,r.w+0.1,wy)*ok;
    float pier = st==7.0 ? 1.0-slot(cx,0.09,0.91,wx) : 0.0; float corner = 1.0-slot(u,1.0,L-1.0,fwidth(u));
    float band = ground ? 0.0 : 1.0-slot(cy,0.07,0.95,wy);
    float red = clamp(max(max(around,pier),max(corner,band)) + ((v < (st==7.0?gh:1.6) || (attic && st==7.0)) ? 1.0 : 0.0), 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25,0.118,0.09)*(0.75+gr.g*0.5), red);
  }
  if(st==9.0) r = vec4(0.18+0.3*h1(vec3(floor(x),fl,seed*77.0)), 0.0, 0.2, 0.84); // yan yana kaymış dar pencereler
  if(st==9.0) r.y = r.x+0.3;
  if(isHome){
    if(!(ground && vInfo.w>0.5)) r = vec4(0.31,0.69,0.24,0.76);
    if(st==11.0 && !ground){
      float px = u/1.35; float fx = fract(px); float w1 = fwidth(px); float beam = max(1.0-slot(fx,0.055,0.945,w1), 1.0-slot(cy,0.04,0.95,wy));
      beam = max(beam, slot(cy,0.12,0.18,wy)); float d1 = h1(vec3(floor(px),fl,seed*51.0)); if(d1<0.3) beam = max(beam, slot(fx-cy,-0.05,0.05,w1+wy));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13,0.07,0.045)*(0.8+gr.g*0.4), beam*0.95);
    }
    if(low) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2,0.19,0.18), 1.0-smoothstep(0.5,0.54,v));
    float kind = fract(seed*29.0); float sh = kind>0.5 ? (slot(cx,r.x-0.2,r.x-0.045,wx)+slot(cx,r.y+0.045,r.y+0.2,wx))*slot(cy,r.z-0.02,r.w+0.02,wy)*ok*(ground&&vInfo.w>0.5?0.0:1.0) : 0.0;
    vec3 leaf = kind>0.83 ? vec3(0.05,0.12,0.08) : kind>0.66 ? vec3(0.16,0.08,0.05) : vec3(0.28,0.3,0.31);
    diffuseColor.rgb = mix(diffuseColor.rgb, leaf*(0.8+0.2*step(0.5,fract(v*14.0))), sh);
    if(ground && vInfo.w>0.5){ float hue2 = fract(seed*61.0); vec3 board = hue2<0.3 ? vec3(0.32,0.05,0.04) : hue2<0.55 ? vec3(0.05,0.12,0.08) : hue2<0.8 ? vec3(0.42,0.4,0.36) : vec3(0.05,0.08,0.16); diffuseColor.rgb = mix(diffuseColor.rgb, board, slot(v,gh-0.62,gh-0.06,fwidth(v))*slot(u,0.3,L-0.3,fwidth(u))); }
  }
  if(st==4.0) ok = 0.0;
  float g = slot(cx,r.x,r.y,wx)*slot(cy,r.z,r.w,wy)*ok; float avg = (r.y-r.x)*(r.w-r.z)*ok; float far = smoothstep(0.25,0.7,max(wx,wy)); g = mix(g,avg,far);
  float fr = slot(cx,r.x-0.045,r.y+0.045,wx)*slot(cy,r.z-0.035,r.w+0.035,wy)*ok*(1.0-far);
  if(isHome) fr = slot(cx,r.x-0.06,r.y+0.06,wx)*slot(cy,r.z-0.05,r.w+0.05,wy)*ok*(1.0-far);
  float mull = (st<1.0||isHome||st==3.0||isCourt||ground) ? 1.0-slot(abs(cx-0.5),-1.0,0.012,wx) : 1.0;
  float tone = fract(seed*13.7); vec3 stoneC = tone<0.4 ? vec3(0.74,0.73,0.7) : tone<0.62 ? vec3(0.36,0.15,0.11) : tone<0.82 ? vec3(0.4,0.38,0.35) : vec3(0.45,0.31,0.17);
  vec3 frame = isHome ? stoneC : isCourt ? vec3(0.72,0.7,0.65) : st==3.0 ? vec3(0.36,0.19,0.13) : diffuseColor.rgb*1.35;
  diffuseColor.rgb = mix(diffuseColor.rgb, frame, max(0.0,fr-g)*0.8);
  diffuseColor.rgb *= 1.0 - (1.0-far)*0.4*slot(cx,r.x,r.y,wx)*slot(cy,r.z-0.17,r.z-0.02,wy)*ok*gr.g;
  float cid = h1(vec3(floor(x)+seed*91.0, fl*7.0+seed*13.0, seed*317.0)); float shop = (ground && vInfo.w>0.5) ? 1.0 : 0.0;
  float litP = shop>0.5 ? min(uLit*1.9,0.95) : uLit*(st==1.0||st==2.0?0.75:1.0); float lit = step(cid, litP)*step(0.05,uLit+0.0);
  float hue = h1(vec3(cid*91.0,seed*7.0,3.0)); vec3 warm = mix(vec3(1.0,0.56,0.22), vec3(1.0,0.82,0.58), hue); if(st==1.0||st==2.0) warm = mix(warm, vec3(0.82,0.93,1.0), step(0.55,hue));
  float height = smoothstep(r.z,r.w,cy);
  float curtain = 0.38+0.62*height*(0.6+0.4*hue);
  float side = 1.0-0.5*smoothstep(0.28,0.5,abs(cx-0.5))*step(0.4,hue);
  float blind = smoothstep(0.28+0.55*cid,0.31+0.55*cid,height)*step(0.58,hue);
  curtain *= 1.0-blind*0.52;
  if(st==5.0){ gGlow = vec3(1.0,0.86,0.6)*g*0.5*step(0.05,uLit); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), g*0.85); g = 0.0; }
  else gGlow = warm*lit*g*mull*curtain*side*(shop>0.5?0.48:0.28)*(0.55+0.65*h1(vec3(cid*57.0,seed*3.0,1.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.3),vec3(0.035,0.05,0.062),mull), g*(0.7+0.3*mull)); gGlass = g*mull;
  diffuseColor.rgb *= mix(1.0, 0.72, uWet*(1.0-gGlass)*smoothstep(H*1.1,0.0,v)); }
`;

function facadeMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWall; attribute vec4 aInfo; varying vec4 vWall; flat varying vec4 vInfo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall; vInfo = aInfo;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FACADE}`)
      .replace('#include <color_fragment>', FACADE_MAIN)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor,0.55,uWet*0.7), 0.07, gGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;');
  };
  return material;
}

function roofMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vUp = normal.y;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vUp; uniform sampler2D uGrime; uniform float uWet, uSnow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 g = texture2D(uGrime, vP.xz/14.0).rgb; diffuseColor.rgb *= 0.65+g.g*0.7; diffuseColor.rgb *= mix(1.0,0.6,uWet);
        if(vUp<0.97) diffuseColor.rgb *= 0.88+0.12*smoothstep(0.1,0.4,abs(fract(vP.y*3.2)-0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8,0.84,0.9), uSnow*smoothstep(0.3,0.6,vUp)*0.92);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor,0.4,uWet*(1.0-uSnow));');
  };
  return material;
}

// Evin alınlığı: duvarın devamı, ortasında çatı katının pencereleri
function gable(batch, b, rgb, style, seed, eave) {
  const base = b.m ?? 0;
  return ([p, q, top], isTurned) => {
    const [a, c] = isTurned ? [q, p] : [p, q];
    const len = Math.hypot(c[0] - a[0], c[2] - a[2]);
    const n = [-(c[2] - a[2]) / len, 0, (c[0] - a[0]) / len];
    const along = ((top[0] - a[0]) * (c[0] - a[0]) + (top[2] - a[2]) * (c[2] - a[2])) / len;
    const uv = [[0, eave - base], [len, eave - base], [along, b.h - base], [along, b.h - base]].map(([u, v]) => [u, v, len, eave - base]);
    const info = [style, seed, base, -1];
    batch.quad([a, c, top, top], n, { color: Array(4).fill(rgb), aWall: uv, aInfo: Array(4).fill(info) });
  };
}

const convexity = (ring) => Math.abs(signedArea(ring)) / Math.max(1, principalAxis(ring).area);

export function buildCity(map, textures) {
  const uniforms = { uGrime: { value: textures.grime }, uLit: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 } };
  const [wallTiles, roofTiles] = [new Tiles({ color: 3, aWall: 4, aInfo: 4 }), new Tiles({ color: 3 })];
  const centre = map.routes.out.stops.find((s) => s.name === 'Luisenplatz');
  const [cx, cz] = map.routes.out.pts[Math.min(map.routes.out.pts.length - 1, Math.round(centre.s))];
  map.buildings.forEach((source, i) => {
    const seed = hash(i + 1);
    const [x, z] = source.r[0][0];
    const [wall, roof] = [wallTiles.at(x, z), roofTiles.at(x, z)];
    const isCentral = Math.hypot(x - cx, z - cz) < 420;
    const style = source.look?.s ?? (source.k ? HOME + source.k - 1 : null) ?? (source.mat === 'glass' ? 2 : STYLE[source.t] ?? (source.h < 4.6 ? 4 : 0));
    const b = { ...source, shop: source.shop === 1 || source.look?.shop === 1 || !source.k && source.h > 7 && (style === 2 || (style < 2 && isCentral && seed < 0.72) || (style === 1 && seed < 0.3)) };
    const palette = source.k ? VILLAGE : style === 1 || style === 5 ? OFFICE : PLASTER;
    const rgb = source.look ? new THREE.Color(source.look.c).multiplyScalar(0.92).toArray() : color(b.c, palette[Math.floor(seed * palette.length)]).multiplyScalar(0.86).toArray();
    const isPitched = b.rs && b.rs !== 'flat' && b.r.length === 1;
    const isDome = isPitched && ['dome', 'round', 'onion'].includes(b.rs);
    const canPitch = isDome || (isPitched && convexity(b.r[0]) > 0.72);
    const isSkirt = !canPitch && Boolean(source.k) && b.r.length === 1;
    const eave = canPitch || isSkirt ? Math.max((b.m ?? 0) + 0.3, b.h - (b.rh ?? 3)) : b.h;
    walls(wall, b, rgb, style, seed, eave);
    const roofRgb = color(b.rc, canPitch || isSkirt ? TILES[Math.floor(hash(i + 9) * TILES.length)] : 0x55585a).toArray();
    if (isDome) dome(roof, b, roofRgb, eave);
    else if (canPitch) pitchedRoof(roof, b, roofRgb, eave, source.k ? gable(wall, b, rgb, style, seed, eave) : null);
    else if (isSkirt) skirtRoof(roof, b, roofRgb, eave);
    else flatPolygon(roof, b.r, eave, () => ({ color: roofRgb }));
    if (b.m) flatPolygon(roof, b.r, b.m, () => ({ color: roofRgb }));
  });
  const group = new THREE.Group();
  const meshes = [...wallTiles.meshes(facadeMaterial(uniforms)), ...roofTiles.meshes(roofMaterial(uniforms))];
  meshes.forEach((m) => { m.castShadow = true; m.receiveShadow = true; group.add(m); });
  return { group, uniforms };
}
