import { DICT, TITLES } from './i18n.js';
import { perfFlags } from './perf.js';

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* качество графики: сначала подсказки браузера, потом замер FPS во время заставки */
const conn = navigator.connection || {};
const env = { query: new URLSearchParams(location.search).get('perf'), reduced, saveData: conn.saveData, effectiveType: conn.effectiveType, deviceMemory: navigator.deviceMemory };
let perf = perfFlags(env);
const setPerf = () => { const d = document.documentElement.dataset; d.perf = perf.gfx ? 'lite' : 'full'; d.video = perf.net ? 'tap' : 'auto'; };
setPerf();
const fpsProbe = new Promise(done => {
  if (perf.gfx || env.query || document.hidden) return done();
  let n = 0, t0 = 0;
  const tick = t => { t0 ||= t; n++; t - t0 < 800 ? requestAnimationFrame(tick) : done(n * 1000 / (t - t0)); };
  setTimeout(() => requestAnimationFrame(tick), 200); // первые кадры после загрузки всегда рваные
});

/* языки: русский в разметке, KZ / EN из i18n.js */
const RU = new Map($$('[data-i18n]').map(el => [el, el.innerHTML]));
const store = { get: () => { try { return localStorage.getItem('lang'); } catch { return null; } },
  set: v => { try { localStorage.setItem('lang', v); } catch {} } };

/* заголовки по словам (обёртки для анимации) */
const split = h => {
  const walk = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(' '); return; }
        const w = document.createElement('span'); w.className = 'w';
        const i = document.createElement('span'); i.textContent = part;
        w.append(i); frag.append(w);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1) walk(n);
  });
  walk(h);
};

function setLang(lang) {
  if (!TITLES[lang]) lang = 'ru';
  RU.forEach((ru, el) => {
    el.innerHTML = lang === 'ru' ? ru : (DICT[lang][el.dataset.i18n] ?? ru);
    if (el.classList.contains('split')) split(el);
  });
  document.documentElement.lang = lang;
  document.title = TITLES[lang];
  $$('.lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  store.set(lang);
  ScrollTrigger.refresh();
}
const startLang = store.get();
if (startLang && startLang !== 'ru' && TITLES[startLang]) setLang(startLang);
else $$('.split').forEach(split);
$$('.lang button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));

/* плавная прокрутка */
const lenis = reduced ? null : new Lenis({ lerp: 0.1 });
if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const el = $(a.getAttribute('href')); if (!el) return;
  e.preventDefault();
  const top = el.id === 'top' ? 0 : el; // «Даниил» и «Наверх» — строго в 0, а не к краю блока
  lenis ? lenis.scrollTo(top, { duration: 1.6, force: true }) : top === 0 ? scrollTo(0, 0) : el.scrollIntoView();
}));

/* ролики играют только когда видны; при медленной сети или слабом телефоне — только по нажатию */
const vo = new IntersectionObserver(es => es.forEach(e => {
  const v = e.target;
  if (e.isIntersecting && !perf.net) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause();
}), { threshold: 0.15 });
$$('.reel').forEach(r => {
  const v = $('video', r);
  vo.observe(v);
  v.addEventListener('play', () => r.classList.add('playing'));
  v.addEventListener('pause', () => r.classList.remove('playing'));
  r.addEventListener('click', () => { if (!perf.net) return; if (v.paused) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause(); });
});

