/* ============================================================
   app.js — Lógica del Rompecabezas de Elefantes Coquetos
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Datos del juego ---------- */
  const FOTOS = [
    { id: 'retrato', name: 'Retrato coqueto', src: 'assets/foto-1.jpg', bubble: '¿Sonreímos? Modo coqueta activado 💄✨' },
    { id: 'parque',  name: 'Tardecita linda', src: 'assets/foto-2.jpg', bubble: 'Un día de campo con mi cerdito favorito 🐷🌳' },
    { id: 'girasol', name: 'Girasol y osito', src: 'assets/foto-3.jpg', bubble: '¡Girasoles para la más hermosa! 🌻🧸' }
  ];

  const NIVELES = [
    { id: 'facil',   name: 'Fácil',   emoji: '🌸', n: 3 },
    { id: 'coqueto', name: 'Coqueto', emoji: '🎀', n: 4 },
    { id: 'reto',    name: 'Reto',    emoji: '👑', n: 5 }
  ];

  const STORAGE_KEY = 'rompecabezas-elefantes-v1';
  const ELE_SVG = '<svg class="emoji-ele" viewBox="0 0 240 240" aria-hidden="true"><use href="#elefante"/></svg>';
  const GREETING = '¡Hola, coqueta! Elige nivel y foto ' + ELE_SVG + '💗';
  const STAR_MSGS = {
    3: '¡Perfecto! Manos de hada y vista de águila ✨',
    2: '¡Muy bien! Casi sin despeinarte, coqueta 💕',
    1: '¡Bravo! Lo importante es que lo lograste ' + ELE_SVG + '💗'
  };

  /* ---------- Atajos del DOM ---------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  const body = document.body;
  const screens = { menu: $('#screen-menu'), game: $('#screen-game') };
  const levelsEl = $('#difficulty');
  const levelHintEl = $('#levelHint');
  const photosEl = $('#photos');
  const bubbleEl = $('#bubble');
  const bubbleTextEl = $('#bubbleText');
  const playBtn = $('#playBtn');
  const backBtn = $('#backBtn');
  const boardEl = $('#board');
  const boardFrame = $('#boardFrame');
  const previewEl = $('#preview');
  const previewImg = $('#previewImg');
  const peekBtn = $('#peekBtn');
  const shuffleBtn = $('#shuffleBtn');
  const gamePhotoName = $('#gamePhotoName');
  const gameDiffLabel = $('#gameDiffLabel');
  const timeVal = $('#timeVal');
  const movesVal = $('#movesVal');
  const piecesVal = $('#piecesVal');
  const cheerEl = $('#cheer');
  const winModal = $('#winModal');
  const winStars = $('#winStars');
  const winMsg = $('#winMsg');
  const winTime = $('#winTime');
  const winMoves = $('#winMoves');
  const winLevel = $('#winLevel');
  const winRecord = $('#winRecord');
  const againBtn = $('#againBtn');
  const menuBtn = $('#menuBtn');
  const soundBtns = $$('.sound-btn');
  const starEls = $$('.star', winStars);

  /* ---------- Sonido (con resguardo por si falla audio.js) ---------- */
  const Sound = window.SoundKit || {
    setPreference() {}, isEnabled() { return false; }, unlock() {}, toggle() { return false; },
    sfx() {}, isPlaying() { return false; }
  };
  function sfx(name) {
    try { Sound.sfx(name); } catch (e) {}
  }

  /* ---------- Almacenamiento local ---------- */
  const DEFAULT_STORE = { sound: true, photoId: 'retrato', levelId: 'facil', best: {} };

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_STORE, { best: {} });
      const data = JSON.parse(raw);
      const best = {};
      if (data && data.best && typeof data.best === 'object') {
        Object.keys(data.best).forEach(function (k) {
          const b = data.best[k];
          if (b && typeof b.time === 'number' && isFinite(b.time) && b.time >= 0) {
            best[k] = { time: b.time, moves: typeof b.moves === 'number' ? b.moves : 0 };
          }
        });
      }
      return {
        sound: data && data.sound !== false,
        photoId: (data && typeof data.photoId === 'string') ? data.photoId : DEFAULT_STORE.photoId,
        levelId: (data && typeof data.levelId === 'string') ? data.levelId : DEFAULT_STORE.levelId,
        best: best
      };
    } catch (e) {
      return Object.assign({}, DEFAULT_STORE, { best: {} });
    }
  }

  function saveStore() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) {}
  }

  /* ---------- Estado ---------- */
  const store = loadStore();
  let currentPhoto = FOTOS.find(function (f) { return f.id === store.photoId; }) || FOTOS[0];
  let currentLevel = NIVELES.find(function (l) { return l.id === store.levelId; }) || NIVELES[0];
  let game = null;
  let previewTimer = 0;

  function bestKey(photoId, levelId) { return photoId + '-' + levelId; }

  function getBest(photoId, levelId) {
    const b = store.best[bestKey(photoId, levelId)];
    return (b && typeof b.time === 'number' && isFinite(b.time) && b.time >= 0) ? b : null;
  }

  /* ---------- Formato de tiempo ---------- */
  function fmtTime(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  /* ============================================================
     CONFETI
     ============================================================ */
  const Confetti = (function () {
    const canvas = $('#confetti');
    const c2d = canvas.getContext('2d');
    const COLORS = ['#ff8fb7', '#f25f96', '#ffc65c', '#b9a7f5', '#8fdfcd', '#ffd0e0', '#ffffff', '#ffb3cd'];
    const SHAPES = ['rect', 'circle', 'heart', 'rect', 'petal', 'circle', 'rect', 'heart'];
    let parts = [];
    let raf = 0;
    let last = 0;
    let W = 0, H = 0, dpr = 1;
    let running = false;

    const rand = function (a, b) { return a + Math.random() * (b - a); };
    const pick = function (arr) { return arr[(Math.random() * arr.length) | 0]; };

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    window.addEventListener('resize', function () { if (running) resize(); });

    function heartPath(c, s) {
      c.beginPath();
      c.moveTo(0, s * 0.55);
      c.bezierCurveTo(-s * 0.18, s * 0.32, -s * 0.7, s * 0.05, -s * 0.7, -s * 0.28);
      c.bezierCurveTo(-s * 0.7, -s * 0.66, -s * 0.2, -s * 0.72, 0, -s * 0.34);
      c.bezierCurveTo(s * 0.2, -s * 0.72, s * 0.7, -s * 0.66, s * 0.7, -s * 0.28);
      c.bezierCurveTo(s * 0.7, s * 0.05, s * 0.18, s * 0.32, 0, s * 0.55);
      c.closePath();
    }

    function draw(p) {
      const fade = p.life > p.ttl - 0.8 ? Math.max(0, (p.ttl - p.life) / 0.8) : 1;
      const alpha = Math.min(1, p.life * 10) * fade;
      if (alpha <= 0.01) return;
      const s = p.size;
      c2d.save();
      c2d.globalAlpha = alpha;
      c2d.translate(p.x, p.y);
      c2d.rotate(p.rot);
      c2d.fillStyle = p.color;
      if (p.shape === 'circle') {
        c2d.beginPath();
        c2d.arc(0, 0, s * 0.42, 0, Math.PI * 2);
        c2d.fill();
      } else if (p.shape === 'rect') {
        const fl = 0.3 + 0.7 * Math.abs(Math.cos(p.life * p.flutter + p.phase));
        c2d.fillRect(-s * 0.55, -s * 0.34, s * 1.1, Math.max(1.6, s * 0.68 * fl));
      } else if (p.shape === 'heart') {
        heartPath(c2d, s * 0.82);
        c2d.fill();
      } else {
        c2d.beginPath();
        c2d.moveTo(0, -s * 0.65);
        c2d.bezierCurveTo(s * 0.62, -s * 0.32, s * 0.5, s * 0.42, 0, s * 0.66);
        c2d.bezierCurveTo(-s * 0.5, s * 0.42, -s * 0.62, -s * 0.32, 0, -s * 0.65);
        c2d.closePath();
        c2d.fill();
      }
      c2d.restore();
    }

    function tick(now) {
      if (!running) return;
      const dt = Math.min(0.036, Math.max(0.008, (now - last) / 1000 || 0.016));
      last = now;
      c2d.clearRect(0, 0, W, H);

      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.life >= p.ttl || p.y > H + 70) {
          parts.splice(i, 1);
          continue;
        }
        const d = Math.pow(p.drag, dt * 60);
        p.vx *= d;
        p.vy = p.vy * d + p.g * dt;
        p.x += (p.vx + Math.sin(p.life * p.swaySpeed + p.phase) * p.sway) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        draw(p);
      }

      if (parts.length) {
        raf = requestAnimationFrame(tick);
      } else {
        running = false;
        c2d.clearRect(0, 0, W, H);
      }
    }

    function baseParticle(x, y, vx, vy, g, drag, ttl) {
      return {
        x: x, y: y, vx: vx, vy: vy, g: g, drag: drag,
        size: rand(6, 15),
        color: pick(COLORS),
        shape: pick(SHAPES),
        rot: rand(0, Math.PI * 2),
        vr: rand(-7, 7),
        phase: rand(0, Math.PI * 2),
        flutter: rand(5, 11),
        life: 0,
        ttl: ttl,
        sway: rand(18, 55),
        swaySpeed: rand(1.4, 2.8)
      };
    }

    function burst() {
      resize();
      parts = [];

      // Dos cañones de confeti desde las esquinas de abajo
      for (let side = 0; side < 2; side++) {
        const ox = side === 0 ? W * 0.06 : W * 0.94;
        const oy = H * 0.96;
        const baseAng = side === 0 ? -1.08 : -2.06;
        for (let i = 0; i < 46; i++) {
          const ang = baseAng + rand(-0.4, 0.4);
          const speed = rand(640, 1280);
          const p = baseParticle(ox, oy, Math.cos(ang) * speed, Math.sin(ang) * speed, 1150, 0.988, rand(3.4, 5.4));
          p.size = rand(7, 15);
          parts.push(p);
        }
      }

      // Lluvia suave desde arriba
      for (let i = 0; i < 84; i++) {
        const p = baseParticle(rand(0, W), rand(-H * 0.55, H * 0.12), rand(-45, 45), rand(130, 270), 150, 0.995, rand(3.8, 6));
        p.size = rand(6, 13);
        p.sway = rand(15, 45);
        parts.push(p);
      }

      if (!running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
      parts = [];
      c2d.clearRect(0, 0, W, H);
    }

    return { burst: burst, stop: stop };
  })();

  /* ============================================================
     MENÚ
     ============================================================ */
  function setBubble(text, animate) {
    bubbleTextEl.innerHTML = text;
    if (animate) {
      bubbleEl.classList.remove('pop');
      void bubbleEl.offsetWidth;
      bubbleEl.classList.add('pop');
    }
  }

  function updateSoundUI() {
    const on = !!Sound.isEnabled();
    soundBtns.forEach(function (btn) {
      btn.classList.toggle('is-on', on);
      btn.classList.toggle('is-off', !on);
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', on ? 'Música encendida. Toca para apagarla' : 'Música apagada. Toca para encenderla');
      btn.title = on ? 'Música encendida' : 'Música apagada';
    });
  }

  function toggleSound() {
    const on = Sound.toggle();
    store.sound = on;
    saveStore();
    updateSoundUI();
    if (on) sfx('select');
  }

  function updateLevelHint() {
    levelHintEl.textContent = currentLevel.n + ' × ' + currentLevel.n + ' · ' + (currentLevel.n * currentLevel.n) + ' piezas';
  }

  function renderLevels() {
    levelsEl.innerHTML = '';
    NIVELES.forEach(function (lv) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'diff-btn';
      b.dataset.level = lv.id;
      b.setAttribute('aria-pressed', String(lv.id === currentLevel.id));

      const emoji = document.createElement('span');
      emoji.className = 'diff-emoji';
      emoji.setAttribute('aria-hidden', 'true');
      emoji.textContent = lv.emoji;

      const name = document.createElement('span');
      name.className = 'diff-name';
      name.textContent = lv.name;

      const grid = document.createElement('span');
      grid.className = 'diff-grid';
      grid.textContent = lv.n + ' × ' + lv.n;

      b.appendChild(emoji);
      b.appendChild(name);
      b.appendChild(grid);
      b.addEventListener('click', function () { selectLevel(lv.id); });
      levelsEl.appendChild(b);
    });
  }

  function selectLevel(id) {
    if (currentLevel.id === id) return;
    const lv = NIVELES.find(function (l) { return l.id === id; });
    if (!lv) return;
    currentLevel = lv;
    store.levelId = id;
    saveStore();
    $$('.diff-btn', levelsEl).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.level === id));
    });
    renderPhotos();
    updateLevelHint();
    sfx('select');
  }

  function renderPhotos() {
    photosEl.innerHTML = '';
    FOTOS.forEach(function (f) {
      const best = getBest(f.id, currentLevel.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'photo-card';
      card.dataset.photo = f.id;
      card.setAttribute('aria-pressed', String(f.id === currentPhoto.id));
      card.setAttribute('aria-label', f.name + (best ? ', tu récord: ' + fmtTime(best.time) : ''));

      const img = document.createElement('img');
      img.src = f.src;
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';

      const thumb = document.createElement('span');
      thumb.className = 'photo-thumb';
      thumb.appendChild(img);

      if (best) {
        const badge = document.createElement('span');
        badge.className = 'photo-best';
        badge.setAttribute('aria-hidden', 'true');
        badge.textContent = '🏆 ' + fmtTime(best.time);
        thumb.appendChild(badge);
      }

      const name = document.createElement('span');
      name.className = 'photo-name';
      name.textContent = f.name;

      card.appendChild(thumb);
      card.appendChild(name);

      card.addEventListener('click', function () { selectPhoto(f.id); });
      photosEl.appendChild(card);
    });
  }

  function selectPhoto(id) {
    const f = FOTOS.find(function (x) { return x.id === id; });
    if (!f) return;
    if (currentPhoto.id === id) {
      // ya estaba seleccionada: solo hacemos saltar la burbuja
      setBubble(currentPhoto.bubble, true);
      sfx('select');
      return;
    }
    currentPhoto = f;
    store.photoId = id;
    saveStore();
    $$('.photo-card', photosEl).forEach(function (c) {
      c.setAttribute('aria-pressed', String(c.dataset.photo === id));
    });
    setBubble(f.bubble, true);
    sfx('select');
  }

  /* ============================================================
     NAVEGACIÓN ENTRE PANTALLAS
     ============================================================ */
  function showScreen(name) {
    Object.keys(screens).forEach(function (k) {
      screens[k].classList.toggle('active', k === name);
    });
    body.dataset.screen = name;
    window.scrollTo(0, 0);
  }

  function goMenu() {
    if (game) {
      clearTimer(game);
      game.locked = true;
      game = null;
    }
    hidePreview();
    closeWin(true);
    boardEl.innerHTML = '';
    boardFrame.classList.remove('solved');
    renderPhotos();
    updateLevelHint();
    setBubble(currentPhoto.bubble, true);
    showScreen('menu');
    sfx('pop');
  }

  /* ============================================================
     JUEGO: CONSTRUCCIÓN DEL TABLERO
     ============================================================ */
  function startGame(photo, level) {
    if (photo) currentPhoto = photo;
    if (level) currentLevel = level;
    store.photoId = currentPhoto.id;
    store.levelId = currentLevel.id;
    saveStore();

    closeWin(true);
    hidePreview();
    showScreen('game');
    boardFrame.classList.remove('solved');
    buildBoard();
  }

  function buildBoard() {
    clearTimer(game);

    const n = currentLevel.n;
    const size = n * n;
    const prevGame = game;

    game = {
      n: n,
      size: size,
      posOf: new Array(size),
      pieceAt: new Array(size),
      pieces: new Array(size),
      selected: null,
      drag: null,
      locked: true,
      solved: false,
      moves: 0,
      elapsed: 0,
      startTs: 0,
      timerId: null,
      shuffleToken: 0,
      bestKey: bestKey(currentPhoto.id, currentLevel.id)
    };

    for (let i = 0; i < size; i++) {
      game.posOf[i] = i;
      game.pieceAt[i] = i;
    }

    boardEl.innerHTML = '';
    boardEl.dataset.n = String(n);
    boardEl.style.setProperty('--piece-gap', n === 3 ? '2.5px' : n === 4 ? '2px' : '1.5px');
    boardEl.style.setProperty('--piece-rad', n === 3 ? '11px' : n === 4 ? '8px' : '6px');

    const frag = document.createDocumentFragment();
    for (let p = 0; p < size; p++) {
      const row = Math.floor(p / n);
      const col = p % n;

      const el = document.createElement('div');
      el.className = 'piece correct';
      el.dataset.piece = String(p);
      el.style.width = (100 / n) + '%';
      el.style.height = (100 / n) + '%';
      el.style.transform = 'translate(' + (col * 100) + '%, ' + (row * 100) + '%)';

      const face = document.createElement('div');
      face.className = 'piece-face';
      face.style.backgroundImage = 'url("' + currentPhoto.src + '")';
      face.style.backgroundSize = (n * 100) + '% ' + (n * 100) + '%';
      face.style.backgroundPosition = ((col * 100) / (n - 1)) + '% ' + ((row * 100) / (n - 1)) + '%';

      el.appendChild(face);
      game.pieces[p] = el;
      frag.appendChild(el);
    }
    boardEl.appendChild(frag);

    gamePhotoName.textContent = currentPhoto.name;
    gameDiffLabel.textContent = currentLevel.emoji + ' ' + currentLevel.name + ' · ' + n + ' × ' + n;
    previewImg.src = currentPhoto.src;

    updateStats();
    updateTime(game);

    const g = game;
    const token = ++g.shuffleToken;

    // Dejamos ver la foto un instante y luego la mezclamos con bailecito
    setTimeout(function () {
      if (game !== g || g.shuffleToken !== token) return;
      shuffleBoard();
    }, 430);
  }

  function placePiece(p, slot) {
    const g = game;
    if (!g) return;
    if (slot == null) slot = g.posOf[p];
    const col = slot % g.n;
    const row = Math.floor(slot / g.n);
    const el = g.pieces[p];
    el.style.transform = 'translate(' + (col * 100) + '%, ' + (row * 100) + '%)';
    el.classList.toggle('correct', slot === p);
  }

  function shuffleBoard() {
    const g = game;
    if (!g) return;

    clearTimer(g);
    g.locked = true;
    g.solved = false;
    g.moves = 0;
    g.elapsed = 0;
    g.startTs = 0;
    g.timerId = null;
    g.drag = null;

    if (g.selected != null) {
      g.pieces[g.selected].classList.remove('selected');
      g.selected = null;
    }

    const n = g.n;
    const size = g.size;
    let perm = null;
    let misplaced = 0;
    let tries = 0;

    do {
      perm = [];
      for (let i = 0; i < size; i++) perm.push(i);
      for (let i = size - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = perm[i];
        perm[i] = perm[j];
        perm[j] = tmp;
      }
      misplaced = 0;
      for (let s = 0; s < size; s++) if (perm[s] !== s) misplaced++;
      tries++;
    } while (tries < 80 && misplaced < Math.ceil(size * 0.65));

    // perm[slot] = pieza que va en ese slot
    for (let s = 0; s < size; s++) {
      g.pieceAt[s] = perm[s];
      g.posOf[perm[s]] = s;
    }

    boardFrame.classList.remove('solved');
    hidePreview();

    g.pieces.forEach(function (el) {
      el.classList.remove('correct', 'selected', 'dragging');
      el.style.zIndex = '';
      el.style.transitionDelay = (Math.random() * 0.18).toFixed(3) + 's';
    });

    // aseguramos que el navegador registre la posición anterior antes de mover
    void boardEl.offsetWidth;

    for (let p = 0; p < size; p++) placePiece(p, g.posOf[p]);

    updateStats();
    updateTime(g);
    sfx('shuffle');

    const token = ++g.shuffleToken;
    setTimeout(function () {
      if (game !== g || g.shuffleToken !== token) return;
      g.pieces.forEach(function (el) { el.style.transitionDelay = ''; });
      g.locked = false;
      updateStats();
    }, 720);
  }

  /* ============================================================
     JUEGO: INTERCAMBIO DE PIEZAS
     ============================================================ */
  function swapPieces(a, b) {
    const g = game;
    if (!g || g.locked || g.solved || a === b) return;

    const sa = g.posOf[a];
    const sb = g.posOf[b];
    if (sa == null || sb == null || sa === sb) return;

    g.pieceAt[sa] = b;
    g.pieceAt[sb] = a;
    g.posOf[a] = sb;
    g.posOf[b] = sa;

    placePiece(a);
    placePiece(b);

    g.moves++;
    if (!g.timerId) startTimer(g);
    updateStats();

    const landedA = sb === a;
    const landedB = sa === b;
    sfx(landedA || landedB ? 'correct' : 'swap');
    if (navigator.vibrate) {
      try { navigator.vibrate(landedA || landedB ? 12 : 7); } catch (e) {}
    }

    checkWin();
  }

  function handleTap(piece) {
    const g = game;
    if (!g || g.locked || g.solved) return;

    if (g.selected == null) {
      g.selected = piece;
      g.pieces[piece].classList.add('selected');
      sfx('select');
      return;
    }

    if (g.selected === piece) {
      g.pieces[piece].classList.remove('selected');
      g.selected = null;
      return;
    }

    const first = g.selected;
    g.pieces[first].classList.remove('selected');
    g.selected = null;
    swapPieces(first, piece);
  }

  /* ---------- Temporizador y marcadores ---------- */
  function startTimer(g) {
    g.startTs = performance.now();
    g.elapsed = 0;
    g.timerId = setInterval(function () {
      if (game !== g || g.solved) return;
      g.elapsed = performance.now() - g.startTs;
      updateTime(g);
    }, 200);
  }

  function clearTimer(g) {
    if (g && g.timerId) {
      clearInterval(g.timerId);
      g.timerId = null;
    }
  }

  function updateTime(g) {
    timeVal.textContent = fmtTime(g ? g.elapsed : 0);
  }

  function updateStats() {
    const g = game;
    if (!g) {
      movesVal.textContent = '0';
      piecesVal.textContent = '0/9';
      return;
    }
    let ok = 0;
    for (let p = 0; p < g.size; p++) if (g.posOf[p] === p) ok++;
    movesVal.textContent = String(g.moves);
    piecesVal.textContent = ok + '/' + g.size;

    // mensajito tierno según el avance
    let msg;
    if (g.solved) msg = '¡Listo, preciosa! 💖';
    else if (g.locked) msg = 'Mezclando piecitas… 🔀';
    else if (g.moves === 0) msg = 'Arrastra o toca dos piecitas 💕';
    else if (ok >= g.size - Math.max(2, Math.floor(g.size * 0.25))) msg = '¡Ya casi lo logras, coqueta! 💕';
    else if (ok > 0) msg = '¡Vas muy bien, sigue así! ✨';
    else msg = 'Tómate tu tiempo, sin prisa 🐘';
    if (cheerEl && cheerEl.textContent !== msg) {
      cheerEl.textContent = msg;
    }
  }

  /* ============================================================
     JUEGO: FIN DE PARTIDA
     ============================================================ */
  function ratingFor(g) {
    if (g.moves <= Math.ceil(g.size * 1.65)) return 3;
    if (g.moves <= Math.ceil(g.size * 2.6)) return 2;
    return 1;
  }

  function checkWin() {
    const g = game;
    if (!g) return;

    for (let p = 0; p < g.size; p++) {
      if (g.posOf[p] !== p) return;
    }

    g.solved = true;
    g.locked = true;
    g.drag = null;
    clearTimer(g);
    if (g.startTs) g.elapsed = performance.now() - g.startTs;
    g.elapsed = Math.max(0, g.elapsed);
    updateTime(g);
    updateStats();
    hidePreview();
    boardFrame.classList.add('solved');

    const key = g.bestKey;
    const rawPrev = store.best[key];
    const prev = (rawPrev && typeof rawPrev.time === 'number' && isFinite(rawPrev.time) && rawPrev.time >= 0) ? rawPrev : null;
    const isRecord = !prev || g.elapsed < prev.time;
    if (isRecord) {
      store.best[key] = { time: Math.round(g.elapsed), moves: g.moves };
      saveStore();
    }
    const bestNow = store.best[key] || { time: g.elapsed, moves: g.moves };
    const stars = ratingFor(g);

    const token = g.shuffleToken;
    setTimeout(function () {
      if (game !== g || g.shuffleToken !== token) return;
      showWin(g, stars, isRecord, bestNow);
    }, 520);
  }

  function showWin(g, stars, isRecord, best) {
    winStars.setAttribute('aria-label', stars + ' de 3 estrellas');
    starEls.forEach(function (el, i) {
      el.classList.remove('on');
      el.style.animationDelay = '';
      if (i < stars) {
        void el.getBoundingClientRect();
        el.style.animationDelay = (0.2 + i * 0.15) + 's';
        el.classList.add('on');
      }
    });

    winMsg.textContent = STAR_MSGS[stars] || STAR_MSGS[1];
    winTime.textContent = fmtTime(g.elapsed);
    winMoves.textContent = String(g.moves);
    winLevel.textContent = g.n + ' × ' + g.n;
    winRecord.classList.toggle('fresh', !!isRecord);
    winRecord.textContent = isRecord ? '🏆 ¡Nuevo récord personal!' : '🏆 Tu récord: ' + fmtTime(best.time);
    winRecord.hidden = false;

    winModal.hidden = false;
    winModal.setAttribute('aria-hidden', 'false');
    sfx('win');
    Confetti.burst();

    setTimeout(function () {
      if (winModal.hidden) return;
      try { againBtn.focus({ preventScroll: true }); } catch (e) { againBtn.focus(); }
    }, 80);
  }

  function closeWin(stopFx) {
    if (winModal.hidden) return;
    winModal.hidden = true;
    winModal.setAttribute('aria-hidden', 'true');
    starEls.forEach(function (el) {
      el.classList.remove('on');
      el.style.animationDelay = '';
    });
    if (stopFx) Confetti.stop();
  }

  /* ============================================================
     JUEGO: EVENTOS DE PUNTERO (arrastrar y tocar)
     ============================================================ */
  function onBoardPointerDown(e) {
    const g = game;
    if (!g || g.locked || g.solved) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (g.drag) return;

    const target = e.target;
    const el = target && target.closest ? target.closest('.piece') : null;
    if (!el || !boardEl.contains(el)) return;

    const piece = Number(el.dataset.piece);
    if (!isFinite(piece)) return;

    g.drag = {
      pointerId: e.pointerId,
      piece: piece,
      el: el,
      startX: e.clientX,
      startY: e.clientY,
      moved: false
    };

    try { boardEl.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  }

  function onPointerMove(e) {
    const g = game;
    if (!g || !g.drag || e.pointerId !== g.drag.pointerId) return;
    const d = g.drag;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (!d.moved) {
      if (Math.sqrt(dx * dx + dy * dy) < 7) return;
      d.moved = true;
      if (g.selected != null) {
        g.pieces[g.selected].classList.remove('selected');
        g.selected = null;
      }
      d.el.classList.add('dragging');
      d.el.style.transition = 'none';
    }

    if (e.cancelable) e.preventDefault();

    const slot = g.posOf[d.piece];
    const col = slot % g.n;
    const row = Math.floor(slot / g.n);
    d.el.style.transform =
      'translate(' + (col * 100) + '%, ' + (row * 100) + '%) ' +
      'translate(' + dx + 'px, ' + dy + 'px) scale(1.06) rotate(1.5deg)';
  }

  function finishDrag(e, cancelled) {
    const g = game;
    if (!g || !g.drag || e.pointerId !== g.drag.pointerId) return;
    const d = g.drag;

    try {
      if (boardEl.hasPointerCapture && boardEl.hasPointerCapture(e.pointerId)) {
        boardEl.releasePointerCapture(e.pointerId);
      }
    } catch (err) {}

    if (!d.moved) {
      // fue un toquecito
      g.drag = null;
      if (!cancelled) handleTap(d.piece);
      return;
    }

    // soltó la pieza
    const fromSlot = g.posOf[d.piece];
    let targetSlot = -1;

    if (!cancelled) {
      const rect = boardEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 &&
          e.clientX >= rect.left && e.clientX <= rect.right &&
          e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const col = Math.min(g.n - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * g.n)));
        const row = Math.min(g.n - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * g.n)));
        targetSlot = row * g.n + col;
      }
    }

    g.drag = null;
    d.el.style.transition = '';
    d.el.classList.remove('dragging');
    // dejamos que el navegador registre que la pieza ya tiene transición otra vez
    void d.el.offsetWidth;

    if (targetSlot >= 0 && targetSlot !== fromSlot) {
      swapPieces(d.piece, g.pieceAt[targetSlot]);
    } else {
      placePiece(d.piece);
    }
  }

  /* ============================================================
     VISTA PREVIA (mantener presionado)
     ============================================================ */
  function showPreview() {
    if (!game || game.solved || !winModal.hidden) return;
    clearTimeout(previewTimer);
    previewEl.classList.add('show');
    peekBtn.classList.add('pressed');
  }

  function hidePreview() {
    previewEl.classList.remove('show');
    peekBtn.classList.remove('pressed');
  }

  /* ============================================================
     EVENTOS
     ============================================================ */
  function bindEvents() {
    // Desbloquear audio con el primer gesto (política de autoplay)
    window.addEventListener('pointerdown', function () {
      try { Sound.unlock(); } catch (e) {}
      updateSoundUI();
    }, { passive: true });

    window.addEventListener('keydown', function () {
      try { Sound.unlock(); } catch (e) {}
      updateSoundUI();
    });

    soundBtns.forEach(function (btn) {
      btn.addEventListener('click', toggleSound);
    });

    playBtn.addEventListener('click', function () {
      sfx('pop');
      startGame(currentPhoto, currentLevel);
    });

    backBtn.addEventListener('click', goMenu);

    boardEl.addEventListener('pointerdown', onBoardPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', function (e) { finishDrag(e, false); });
    window.addEventListener('pointercancel', function (e) { finishDrag(e, true); });
    boardEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    boardEl.addEventListener('dragstart', function (e) { e.preventDefault(); });

    // Vista previa: mantener presionado
    peekBtn.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      showPreview();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      peekBtn.addEventListener(ev, hidePreview);
    });
    peekBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // Vista previa con teclado
    peekBtn.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        showPreview();
      }
    });
    peekBtn.addEventListener('keyup', function (e) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        hidePreview();
      }
    });
    peekBtn.addEventListener('blur', hidePreview);
    peekBtn.addEventListener('click', function (e) {
      // activación por lector de pantalla (sin pointer)
      if (e.detail === 0) {
        showPreview();
        clearTimeout(previewTimer);
        previewTimer = setTimeout(hidePreview, 1500);
      }
    });

    // Mezclar
    shuffleBtn.addEventListener('click', function () {
      if (!game || game.locked || game.solved) return;
      shuffleBoard();
    });

    // Modal de victoria
    againBtn.addEventListener('click', function () {
      if (!game) return;
      const photo = currentPhoto;
      const level = currentLevel;
      closeWin(true);
      sfx('pop');
      startGame(photo, level);
    });

    menuBtn.addEventListener('click', goMenu);

    // Escape y foco atrapado dentro del modal
    window.addEventListener('keydown', function (e) {
      if (winModal.hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        goMenu();
        return;
      }
      if (e.key === 'Tab') {
        const focusables = [againBtn, menuBtn];
        const active = document.activeElement;
        const idx = focusables.indexOf(active);
        if (e.shiftKey) {
          if (idx <= 0) { e.preventDefault(); focusables[focusables.length - 1].focus(); }
        } else if (idx === -1 || idx === focusables.length - 1) {
          e.preventDefault();
          focusables[0].focus();
        }
      }
    });

    // Si cambia el tamaño mientras se arrastra, mejor soltar
    window.addEventListener('resize', function () {
      if (game && game.drag) {
        game.drag = null;
        if (game.selected != null) {
          game.pieces[game.selected].classList.remove('selected');
          game.selected = null;
        }
        game.pieces.forEach(function (el) {
          el.classList.remove('dragging');
          el.style.transition = '';
        });
        game.pieces.forEach(function (_, p) { placePiece(p); });
      }
    });
  }

  /* ============================================================
     INICIO
     ============================================================ */
  function init() {
    try { Sound.setPreference(store.sound !== false); } catch (e) {}
    updateSoundUI();
    renderLevels();
    renderPhotos();
    updateLevelHint();
    setBubble(GREETING, false);
    previewImg.src = currentPhoto.src;
    bindEvents();
    showScreen('menu');
  }

  init();
})();
