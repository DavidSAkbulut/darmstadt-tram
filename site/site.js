import { TEXT } from './text.js';
import { startWinter } from './winter.js';

const LANGS = ['de', 'en', 'tr'];
const all = (selector) => [...document.querySelectorAll(selector)];
const saved = () => { try { return localStorage.getItem('lang'); } catch { return null; } };
const save = (lang) => { try { localStorage.setItem('lang', lang); } catch { /* özel pencerede depolama kapalı olabilir */ } };

const texts = all('[data-i]').map((el) => ({ el, key: el.dataset.i, de: el.textContent }));
const attributes = [
  ...all('[data-label]').map((el) => ({ el, name: 'aria-label', key: el.dataset.label })),
  ...all('[data-alt]').map((el) => ({ el, name: 'alt', key: el.dataset.alt })),
].map((item) => ({ ...item, de: item.el.getAttribute(item.name) }));
const numbers = all('[data-num]').map((el) => ({ el, de: el.textContent }));
const germanTitle = document.title;

// Fragman sayfanın dilinde gösterilir; YouTube'a tıklanmadan bağlanılmaz
const filmFrame = document.querySelector('#film-frame');
const poster = filmFrame.firstElementChild;
function showPoster(lang) {
  poster.href = document.querySelector(`[data-film="${lang}"]`).href;
  poster.querySelector('img').src = `site/img/film_${lang}.webp`;
  filmFrame.replaceChildren(poster);
}
poster.addEventListener('click', (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return; // yeni sekmede açmak isteyen YouTube'a gider
  event.preventDefault();
  const player = document.createElement('iframe');
  player.src = `https://www.youtube-nocookie.com/embed/${poster.href.split('/').at(-1)}?autoplay=1&rel=0`;
  player.title = poster.textContent;
  player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  filmFrame.replaceChildren(player);
  player.focus();
});

function setLanguage(lang) {
  showPoster(lang);
  const dict = TEXT[lang] ?? {};
  texts.forEach(({ el, key, de }) => { el.textContent = dict[key] ?? de; });
  attributes.forEach(({ el, name, key, de }) => el.setAttribute(name, dict[key] ?? de));
  numbers.forEach(({ el, de }) => { el.textContent = lang === 'en' ? de.replace(',', '.') : de; });
  document.title = dict.title ?? germanTitle;
  document.documentElement.lang = lang;
  all('.langs [data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
}

// Resim yüklenene kadar eski kare kalır; hızlı tıklamada yalnız son seçim uygulanır.
function swap(img, src) {
  const next = new Image();
  img.dataset.want = src;
  next.onload = () => { if (img.dataset.want === src) img.src = src; };
  next.src = src;
}

const picker = document.querySelector('.picker');
const showScene = () => {
  const data = new FormData(picker);
  swap(document.querySelector('#hero-img'), `site/img/${data.get('t')}-${data.get('w')}.webp`);
};
picker.addEventListener('change', showScene);

const steps = all('[data-step]');
steps.forEach((button) => button.addEventListener('click', () => {
  steps.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  swap(document.querySelector('#step-img'), `site/img/step${button.dataset.step}.webp`);
}));

all('.langs [data-lang]').forEach((b) => b.addEventListener('click', () => { save(b.dataset.lang); setLanguage(b.dataset.lang); }));
const wanted = new URLSearchParams(location.search).get('lang') ?? saved();
if (LANGS.includes(wanted)) setLanguage(wanted);
const initial = new FormData(picker);
if (initial.get('t') !== 'blue' || initial.get('w') !== 'rain') showScene();
startWinter((isOn) => { const dict = TEXT[document.documentElement.lang] ?? {}; return isOn ? dict.bellsOn ?? 'Glocken an' : dict.bellsOff ?? 'Glocken aus'; });
