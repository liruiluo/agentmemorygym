'use strict';

// The paper, tables, trace and direct film link all work without this file.
const one = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const bar = one('.topbar');
const menu = one('#menu');
const headings = all('#nav a').map(link => [link, one(link.hash)]);

function setMenu(open) {
  bar.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}
menu.hidden = false;
menu.addEventListener('click', () => setMenu(!bar.classList.contains('open')));
document.addEventListener('click', ev => {
  if (!menu.contains(ev.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && bar.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
bar.addEventListener('focusout', event => {
  if (!bar.contains(event.relatedTarget)) setMenu(false);
});
function locateSection() {
  bar.classList.toggle('scrolled', scrollY > 22);
  let active;
  for (const [link, section] of headings) {
    if (section.getBoundingClientRect().top < innerHeight * 0.36) active = link;
  }
  for (const [link] of headings) {
    if (link === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll', locateSection, {passive:true});
window.addEventListener('resize', locateSection);
locateSection();

// The first frame also serves data saver, motion-sensitive and non-autoplay users.
const portrait = one('#portrait');
const motion = one('#motion');
const progress = motion.querySelector('circle');
const modal = one('#player');
const film = one('#film');
const watch = one('#watch');
const hero = one('#top');
let wanted = !motionQuery.matches && !navigator.connection?.saveData;
let visible = hero.getBoundingClientRect().bottom > 0;
let broken = false;
let attempted = 0;
function syncPlayback() {
  const mayPlay = wanted && visible && !document.hidden && !modal.open && !broken;
  const attempt = ++attempted;
  if (!mayPlay) {
    portrait.pause();
    return;
  }
  portrait.muted = true;
  if (!portrait.hasAttribute('src')) portrait.src = portrait.dataset.src;
  portrait.play().catch(() => {
    if (attempt === attempted) {
      wanted = false;
      reflectPlay();
    }
  });
}
function reflectPlay() {
  const playing = !portrait.paused && !broken;
  motion.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' background animation');
  motion.querySelector('.motion-icon use').setAttribute('href', playing ? '#pause' : '#play');
  if (playing) animateDust();
  else stopDust();
}
motion.addEventListener('click', () => {
  wanted = portrait.paused;
  syncPlayback();
});
portrait.addEventListener('error', () => {
  broken = true;
  motion.hidden = true;
  portrait.removeAttribute('src');
  portrait.load();
  stopDust();
});
portrait.addEventListener('playing', reflectPlay);
portrait.addEventListener('pause', reflectPlay);
portrait.addEventListener('timeupdate', () => {
  if (portrait.duration) progress.style.strokeDashoffset = 100 * (1 - portrait.currentTime / portrait.duration);
});
document.addEventListener('visibilitychange', syncPlayback);
motionQuery.addEventListener('change', () => {
  wanted = !motionQuery.matches && !navigator.connection?.saveData;
  syncPlayback();
});
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    if (visible === entry.isIntersecting) return;
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(hero);
}

// A sparse foreground field shifts independently from the rendered 3D portrait.
const canvas = one('#dust');
const ctx = canvas.getContext('2d');
const motes = Array.from({length:205}, () => [Math.random(), Math.random(), Math.random(), Math.random()*6.283]);
let frame, lastTime = 0;
let aimX = 0, aimY = 0, driftX = 0, driftY = 0;
function fitDust() {
  canvas.width = Math.round(hero.clientWidth * Math.min(devicePixelRatio, 1.5));
  canvas.height = Math.round(hero.clientHeight * Math.min(devicePixelRatio, 1.5));
}
function stopDust() {
  cancelAnimationFrame(frame);
  frame = null;
  ctx?.clearRect(0,0,canvas.width,canvas.height);
}
function animateDust() {
  if (!ctx || frame || innerWidth < 760 || motionQuery.matches) return;
  fitDust();
  function tick(t) {
    frame = requestAnimationFrame(tick);
    if (t - lastTime < 33) return;
    lastTime = t;
    driftX += (aimX - driftX) * .065;
    driftY += (aimY - driftY) * .065;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0,0,w,h);
    for (const [u,v,z,a] of motes) {
      const x = (u + .018 * Math.sin(t*.0003 + a)) * w + driftX * 85*z;
      const y = (v + .035 * Math.cos(t*.00024 + a)) * h + driftY * 68*z;
      ctx.fillStyle = a < .85 ? '#f9ce9c' : '#c4dcff';
      ctx.globalAlpha = (.23+.16*Math.sin(t*.001+a)) * (.2+.8*u) * z;
      ctx.beginPath();
      ctx.arc(x,y,.45+1.55*z*z,0,Math.PI*2);
      ctx.fill();
    }
  }
  frame = requestAnimationFrame(tick);
}
window.addEventListener('resize', () => {
  stopDust();
  if (!portrait.paused) animateDust();
});
hero.addEventListener('pointermove', e => {
  aimX = e.clientX/innerWidth - .5;
  aimY = e.clientY/innerHeight - .5;
});
hero.addEventListener('pointerleave', () => {aimX = aimY = 0;});
motion.hidden = false;
syncPlayback();

// The standard MP4 link remains usable when scripting or streaming is unavailable.
if (typeof modal.showModal === 'function') {
  const subtitles = one('#film-language');
  const quality = one('#film-quality');
  const stream = 'assets/film/';
  const mime = 'video/mp4; codecs="avc1.640032, mp4a.40.2"';
  const nativeHLS = !!film.canPlayType('application/vnd.apple.mpegurl');
  const mse = !!window.MediaSource?.isTypeSupported(mime);
  const connection = navigator.connection;
  const slow = connection?.saveData || /2g|3g/.test(connection?.effectiveType) ||
    (connection?.downlink > 0 && connection.downlink < 7);
  quality.hidden = !(nativeHLS || mse);
  quality.value = quality.hidden || slow || innerWidth < 740 ? 'sd' : 'hd';
  subtitles.value = /^zh/i.test(navigator.language) ? 'zh' : 'en';
  function showLanguage() {
    for (const track of film.textTracks) {
      track.mode = track.language === subtitles.value ? 'showing' : 'disabled';
    }
  }
  subtitles.addEventListener('change', showLanguage);
  film.textTracks.addEventListener('change', () => {
    if (!modal.open) return;
    const selected = [...film.textTracks].find(t => t.mode === 'showing');
    subtitles.value = selected?.language || 'off';
  });
  let session, url, position = 0;
  function stopFilm() {
    session?.abort();
    film.pause();
    film.removeAttribute('src');
    film.load();
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  // The HD rendition has a fixed local playlist of two-second fMP4 fragments.
  // Start near the playhead on seeks and stop network traffic when the dialog closes.
  async function loadSegments(media, signal, start) {
    const buffer = media.addSourceBuffer(mime);
    async function append(name) {
      const r = await fetch(stream + name + '?v=narrated', {signal});
      if (!r.ok) throw new Error('Missing film segment');
      const bytes = await r.arrayBuffer();
      if (signal.aborted) return;
      await new Promise((resolve,reject) => {
        const done = () => {
          buffer.removeEventListener('error', reject);
          resolve();
        };
        buffer.addEventListener('updateend',done,{once:true});
        buffer.addEventListener('error',reject,{once:true});
        buffer.appendBuffer(bytes);
      });
    }
    await append('init.mp4');
    if (signal.aborted) return;
    // The audio track has a 62 ms initial presentation offset in the MP4.
    buffer.timestampOffset = -0.062;
    media.duration = 48.022;
    if (start) film.currentTime = start;
    const pending = new Set(Array.from({length:24},(_,i) => i));
    while (pending.size && !signal.aborted) {
      const target = Math.min(23, Math.floor(film.currentTime / 2));
      const i = [...pending].find(i => i >= target) ?? pending.values().next().value;
      await append(String(i).padStart(2,'0') + '.m4s');
      pending.delete(i);
    }
    if (!signal.aborted && media.readyState === 'open') media.endOfStream();
  }
  function openFilm(start, play) {
    stopFilm();
    session = new AbortController();
    const {signal} = session;
    const hd = quality.value === 'hd';
    const fallback = () => {
      if (signal.aborted || !hd) return;
      const t = film.currentTime || start;
      quality.value = 'sd';
      openFilm(t, play);
    };
    film.poster = 'assets/film-poster.webp';
    if (hd) film.addEventListener('error', fallback, {once:true,signal});
    if (hd && mse && !nativeHLS) {
      const media = new MediaSource();
      media.addEventListener('sourceopen', () => {
        loadSegments(media, signal, start).catch(fallback);
      }, {once:true,signal});
      url = URL.createObjectURL(media);
      film.src = url;
    } else {
      film.src = hd ? stream + 'continuation.m3u8?v=narrated' : watch.href + '?v=narrated';
      if (start) film.addEventListener('loadedmetadata', () => {
        film.currentTime = start;
      },{once:true,signal});
    }
    showLanguage();
    if (play) film.play().catch(() => {}); // Native controls handle blocked playback.
    else film.preload = 'auto';
  }
  quality.addEventListener('change', () => openFilm(film.currentTime,!film.paused));
  watch.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    modal.showModal();
    syncPlayback();
    openFilm(position, true);
  });
  one('#close-film').addEventListener('click', () => modal.close());
  modal.addEventListener('click', event => {
    if (event.target === modal) modal.close();
  });
  modal.addEventListener('close', () => {
    position = film.ended ? 0 : film.currentTime;
    stopFilm();
    syncPlayback();
    watch.focus({preventScroll:true});
  });
}

const caseButtons = all('[data-case]');
const panels = all('.case-panel');
function chooseCase(id) {
  caseButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.case === id)));
  panels.forEach(panel => {
    panel.hidden = panel.id !== id;
    panel.classList.toggle('selected', !panel.hidden);
  });
}
caseButtons.forEach(button => button.addEventListener('click', () => chooseCase(button.dataset.case)));
one('.case-nav').hidden = false;
function honorAnchor() {
  if (location.hash === "#memory") one("#memory").open = true;
  const panel = panels.find(p => '#' + p.id === location.hash);
  if (panel) {
    chooseCase(panel.id);
    one('#case').scrollIntoView({behavior:'instant'});
  }
}
chooseCase('case-write');
window.addEventListener('hashchange', honorAnchor);
honorAnchor();