/* загрузка: счётчик-барабан → экран откидывается назад → имя собирается из объёмных букв */
const count = { v: 0 }, odo = $$('.odo i');
odo.forEach(i => { i.innerHTML = [...'01234567890'].join('<br>'); });
// разряд p крутится, только когда младшие разряды проходят 9 → 0, как у механического счётчика
const digit = p => Math.floor(count.v / p) % 10 + Math.max(0, (count.v % p) - (p - 1));
const title = $('.hero__title'), nameEl = $('[data-i18n="hero.name"]', title), nameText = nameEl.textContent;
gsap.set('.loader', { transformPerspective: 1400, transformOrigin: '50% 0%' });
// объёмные буквы: 9 слоёв в 3D; в лёгком режиме (iPhone в энергосбережении = 30 кадров) — 3 слоя; «меньше движения» — без полёта
function playIntro() {
const layers = perf.gfx ? [0, 2, 6] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
const chs = reduced ? [] : [...nameText].map(c => {
  const s = document.createElement('span'); s.className = 'ch';
  layers.forEach(k => { const b = document.createElement('b'); b.textContent = c; b.style.setProperty('--k', k); s.append(b); });
  return s;
});
if (chs.length) { nameEl.replaceChildren(...chs); title.setAttribute('aria-label', nameText); }
// перспектива задаётся заранее: внутри .from() GSAP анимировал бы её саму и буквы искажались.
gsap.set(chs, { transformPerspective: 700 });
const intro = gsap.timeline({ paused: true })
  .to('.loader', { rotationX: -90, duration: 0.9, ease: 'expo.in' })
  .addLabel('letters', '-=.35')
  .from(chs, { z: -1600, rotationX: () => gsap.utils.random(-90, 90), rotationY: () => gsap.utils.random(-200, 200), duration: 1.5, stagger: 0.06, ease: 'power3.out' }, 'letters')
  .to('.hero .reveal', { opacity: 1, y: 0, duration: 1, stagger: 0.1, ease: 'power3.out' }, '-=1.1')
  .from('.nav', { y: -30, opacity: 0, duration: 0.8 }, '<')
  .set('.loader', { display: 'none' }, 0.9)
  // слои больше не нужны: обратно обычный текст (если язык уже сменили, буквы уже заменены — не трогаем)
  .call(() => { if (chs[0]?.isConnected) { nameEl.textContent = nameText; title.removeAttribute('aria-label'); } });
// проявление — на слоях, не на букве: opacity на .ch сплющила бы 3D, и тёмные слои легли бы поверх лица
chs.forEach((c, i) => intro.from(c.children, { opacity: 0, duration: 0.5, ease: 'none' }, `letters+=${i * 0.06}`));
intro.play();
}
gsap.to(count, {
  v: 100, duration: reduced ? 0.2 : 1.1, ease: 'power2.inOut',
  onUpdate() { [100, 10, 1].forEach((p, k) => { odo[k].style.transform = `translateY(${-digit(p)}em)`; }); gsap.set('.loader__bar i', { scaleX: count.v / 100 }); },
  async onComplete() {
    const fps = await fpsProbe;
    if (fps) { perf = perfFlags({ ...env, fps }); setPerf(); }
    await document.fonts.ready; playIntro(); lenis?.start(); ScrollTrigger.refresh();
  },
});

/* горизонтальная лента работ (компьютер) — создаётся первой, остальные триггеры ниже неё */
const mm = gsap.matchMedia();
mm.add('(min-width: 901px)', () => {
  const tr = $('.works__track');
  const dist = () => tr.scrollWidth - innerWidth;
  const tw = gsap.to(tr, { x: () => -dist(), ease: 'none' });
  ScrollTrigger.create({
    trigger: '.works', pin: '.works__pin', animation: tw, scrub: 1, start: 'top top', refreshPriority: 1,
    end: () => '+=' + dist(), invalidateOnRefresh: true,
    onUpdate: s => gsap.set('.works__progress i', { scaleX: s.progress }),
  });
  $$('.case').forEach(c => gsap.from($('.case__media', c), {
    rotateY: -25, scale: 0.85, opacity: 0.3, ease: 'none',
    scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left right', end: 'center center', scrub: true },
  }));
});

/* появление при прокрутке */
$$('.split').forEach(h => gsap.from($$('.w > span', h), {
  yPercent: 115, duration: 1.1, stagger: 0.06, ease: 'expo.out',
  scrollTrigger: { trigger: h, start: 'top 88%' },
}));
ScrollTrigger.batch('main .reveal:not(.hero .reveal)', {
  start: 'top 90%', onEnter: els => gsap.to(els, { opacity: 1, y: 0, duration: 1, stagger: 0.08, ease: 'power3.out' }),
});
const rise = (sel, trigger, y = 50) => gsap.from(sel, { y, opacity: 0, duration: 1, stagger: 0.09, ease: 'expo.out', scrollTrigger: { trigger, start: 'top 88%' } });
rise('.services .card', '.services__grid', 80);
rise('.steps li', '.steps');
rise('.review', '.reviews__grid');
// в ленте-свайпере (телефон) ролики не сдвигаем по одному: их сдвиг вниз растягивал ленту и она ездила вверх-вниз
mm.add('(min-width: 961px)', () => { rise('.reel', '.videos__row', 100); });
mm.add('(max-width: 960px)', () => { rise('.videos__row', '.videos__row', 60); });
rise('.social', '.socials');

