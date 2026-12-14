'use strict';

/* =====================================================================
   EDIT YOUR STORY HERE
   ---------------------------------------------------------------------
   Add a section by adding one line to `sections`. Nothing else changes.
     image : photo path (landscape 4:3 looks best)
     song  : audio path (the same path twice keeps it playing)
     text  : optional caption, use \n for a new line
     focus : optional [x, y] 0..1, which part to keep when cropping
   ===================================================================== */
const CONFIG = {
  intro: {
    text: 'Our second birthday together! ❤️\nMay God bless us to stay together forever. I want to see you happy always, and I promise to make you the happiest person for a lifetime.\nThe best thing that has ever happened in my life is YOU! 🥹❤️\nYoure my last 7 minutes and you make me feel special every single day.\nYoure my perfect love, and Ill love you foreverrrrr chellooooooooooo😽🫶🏻!\n\nHappiest Birthday my darling! ❤️🎂',
    song: 'assets/audio/background.mp3'
  },
  sections: [
    { image: 'assets/images/image1.jpg', song: 'assets/audio/song1.mp3', text: 'where it\nall began😽' },
    { image: 'assets/images/image2.jpg', song: 'assets/audio/song2.mp3', text: 'Your smile,\nMy sunshine☀️' },
    { image: 'assets/images/image3.jpg', song: 'assets/audio/song3.mp3', text: 'You are my\nBlessing🫂' },
    { image: 'assets/images/image4.jpg', song: 'assets/audio/song4.mp3', text: 'Your Happiness\nMy prayer🤲🏻' },
     { image: 'assets/images/image5.jpg', song: 'assets/audio/song5.mp3', text: 'Lifetime\nisnt enough🧚🏼‍♀️' },
     { image: 'assets/images/image6.jpg', song: 'assets/audio/song6.mp3', text: 'The\nSweetest part✨' },
     { image: 'assets/images/image7.jpg', song: 'assets/audio/song7.mp3', text: 'I love you\nforever\nand ever!♾️' },
     { image: 'assets/images/image8.jpg', song: 'assets/audio/song8.mp3', text: 'and still\ncounting...' }
  ],

  direction: 'up',   // 'up': frames follow your finger.  'down': frames fall as in the video
  curve: 1.0,        // lens strength: 0 = flat, 1 = like the video, 1.4 = stronger
  speed: 4.6,        // transition speed: lower = slower and dreamier
  fade: 1.6,         // song crossfade in seconds
  volume: 0.9
};

/* ===================================================================== */

const $ = (id) => document.getElementById(id);
const canvas = $('stage');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const events = new AbortController();
const on = (target, type, fn, opts = {}) =>
  target.addEventListener(type, fn, { ...opts, signal: events.signal });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = (n, m) => ((n % m) + m) % m;

const COUNT = CONFIG.sections.length;
const DIR = CONFIG.direction === 'down' ? -1 : 1;

/* ---------- Audio: two decks that crossfade through Web Audio ---------- */
// Web Audio gain is used because iOS ignores <audio>.volume.
const Sound = (() => {
  const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
  let ctx = null;
  let decks = [];
  let live = 0;
  let current = '';
  const positions = new Map();

  function unlock() {
    if (ctx) return;
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    decks = [0, 1].map(() => {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination);
      // Both elements must be started inside the user's tap
      el.src = SILENCE;
      el.play().catch(() => {});
      return { el, gain, src: '', timer: 0 };
    });
    ctx.resume();
  }

  function ramp(deck, to) {
    const g = deck.gain.gain;
    const now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + CONFIG.fade);
  }

  function release(deck) {
    ramp(deck, 0);
    clearTimeout(deck.timer);
    deck.timer = setTimeout(() => {
      if (deck.src) positions.set(deck.src, deck.el.currentTime);
      deck.el.pause();
    }, CONFIG.fade * 1000 + 60);
  }

  function play(src) {
    if (!ctx || src === current) return;
    current = src;
    const old = decks[live];
    live = 1 - live;
    const next = decks[live];
    release(old);
    if (!src) return release(next);

    clearTimeout(next.timer);
    if (next.src !== src) {
      if (next.src) positions.set(next.src, next.el.currentTime);
      next.gain.gain.cancelScheduledValues(ctx.currentTime);
      next.gain.gain.value = 0;
      next.src = src;
      next.el.src = src;
      const resumeAt = positions.get(src);
      if (resumeAt) {
        next.el.addEventListener('loadedmetadata', () => {
          if (next.src === src) next.el.currentTime = resumeAt;
        }, { once: true });
      }
    }
    next.el.play()
      .then(() => { if (current === src && decks[live] === next) ramp(next, CONFIG.volume); })
      .catch(() => { /* missing or unsupported file: stay silent */ });
  }

  function visibility() {
    if (!ctx) return;
    if (document.hidden) {
      decks.forEach((d) => d.el.pause());
      ctx.suspend();
    } else {
      ctx.resume();
      if (current) decks[live].el.play().catch(() => {});
    }
  }

  return { unlock, play, visibility };
})();