const env = one('#environment');
const rows = all('#evidence .bar-row');
const comparisons = [
  'CompactionRL scores slightly higher than CAMG-RL on shopping tasks.',
  'CAMG-RL and AgeMem tie on repository repairs.',
  'CAMG-RL has the highest success rate on research questions.',
  'The largest gain over CompactionRL is in iterative machine learning experiments.',
  one('#chart-caption').textContent
];
function chooseDomain() {
  const col = Number(env.value);
  for (const row of rows) {
    const v = JSON.parse(row.dataset.scores)[col];
    row.querySelector('.bar-track span').style.width = v + '%';
    row.querySelector('strong').textContent = v.toFixed(1) + '%';
  }
  one('#chart-caption').textContent = comparisons[col];
}
one('.filter').hidden = false;
env.addEventListener('change', chooseDomain);
chooseDomain();

const modes = all('[data-mode]');
const chart = one('.deltas');
const deltas = all('.delta-row').map(row => [row.querySelector('strong'), row.querySelector('strong').textContent]);
function intervention(mode) {
  modes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
  all('[data-note]').forEach(note => {note.hidden = note.dataset.note !== mode;});
  chart.dataset.view = mode;
  chart.querySelector('.legend span').textContent = mode === 'intact' ? 'Intact baseline' : 'Empty';
  all('.blank .sr').forEach(text => {text.textContent = mode === 'intact' ? 'Intact ' : 'Empty ';});
  for (const [label, score] of deltas) label.textContent = mode === 'intact' ? '0.0' : score;
}
one('.switch').hidden = false;
modes.forEach(button => button.addEventListener('click', () => intervention(button.dataset.mode)));
intervention('blank');
const copy = document.getElementById('copy-citation');
copy.hidden = false;
copy.addEventListener('click', async () => {
  const status = document.getElementById('copy-status');
  const content = document.getElementById('citation-text').textContent;
  try {
    if (!navigator.clipboard) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(content);
    status.textContent = 'BibTeX copied.';
  } catch (_) {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('citation-text'));
    const selection = window.getSelection();
    selection.removeAllRanges(); selection.addRange(range);
    status.textContent = 'Text selected. Use your system’s Copy command.';
  }
});

