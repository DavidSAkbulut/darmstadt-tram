// Duraktaki insanlar: bekler, kapıya yanaşır, biner; inenler kapıdan çıkıp uzaklaşır.
// Konumlar hat üzerindedir: along = hat boyunca metre, off = raydan sağa uzaklık. Durum değişmezdir.
const WALK = 1.35;
const EDGE = 1.75; // peronda kapıya en yakın sıra
const INSIDE = 0.55;
const LOOKS = 8;
const HURRY = 1.9; // kapı kapanırken binenin hız çarpanı
const FORGET = 150; // metre; tramvay bu kadar uzaklaşınca kalanlar sahneden çıkar

export const emptyCrowd = () => ({ stop: -1, waiting: 0, leaving: 0, next: 0, people: [] });

const lookOf = (id) => (id * 3) % LOOKS; // art arda gelenler birbirine benzemesin
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Binemeyen, tramvay gidince de peronda kalır.
const remain = (p) => (p.mode === 'leave' ? p : { ...p, mode: 'stay', goals: [], moving: false });

// Peronda kalan kapıların sırası; hiçbiri sığmıyorsa hepsi
function usable(doors, stop) {
  const all = doors.map((_, i) => i);
  const on = all.filter((i) => doors[i] >= stop.from + 0.5 && doors[i] <= stop.to);
  return on.length ? on : all;
}

function arrive(crowd, index, stop, random) {
  const count = stop.waiting;
  const people = Array.from({ length: count }, (_, i) => ({
    id: crowd.next + i, look: lookOf(crowd.next + i), mode: 'wait', gait: 0, moving: false, turn: (random() - 0.5) * 1.8,
    along: stop.target - 2 - random() * Math.min(28, stop.target - stop.from - 3), off: 1.95 + (stop.gap ?? 0) + random() * 0.75, goals: [],
  }));
  return { ...crowd, stop: index, waiting: count, leaving: 0, next: crowd.next + count, people: [...crowd.people.map(remain), ...people] };
}

// Bekleyenler en yakın kapının iki yanında sıraya girer; ortası inenlere kalır.
function queue(people, doors, stop) {
  const open = usable(doors, stop);
  const taken = doors.map(() => 0);
  return people.map((p) => {
    if (p.mode !== 'wait') return p;
    const cost = (d, i) => Math.abs(d - p.along) + taken[i] * 0.7;
    const best = open.reduce((a, i) => (cost(doors[i], i) < cost(doors[a], a) ? i : a), open[0]);
    const slot = taken[best]++;
    const side = slot % 2 ? 1 : -1;
    return { ...p, mode: 'queue', door: best, goals: [[doors[best] + side * (0.75 + (slot % 4 > 1 ? 0.45 : 0)), EDGE + Math.floor(slot / 2) * 0.42]] };
  });
}

function board(people, count, doors) {
  const inLine = people.filter((p) => p.mode === 'queue').sort((a, b) => Math.hypot(a.goals[0]?.[0] - a.along || 0, a.off - EDGE) - Math.hypot(b.goals[0]?.[0] - b.along || 0, b.off - EDGE));
  const chosen = new Set(inLine.slice(0, count).map((p) => p.id));
  return people.map((p) => (chosen.has(p.id) ? { ...p, mode: 'board', goals: [[doors[p.door], EDGE - 0.15], [doors[p.door], INSIDE]] } : p));
}

function alight(crowd, count, doors, stop, random) {
  const open = usable(doors, stop);
  const out = Array.from({ length: count }, (_, i) => {
    const door = doors[open[Math.floor(random() * open.length)]];
    const way = random() < 0.5 ? -1 : 1;
    const lane = 2.35 + (stop.gap ?? 0) + random() * 0.5; // peron şeridin ötesindeyse oraya geçilir
    const end = clamp(door + way * (9 + random() * 16), stop.from + 0.5, stop.to - 0.3);
    return { id: crowd.next + i, look: lookOf(crowd.next + i), mode: 'leave', gait: random(), moving: true, turn: 0, along: door, off: INSIDE, goals: [[door, 1.7], [door + way * 1.1, lane], [end, lane]] };
  });
  return { ...crowd, next: crowd.next + count, people: [...crowd.people, ...out] };
}

function walk(p, dt, isClosing) {
  if (!p.goals.length) return { ...p, moving: false };
  const [[a, o], ...rest] = p.goals;
  const [da, dof] = [a - p.along, o - p.off];
  const d = Math.hypot(da, dof);
  const step = WALK * (0.9 + (p.id % 5) * 0.06) * (isClosing && p.mode === 'board' ? HURRY : 1) * dt;
  if (d <= step) return { ...p, along: a, off: o, goals: rest, moving: rest.length > 0, gait: p.gait + d };
  return { ...p, along: p.along + (da / d) * step, off: p.off + (dof / d) * step, gait: p.gait + step, moving: true, da: da / d, dof: dof / d };
}

const isDone = (p, front) => (p.mode === 'stay' ? front - p.along > FORGET : !p.goals.length && (p.mode === 'board' || p.mode === 'leave'));

// stop: {target, from, to, waiting, leaving, served}; doors: kapıların along konumları; isOpen: kapılar açılıyor ya da açık; front: tramvayın önü
export function stepCrowd(crowd, { index, stop, doors, front = 0, isOpen, isClosing = false, dt }, random = Math.random) {
  let next = index !== crowd.stop && stop ? arrive(crowd, index, stop, random) : crowd;
  if (stop && isOpen && stop.served && doors.length) {
    if (next.waiting > 0) next = { ...next, people: queue(next.people, doors, stop) };
    const [on, off] = [next.waiting - stop.waiting, next.leaving - stop.leaving];
    // Sayaç bir anda boşalırsa araç dolmuştur: kalanlar peronda bekler.
    if (on === 1) next = { ...next, people: board(next.people, 1, doors) };
    if (off > 0) next = alight(next, off, doors, stop, random);
    next = { ...next, waiting: stop.waiting, leaving: stop.leaving };
  }
  return { ...next, people: next.people.map((p) => walk(p, dt, isClosing)).filter((p) => !isDone(p, front)) };
}