/* ---------- Images: lazy load, crop to 4:3, placeholder if missing ---------- */
const PANEL_W = 1024;
const PANEL_H = 768;
const pictures = new Map(); // index -> { canvas, texture }

function cropToPanel(img, focus = [0.5, 0.5]) {
  const c = document.createElement('canvas');
  c.width = PANEL_W;
  c.height = PANEL_H;
  const scale = Math.max(PANEL_W / img.width, PANEL_H / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  c.getContext('2d').drawImage(img, (PANEL_W - w) * focus[0], (PANEL_H - h) * focus[1], w, h);
  return c;
}

function placeholder(i) {
  const c = document.createElement('canvas');
  c.width = PANEL_W;
  c.height = PANEL_H;
  const g = c.getContext('2d');
  const hue = (18 + i * 67) % 360;
  const sky = g.createLinearGradient(0, 0, 0, PANEL_H);
  sky.addColorStop(0, `hsl(${hue + 200}, 35%, 30%)`);
  sky.addColorStop(0.62, `hsl(${hue}, 60%, 58%)`);
  sky.addColorStop(0.63, `hsl(${hue + 200}, 30%, 18%)`);
  sky.addColorStop(1, '#0b0b10');
  g.fillStyle = sky;
  g.fillRect(0, 0, PANEL_W, PANEL_H);
  g.fillStyle = 'rgba(255,240,215,.85)';
  g.beginPath();
  g.arc(PANEL_W * (0.3 + (i % 3) * 0.2), PANEL_H * 0.56, 58, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.8)';
  g.font = '300 40px Helvetica, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText(`image${i + 1}.jpg`, PANEL_W / 2, PANEL_H * 0.85);
  return c;
}

function load(i) {
  if (pictures.has(i)) return;
  const entry = { canvas: null, texture: null };
  pictures.set(i, entry);
  const done = (c) => {
    if (pictures.get(i) !== entry) return;
    entry.canvas = c;
    if (!renderer) showFallback();
    wake();
  };
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => done(cropToPanel(img, CONFIG.sections[i].focus));
  img.onerror = () => done(placeholder(i));
  img.src = CONFIG.sections[i].image;
}

// Keep only the pictures near the current position in memory
function manage(center) {
  const keep = new Set();
  for (let k = -3; k <= 3; k++) keep.add(mod(center - 1 + k, COUNT));
  keep.forEach(load);
  pictures.forEach((entry, i) => {
    if (keep.has(i)) return;
    if (entry.texture) renderer.gl.deleteTexture(entry.texture);
    pictures.delete(i);
  });
}

/* ---------- Renderer: curved film strip in one fragment shader ---------- */
const VERTEX = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uStage, uScroll, uBase, uReveal, uCurve, uDir, uTime, uMotion, uVel;
uniform sampler2D t0, t1, t2, t3, t4;

vec3 pick(float slot, vec2 uv) {
  if (slot < 0.5) return texture2D(t0, uv).rgb;
  if (slot < 1.5) return texture2D(t1, uv).rgb;
  if (slot < 2.5) return texture2D(t2, uv).rgb;
  if (slot < 3.5) return texture2D(t3, uv).rgb;
  return texture2D(t4, uv).rgb;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) - uRes * vec2(0.5, 0.46);
  vec2 n = p / (vec2(uStage, uRes.y) * 0.5);

  // Lens: narrower toward top and bottom, edges bowed
  vec2 q = p;
  q.x *= 1.0 + uCurve * 0.19 * n.y * n.y;
  q.y *= 1.0 + uCurve * (0.075 * n.y * n.y + 0.050 * n.x * n.x);

  float W = uStage;
  float pitch = W * 0.745;
  vec2 halfSize = vec2(W * 0.455, W * 0.341);
  float radius = W * 0.14;

  float s = uScroll * pitch + uDir * q.y;
  float index = floor(s / pitch + 0.5);
  vec2 local = vec2(q.x, uDir * (s - index * pitch));

  // Rounded frame with soft "squircle" corners
  vec2 d = abs(local) - halfSize + radius;
  vec2 m = max(d, 0.0) / radius;
  float corner = pow(pow(m.x, 2.5) + pow(m.y, 2.5), 0.4) * radius;
  float dist = corner + min(max(d.x, d.y), 0.0) - radius;
  float mask = 1.0 - smoothstep(-1.2, 1.2, dist);

  float slot = index - uBase;
  vec3 col = vec3(0.0);
  if (mask > 0.0 && slot > -0.5 && slot < 4.5) {
    vec2 uv = local / (halfSize * 2.0);
    // slow living zoom, and a slight parallax while moving
    float zoom = 1.05 + uMotion * 0.022 * sin(uTime * 0.35 + index * 2.1);
    uv /= zoom;
    uv.y += uMotion * clamp((index - uScroll) * 0.016, -0.022, 0.022);
    uv += 0.5;

    // colour fringing, stronger at the lens edge and while moving
    vec2 off = n * dot(n, n) * (0.0022 + min(abs(uVel), 3.0) * 0.0009) * uCurve;
    col = vec3(pick(slot, uv + off).r, pick(slot, uv).g, pick(slot, uv - off).b);

    // film grade: lifted blacks, warm highlights, grain
    col = col * 0.94 + vec3(0.018, 0.018, 0.026);
    col *= vec3(1.02, 1.0, 0.97);
    float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
    col += (grain - 0.5) * 0.035;

    // glass: darker toward the frame edge
    col *= 0.76 + 0.24 * smoothstep(0.0, W * 0.07, -dist);
    col *= mask;
  }

  // Round lens opening at the top and bottom, plus a faint blue rim
  vec2 e = (p - vec2(0.0, uRes.y * 0.04)) / vec2(uStage * 0.5, uRes.y * 0.5);
  float lens = pow(abs(e.x) * 0.86, 4.0) + pow(abs(e.y) * 1.035, 4.0);
  col *= 1.0 - smoothstep(0.84, 1.0, lens) * min(uCurve, 1.0);
  col *= 1.0 - 0.22 * smoothstep(0.5, 1.1, abs(n.y));
  col += vec3(0.008, 0.02, 0.05) * exp(-pow((lens - 1.04) * 14.0, 2.0)) * min(uCurve, 1.0);

  // Keep a clean column on wide screens
  col *= 1.0 - smoothstep(uStage * 0.5 - 2.0, uStage * 0.5 + 2.0, abs(p.x));

  gl_FragColor = vec4(col * uReveal, 1.0);
}`;

function createRenderer() {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const shader = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  const u = {};
  ['uRes', 'uStage', 'uScroll', 'uBase', 'uReveal', 'uCurve', 'uDir', 'uTime', 'uMotion', 'uVel']
    .forEach((name) => { u[name] = gl.getUniformLocation(program, name); });
  for (let i = 0; i < 5; i++) gl.uniform1i(gl.getUniformLocation(program, 't' + i), i);

  const makeTexture = (source) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([8, 8, 10, 255]));
    }
    return t;
  };
  const blank = makeTexture(null);

  function textureFor(i) {
    const entry = pictures.get(i);
    if (!entry || !entry.canvas) return blank;
    if (!entry.texture) {
      try {
        entry.texture = makeTexture(entry.canvas);
      } catch (err) {
        // Happens when index.html is opened straight from disk (file://)
        $('notice').textContent = 'Do not open index.html directly. Use start.bat (see README).';
        $('notice').hidden = false;
        entry.canvas = placeholder(i);
        entry.texture = makeTexture(entry.canvas);
      }
    }
    return entry.texture;
  }

  function draw(state) {
    const base = Math.floor(state.scroll + 0.5) - 2;
    for (let k = 0; k < 5; k++) {
      // upload first, then bind: uploading rebinds the active unit
      const texture = textureFor(mod(base + k - 1, COUNT));
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    }
    gl.activeTexture(gl.TEXTURE7);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform1f(u.uStage, stageWidth() * dpr);
    gl.uniform1f(u.uScroll, state.scroll);
    gl.uniform1f(u.uBase, base);
    gl.uniform1f(u.uReveal, state.reveal);
    gl.uniform1f(u.uCurve, CONFIG.curve);
    gl.uniform1f(u.uDir, DIR);
    gl.uniform1f(u.uTime, state.time);
    gl.uniform1f(u.uMotion, reduced.matches ? 0 : 1);
    gl.uniform1f(u.uVel, state.velocity);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { gl, draw };
}

/* ---------- Motion: critically damped spring, one section per gesture ---------- */
let renderer = null;
let dpr = 1;
let position = 0;   // 0 = landing, 1..COUNT = sections
let velocity = 0;   // sections per second
let target = 0;
let started = false;
let drag = null;
let frame = 0;
let last = 0;

const stageWidth = () => Math.min(innerWidth, innerHeight * 0.6);
const pitchPx = () => stageWidth() * 0.745;

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  wake();
}

function wake() {
  if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
}

function tick(now) {
  frame = 0;
  const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
  last = now;

  if (!drag || !drag.active) {
    const w = CONFIG.speed;
    const x = position - target;
    const k = velocity + w * x;
    const decay = Math.exp(-w * dt);
    position = target + (x + k * dt) * decay;
    velocity = (velocity - w * k * dt) * decay;
    if (Math.abs(position - target) < 0.0004 && Math.abs(velocity) < 0.002) {
      position = target;
      velocity = 0;
    }
  }

  const t = clamp(position, 0, 1);
  // The first swipe sweeps in a little further, like the opening of the video
  const scroll = position - (1 - t) * (1 - t);
  const reveal = t * t * (3 - 2 * t);

  $('intro').style.opacity = clamp(1 - position * 2.2, 0, 1);
  if (renderer) renderer.draw({ scroll, reveal, velocity, time: now / 1000 });

  // Sleep when nothing on screen can change
  const moving = (drag && drag.active) || position !== target || velocity !== 0;
  if (moving || (renderer && position > 0 && !reduced.matches)) wake();
  else last = 0;
}

function go(next) {
  next = clamp(next, 0, COUNT);
  const changed = next !== target;
  target = next;
  if (changed) {
    manage(next);
    Sound.play(next === 0 ? CONFIG.intro.song : CONFIG.sections[next - 1].song);
    caption(next === 0 ? '' : CONFIG.sections[next - 1].text);
    if (!renderer) showFallback();
    if (reduced.matches) {
      position = next;
      velocity = 0;
      if (renderer) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
    }
  }
  wake();
}

/* ---------- Typewriter caption ---------- */
let typing = 0;
let shown = '';

function caption(text = '') {
  const el = $('caption');
  if (text === shown) return;
  shown = text;
  clearTimeout(typing);
  el.classList.add('out');
  typing = setTimeout(() => {
    const typed = document.createTextNode('');
    const ghost = document.createElement('span'); // reserves space, so no layout shift
    ghost.className = 'ghost';
    el.replaceChildren(typed, ghost);
    el.classList.remove('out');
    const chars = Intl.Segmenter // keeps Tamil letters and emoji whole
      ? Array.from(new Intl.Segmenter().segment(text), (s) => s.segment)
      : Array.from(text);
    let i = reduced.matches ? chars.length : 0;
    const step = () => {
      typed.data = chars.slice(0, i).join('');
      ghost.textContent = chars.slice(i).join('');
      if (i++ < chars.length) typing = setTimeout(step, 70);
    };
    step();
  }, 500);
}

function showFallback() {
  const i = Math.max(target, 1) - 1;
  const entry = pictures.get(i);
  const box = $('fallback');
  box.style.opacity = target ? 1 : 0;
  if (entry && entry.canvas) {
    try { box.style.backgroundImage = `url(${entry.canvas.toDataURL('image/jpeg', 0.9)})`; }
    catch { box.style.backgroundImage = `url("${CONFIG.sections[i].image}")`; }
  }
}

/* ---------- Input ---------- */
function begin() {
  if (started) return;
  started = true;
  Sound.unlock();
  Sound.play(CONFIG.intro.song);
  $('hint').textContent = 'swipe up';
}

on(window, 'pointerdown', (e) => {
  if (!e.isPrimary || e.button > 0 || !started) return;
  drag = { y: e.clientY, from: position, anchor: target, active: false, samples: [[e.clientY, e.timeStamp]] };
});

on(window, 'pointermove', (e) => {
  if (!drag || !e.isPrimary) return;
  const dy = e.clientY - drag.y;
  if (!drag.active) {
    if (Math.abs(dy) < 6) return;
    drag.active = true;
    drag.y = e.clientY;
    drag.from = position;
    return wake();
  }
  let p = drag.from - (dy * DIR) / (pitchPx() * 1.15);
  // never more than one section per swipe
  p = clamp(p, drag.anchor - 1, drag.anchor + 1);
  if (p < 0) p *= 0.2;
  if (p > COUNT) p = COUNT + (p - COUNT) * 0.2;
  velocity = 0;
  position = p;
  drag.samples.push([e.clientY, e.timeStamp]);
  if (drag.samples.length > 5) drag.samples.shift();
  wake();
});

function release(e) {
  if (!drag || !e.isPrimary) return;
  const d = drag;
  drag = null;
  if (!d.active) return;
  const [y0, t0] = d.samples[0];
  const idle = e.timeStamp - d.samples[d.samples.length - 1][1];
  const flick = idle < 90 && e.timeStamp > t0 ? (-(e.clientY - y0) * DIR) / (e.timeStamp - t0) : 0; // px per ms
  const moved = position - d.anchor;
  let step = 0;
  if (Math.abs(flick) > 0.35) step = Math.sign(flick);
  else if (Math.abs(moved) > 0.18) step = Math.sign(moved);
  velocity = clamp((flick * 1000) / pitchPx(), -2.5, 2.5);
  go(d.anchor + step);
}
on(window, 'pointerup', release);
on(window, 'pointercancel', release);

// 'click' is the most reliable gesture for unlocking audio on phones
on(window, 'click', begin);

// One step per wheel or trackpad gesture; inertia is ignored
let wheelLast = -1e9;
let wheelSum = 0;
let wheelUsed = false;
on(window, 'wheel', (e) => {
  e.preventDefault();
  if (e.ctrlKey) return;
  if (e.timeStamp - wheelLast > 220) { wheelSum = 0; wheelUsed = false; }
  wheelLast = e.timeStamp;
  if (wheelUsed) return;
  wheelSum += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
  if (Math.abs(wheelSum) < 30) return;
  wheelUsed = true;
  if (!started) return; // a wheel cannot unlock audio, so wait for the click
  go(target + Math.sign(wheelSum));
}, { passive: false });

on(window, 'keydown', (e) => {
  const step = { ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowUp: -1, PageUp: -1 }[e.key];
  if (!step || e.repeat) return;
  e.preventDefault();
  if (!started) return begin();
  go(target + step);
});

on(window, 'touchmove', (e) => e.preventDefault(), { passive: false });
on(window, 'resize', resize);
on(document, 'visibilitychange', () => {
  Sound.visibility();
  last = 0;
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
  } else wake();
});
on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); renderer = null; });
on(canvas, 'webglcontextrestored', () => {
  pictures.forEach((p) => { p.texture = null; });
  renderer = createRenderer();
  wake();
});
on(window, 'pagehide', (e) => {
  if (e.persisted) return;
  cancelAnimationFrame(frame);
  clearTimeout(typing);
  events.abort();
});

/* ---------- Start ---------- */
$('introText').textContent = CONFIG.intro.text;
renderer = createRenderer();
if (!renderer) document.body.classList.add('no-webgl');
manage(0);
resize();

if (location.protocol === 'file:') {
  $('notice').textContent = 'Do not open index.html directly. Use start.bat (see README).';
  $('notice').hidden = false;
}

/* ---------- Offline: save the site and every photo and song on the device ---------- */
// Works on https (GitHub Pages) and on http://localhost
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(async () => {
      const files = ['./', 'index.html', 'style.css', 'script.js', CONFIG.intro.song,
        ...CONFIG.sections.flatMap((s) => [s.image, s.song])];
      const cache = await caches.open('story');
      for (const url of new Set(files.filter(Boolean))) {
        await cache.add(url).catch(() => { /* missing file: skip */ });
      }
    })
    .catch(() => { /* the site still works online */ });
}