// A common policy connects to the four example tasks. Draw only while the
// figure is on screen. Nothing in this drawing encodes a numerical result.
function drawPolicyMap() {
  const paths = one('#paths');
  const pen = paths.getContext('2d');
  if (!pen) return;
  const labels = all('.domain-list h4');
  const mobile = matchMedia('(max-width:759px)');
  let width, height, center, radius, targets, request, start;
  function paint(time) {
    pen.clearRect(0, 0, width, height);
    const tau = Math.PI*2;
    const x = center, y = height/2;
    const progress = Math.min(1, time/4400);
    const phase = 1 - (1-progress)**2;
    if (!mobile.matches) {
      for (const [j, goal] of targets.entries()) {
        const sx = x + radius * .86, sy = y + (j - 1.5) * radius * .23;
        for (let i = 0; i < 15; i++) {
          const v = i/14;
          const wave = Math.sin(v*tau + phase*tau);
          const y1 = sy+wave*31, y2 = goal+wave*8;
          const x1 = sx+(width-sx)*.45, x2 = sx+(width-sx)*.39;
          pen.beginPath();
          pen.moveTo(sx, sy);
          pen.bezierCurveTo(x1,y1,x2,y2,width-6,goal);
          pen.strokeStyle='rgba(43,102,228,.115)';
          pen.lineWidth=.8;
          pen.stroke();
          if (i===7 && progress<1) {
            const p = (phase*2+j*.2)%1, q = 1-p;
            const xx = q**3*sx + 3*q*q*p*x1 + 3*q*p*p*x2 + p**3*(width-6);
            const yy = q**3*sy + 3*q*q*p*y1 + 3*q*p*p*y2 + p**3*goal;
            pen.beginPath();pen.arc(xx,yy,2.6,0,tau);
            pen.fillStyle='#2866ef';pen.fill();
          }
        }
        pen.beginPath();pen.arc(width-6,goal,3.5,0,tau);
        pen.fillStyle='#2866ef';pen.fill();
      }
    }
    for (let i=0;i<70;i++) {
      const a = i*tau/70;
      pen.beginPath();
      for (let k=0;k<=164;k++) {
        const b=k*tau/164;
        const r=radius*(.86+.118*Math.sin(3*b+a+phase*tau)+.095*Math.cos(2*b-2*a+phase*tau)+.032*Math.sin(5*b-3*a));
        pen.lineTo(x+r*Math.cos(b),y+r*Math.sin(b));
      }
      pen.strokeStyle=i%11 ? 'rgba(27,93,227,.25)' : 'rgba(26,98,176,.42)';
      pen.lineWidth=.72;pen.stroke();
    }
  }
  function measure() {
    const rect = paths.getBoundingClientRect();
    width = rect.width; height = rect.height;
    const ratio = Math.min(2, devicePixelRatio);
    paths.width = Math.round(width * ratio);
    paths.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    center = mobile.matches ? width*.5 : width*.325;
    radius = Math.min(height*.43, mobile.matches ? width*.38 : width*.287);
    targets = labels.map(label => {
      const bounds = label.getBoundingClientRect();
      return bounds.top + bounds.height/2 - rect.top;
    });
    paint(4400);
  }
  function run(t) {
    start ??= t;
    paint(t-start);
    if (t-start<4400) request=requestAnimationFrame(run);
  }
  const still = () => {
    cancelAnimationFrame(request);
    paint(4400);
  };
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(paths);
  else window.addEventListener('resize',measure);
  document.fonts.ready.then(measure);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.24 || motionQuery.matches) { still(); return; }
      start = null;
      request = requestAnimationFrame(run);
    }, {threshold:0.24}).observe(paths);
  }
  motionQuery.addEventListener('change', still);
}
drawPolicyMap();

// Reveal each plot once. Its final dimensions and values live in the HTML.
if ('IntersectionObserver' in window && !motionQuery.matches) {
  const plots = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio < .2) continue;
      entry.target.classList.add('chart-intro');
      plots.unobserve(entry.target);
    }
  }, {threshold:.2});
  all('.prior-plot, .main-plot, .external figure').forEach(plot => plots.observe(plot));
}