/* имя уезжает при прокрутке */
gsap.to('.hero__title', { yPercent: 30, opacity: 0.15, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

/* бегущая строка: скорость и направление от прокрутки */
const track = $('.marquee__track');
let mx = 0, dir = 1, marqueeSeen = true;
new IntersectionObserver(([e]) => { marqueeSeen = e.isIntersecting; }).observe(track.parentElement); // за экраном не крутим: батарея
gsap.ticker.add((_, dt) => {
  if (!marqueeSeen) return;
  const v = lenis ? lenis.velocity : 0;
  if (v) dir = Math.sign(v);
  mx -= (0.04 + Math.min(Math.abs(v) * 0.02, 0.6)) * dir * dt;
  const w = track.scrollWidth / 2;
  if (mx <= -w) mx += w; if (mx > 0) mx -= w;
  track.style.transform = `translate3d(${mx}px,0,0)`;
});

/* экраны в макетах: листаются сами, пока видны */
$$('.case[data-shots]').forEach(c => {
  const [lap, ph] = $$('.screen', c);
  const imgs = c.dataset.shots.split(',').map((n, i) => {
    const im = new Image(); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.src = `img/works/${n}.webp`;
    if (!i) im.className = 'on'; lap.append(im); return im;
  });
  const p = new Image(); p.loading = 'lazy'; p.decoding = 'async'; p.alt = ''; p.src = `img/works/${c.dataset.phone}.webp`; p.className = 'on'; ph.append(p);
  if (imgs.length < 2 || reduced) return;
  let i = 0, timer;
  new IntersectionObserver(([e]) => {
    clearInterval(timer);
    if (e.isIntersecting && !perf.gfx) timer = setInterval(() => { imgs[i].classList.remove('on'); i = (i + 1) % imgs.length; imgs[i].classList.add('on'); }, 2600);
  }).observe(c);
});

/* счётчики */
$$('.stats dd').forEach(d => {
  const o = { v: 0 }, to = +d.dataset.to, plus = d.hasAttribute('data-plus') ? '+' : '';
  gsap.to(o, { v: to, duration: 1.8, ease: 'power2.out', scrollTrigger: { trigger: d, start: 'top 90%' },
    onUpdate: () => { d.textContent = Math.round(o.v) + plus; } });
});

/* наклон карточек и магнитные кнопки — только мышь */
if (fine && !reduced) {
  $$('.tilt').forEach(el => {
    const rx = gsap.quickTo(el, 'rotateX', { duration: 0.6, ease: 'power3' });
    const ry = gsap.quickTo(el, 'rotateY', { duration: 0.6, ease: 'power3' });
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      rx((0.5 - y) * 10); ry((x - 0.5) * 12);
      el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%');
    });
    el.addEventListener('pointerleave', () => { rx(0); ry(0); });
  });
  $$('.magnetic').forEach(b => {
    const x = gsap.quickTo(b, 'x', { duration: 0.5, ease: 'power3' }), y = gsap.quickTo(b, 'y', { duration: 0.5, ease: 'power3' });
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); x((e.clientX - r.left - r.width / 2) * 0.35); y((e.clientY - r.top - r.height / 2) * 0.35); });
    b.addEventListener('pointerleave', () => { x(0); y(0); });
  });
}

/* телефон: кнопка Telegram видна после первого экрана и прячется у блока «Контакты» (CSS скрывает её на компьютере) */
const fab = $('.fab'), hero = $('.hero'), seen = new Map();
const fo = new IntersectionObserver(es => {
  es.forEach(e => seen.set(e.target, e.isIntersecting));
  fab.classList.toggle('on', seen.get(hero) === false && !seen.get($('#contact')));
});
fo.observe(hero); fo.observe($('#contact'));

ScrollTrigger.sort(); // пересчёт по refreshPriority: сначала закреплённая лента
