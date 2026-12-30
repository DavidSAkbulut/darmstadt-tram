import { rateTrip } from './sim/trip.js';
import { t } from './i18n.js';

const $ = (id) => document.getElementById(id);
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const clock = (s) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`;

export class Hud {
  constructor() {
    this.toasts = $('toasts');
    this.line = $('line-stops');
  }

  showTrip(trip, isFree = false) {
    document.body.classList.toggle('is-free', isFree);
    if (isFree) { this.line.replaceChildren(); return; }
    const last = trip.stops.at(-1).target; const first = trip.stops[0].target;
    this.line.classList.toggle('is-long', trip.stops.length > 5);
    // Uzun hatta yalnız başın, sonun ve ortadaki durağın adı yazılır; ötekiler üst üste binerdi
    const end = trip.stops.findIndex((s) => s.name === trip.stops.at(-1).name && s.target > (first + last) / 2);
    const off = (s) => Math.abs(s.target - (first + last) / 2);
    const middle = trip.stops.reduce((best, s, i) => (off(s) < off(trip.stops[best]) ? i : best), 0);
    this.line.replaceChildren(...trip.stops.map((s, i) => {
      const li = document.createElement('li');
      li.classList.toggle('is-main', [0, middle, end].includes(i));
      li.style.left = `${((s.target - first) / (last - first)) * 100}%`;
      const name = document.createElement('span'); name.textContent = i && trip.stops[i - 1].name === s.name ? '' : s.name;
      li.append(name);
      return li;
    }));
  }

  // Sonderfahrt: önümüzdeki makasın yönleri
  showSwitch(ahead) {
    const box = $('switch');
    box.hidden = !ahead || ahead.options.length < 2;
    if (box.hidden) return;
    text($('switch-distance'), `${Math.max(0, Math.round(ahead.distance / 5) * 5)} m`);
    box.querySelectorAll('button').forEach((b) => {
      const option = ahead.options.find((o) => o.side === b.dataset.side);
      b.hidden = !option;
      if (!option) return;
      text(b.querySelector('span'), option.to);
      b.setAttribute('aria-label', `${t(option.side)}: ${option.to}`);
      b.setAttribute('aria-pressed', String(ahead.side === option.side));
    });
  }

  update(s) {
    this.showSwitch(s.switch);
    text($('speed'), String(Math.round(s.kmh)));
    text($('limit'), String(s.limit));
    document.body.classList.toggle('is-over', s.kmh > s.limit + 3);
    text($('next-name'), s.next);
    text($('next-distance'), s.distance > 1 ? `${Math.round(s.distance)} m` : `${s.distance.toFixed(1).replace('-0.0', '0.0')} m`);
    const isOnTime = Math.abs(s.delta) < 30;
    text($('delta'), isOnTime ? t('onTime') : `${clock(s.delta)} ${t(s.delta > 0 ? 'late' : 'early')}`);
    $('delta').dataset.state = isOnTime ? 'ok' : s.delta > 0 ? 'late' : 'early';
    text($('load'), s.waiting > 0 && s.doorsOpen ? `${t('wait')} · ${s.waiting}` : `${s.passengers} ${t('passengers')}`);
    const l = s.emergency ? -1 : s.lever;
    $('lever-knob').style.transform = `translateY(${-l * 50}%)`;
    $('lever').setAttribute('aria-valuenow', String(Math.round(l * 100)));
    text($('lever-label'), s.isSlipping ? t('slipping') : s.emergency ? t('emergency') : Math.abs(l) < 0.05 ? t('coast') : `${t(l > 0 ? 'power' : 'brake')} ${Math.round(Math.abs(l) * 100)}`);
    $('lever').dataset.state = s.emergency ? 'emergency' : l > 0.05 ? 'power' : l < -0.05 ? 'brake' : 'coast';
    $('tram-dot').style.left = `${s.at * 100}%`;
    [...this.line.children].forEach((li, i) => { li.dataset.state = s.progress[i].missed ? 'missed' : s.progress[i].served ? 'served' : 'ahead'; });
    const change = $('change');
    change.hidden = !s.change;
    if (s.change) { text($('change-limit'), String(s.change.limit)); text($('change-distance'), `${Math.round(s.change.distance / 10) * 10} m`); }
    const signal = $('signal');
    signal.hidden = !s.signal;
    if (s.signal) { signal.dataset.aspect = s.signal.aspect; text($('signal-distance'), `${Math.max(0, Math.round(s.signal.distance / 5) * 5)} m`); }
    const tram = $('tram-ahead');
    tram.hidden = !s.tram;
    if (s.tram) { tram.dataset.close = String(s.tram.isClose); text($('tram-distance'), `${Math.max(0, Math.round(s.tram.distance / 5) * 5)} m`); }
    $('cat-ahead').hidden = !s.cat;
    if (s.cat) text($('cat-distance'), `${Math.max(0, Math.round(s.cat.distance / 5) * 5)} m`);
    $('btn-doors').setAttribute('aria-pressed', String(s.doorsOpen));
    $('btn-lights').setAttribute('aria-pressed', String(s.headlights));
    $('btn-wiper').setAttribute('aria-pressed', String(s.wiper));
  }

  toast(message, kind = 'info') {
    const same = [...this.toasts.children].find((x) => x.textContent === message);
    same?.remove();
    const el = document.createElement('p');
    el.textContent = message; el.dataset.kind = kind;
    this.toasts.append(el);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => el.remove(), kind === 'hint' ? 9000 : 4500);
  }

  penaltyRow(name, points) {
    const row = document.createElement('li');
    const label = document.createElement('span'); label.textContent = t(name);
    const num = document.createElement('b'); num.textContent = `−${points}`;
    row.append(label, document.createElement('span'), num);
    return row;
  }

  result(trip) {
    const r = rateTrip(trip);
    $('result-total').textContent = String(r.total);
    $('result-stars').textContent = '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars);
    $('result-stars').setAttribute('aria-label', `${r.stars}/5`);
    const max = { precision: 25, punctual: 25, speed: 20, comfort: 15, signals: 15 };
    $('result-parts').replaceChildren(...Object.entries(r.parts).map(([k, v]) => {
      const row = document.createElement('li');
      const label = document.createElement('span'); label.textContent = t(k);
      const meter = document.createElement('meter'); Object.assign(meter, { min: 0, max: max[k], value: v });
      const num = document.createElement('b'); num.textContent = `${Math.round(v)} / ${max[k]}`;
      row.append(label, meter, num);
      return row;
    }), ...Object.entries(r.penalties).filter(([, points]) => points > 0).map(([k, points]) => this.penaltyRow(k, points)));
    return r;
  }
}
