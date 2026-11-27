(function () {
  'use strict';

  const { visibleSurfaces, inSegments, isCovered } = window.Geometry;
  const { Pile, CELL } = window.Snow;
  const { sweep, needsPlow, SPEED } = window.Snowplow;
  const bridge = window.bridge;
  const demo = new URLSearchParams(location.search).has('demo');

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');

  const FLAKES = { light: 120, normal: 320, blizzard: 800 };
  const WIND = { left: -55, calm: 0, right: 55 };
  const BULBS = ['#ff5a4f', '#ffc83d', '#52d273', '#4fa8ff', '#e07bff'];
  const WINDOW_PILE = 20;
  const FLOOR_PILE = 55;
  const PILE_TTL = 5 * 60 * 1000;

  let width = 0;
  let height = 0;
  let settings = { paused: false, intensity: 'normal', wind: 'calm', garlands: true, cat: 'iriska' };
  let scene = { floor: window.innerHeight, windows: [], fullscreen: false };
  let surfaces = [];
  const piles = new Map(); // id поверхности → { pile, seen }
  const flakes = [];
  const sparks = [];
  const clumps = []; // комья, столкнутые с краёв окон
  let plow = { active: false }; // положение приходит из главного процесса
  let askedForPlow = 0;
  const cursor = { x: -999, y: -999, px: -999, py: -999 };
  let previousX = new Map(); // где поверхности были в прошлом кадре
  let last = performance.now();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  const flakeSprite = (() => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 32;
    const g = sprite.getContext('2d');
    const gradient = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.5, 'rgba(235,244,255,0.9)');
    gradient.addColorStop(0.75, 'rgba(150,180,220,0.25)');
    gradient.addColorStop(1, 'rgba(150,180,220,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 32, 32);
    return sprite;
  })();

  function newFlake(anywhere) {
    const depth = Math.random();
    return {
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -10,
      r: 1.2 + depth * 2.6,
      speed: 25 + depth * 55,
      phase: Math.random() * Math.PI * 2,
    };
  }

  function updateSurfaces() {
    const now = Date.now();
    const floorY = Math.min(scene.floor, height);
    surfaces = visibleSurfaces(scene.windows, width, floorY);
    surfaces.push({ id: 'floor', x: 0, y: floorY, w: width, segments: [[0, width]] });
    for (const s of surfaces) {
      let entry = piles.get(s.id);
      if (!entry) {
        entry = { pile: new Pile(s.w, s.id === 'floor' ? FLOOR_PILE : WINDOW_PILE), seen: now };
        piles.set(s.id, entry);
        if (demo) prefill(entry.pile, s.w);
      }
      entry.pile.resize(s.w);
      entry.seen = now;
    }
    for (const [id, entry] of piles) {
      if (now - entry.seen > PILE_TTL) piles.delete(id);
    }
  }

  function prefill(pile, w) {
    for (let x = 0; x < w; x += CELL) pile.deposit(x, 3 + Math.sin(x / 60) * 1.5, 2);
    for (let i = 0; i < 6; i++) pile.relax();
  }

  const pileOf = (surface) => piles.get(surface.id).pile;

  function updateFlakes(dt, time) {
    const target = Math.round(FLAKES[settings.intensity] * Math.min(1.5, width / 1920));
    while (flakes.length < target) flakes.push(newFlake(flakes.length < target / 2));
    if (flakes.length > target) flakes.length = target;
    const wind = WIND[settings.wind] * (settings.intensity === 'blizzard' ? 2 : 1);

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const prevY = f.y;
      f.x += (wind + Math.sin(time / 900 + f.phase) * 14) * dt;
      f.y += f.speed * (settings.intensity === 'blizzard' ? 1.7 : 1) * dt;
      if (f.x < -10) f.x += width + 20;
      if (f.x > width + 10) f.x -= width + 20;

      let landed = false;
      for (const s of surfaces) {
        if (!inSegments(s, f.x)) continue;
        const pile = pileOf(s);
        const top = s.y - pile.heightAt(f.x - s.x);
        // не каждая снежинка цепляется: часть пролетает мимо окна
        if (prevY < top && f.y >= top && (s.id === 'floor' || f.phase < 2.5)) {
          pile.deposit(f.x - s.x, f.r * 0.45);
          landed = true;
          break;
        }
      }
      if (landed || f.y > height + 10) flakes[i] = newFlake(false);
    }
  }

  function puff(x, y, count) {
    for (let i = 0; i < count && sparks.length < 300; i++) {
      sparks.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 160,
        vy: -Math.random() * 120,
        r: 1 + Math.random() * 2.5,
        life: 0.5 + Math.random() * 0.5,
      });
    }
  }

  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      s.vy += 420 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
  }

  function spill(s, side, amount) {
    const edge = side === 'left' ? s.x : s.x + s.w;
    const outward = side === 'left' ? -1 : 1;
    // с края экрана падать некуда — снег остаётся у кромки
    if (s.id === 'floor') {
      const pile = pileOf(s);
      pile.pour(side === 'left' ? 0 : pile.heights.length - 1, -outward, amount);
      return;
    }
    for (; amount > 0 && clumps.length < 200; amount -= 30) {
      clumps.push({
        x: edge + outward * (4 + Math.random() * 6),
        y: s.y - 4,
        vx: outward * (20 + Math.random() * 60),
        vy: -Math.random() * 60,
        amount: Math.min(30, amount),
      });
    }
  }

  // Курсор толкает снег перед собой, как лопата.
  function pushSnow() {
    const moved = cursor.x - cursor.px;
    if (Math.abs(moved) < 0.5 || Math.hypot(moved, cursor.y - cursor.py) > 400) return;
    for (const s of surfaces) {
      // окно тащат вместе с курсором — это не толчок
      if (previousX.get(s.id) !== s.x) continue;
      if (!inSegments(s, cursor.x) && !inSegments(s, cursor.px)) continue;
      const pile = pileOf(s);
      const ahead = cursor.x + Math.sign(moved) * 10;
      const near = Math.max(pile.heightAt(cursor.x - s.x), pile.heightAt(ahead - s.x));
      if (near < 1 || cursor.y < s.y - near - 6 || cursor.y > s.y + 8) continue;
      // чем ниже курсор, тем глубже загребает
      const level = Math.max(0, s.y - cursor.y - 4);
      const lost = pile.push(cursor.px - s.x, cursor.x - s.x, level);
      if (near > level + 2) puff(cursor.x, s.y - near, 1);
      drop(s, lost);
    }
  }

  function drop(s, lost) {
    if (lost.left > 0.5) spill(s, 'left', lost.left);
    if (lost.right > 0.5) spill(s, 'right', lost.right);
  }

  function updateClumps(dt) {
    for (let i = clumps.length - 1; i >= 0; i--) {
      const c = clumps[i];
      const prevY = c.y;
      c.vy += 700 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      const target = surfaces.find((s) => {
        if (!inSegments(s, c.x)) return s.id === 'floor' && c.y >= s.y;
        const top = s.y - pileOf(s).heightAt(c.x - s.x);
        return c.y >= top && (prevY <= top + 4 || s.id === 'floor');
      });
      if (!target) continue;
      pileOf(target).add(c.x - target.x, c.amount);
      clumps.splice(i, 1);
    }
  }

  function drawPile(s) {
    const pile = pileOf(s);
    ctx.beginPath();
    for (const [a, b] of s.segments) {
      ctx.moveTo(a, s.y + 1);
      for (let x = a; x < b; x += CELL) ctx.lineTo(x, s.y - pile.heightAt(x - s.x));
      ctx.lineTo(b, s.y - pile.heightAt(b - s.x - 1));
      ctx.lineTo(b, s.y + 1);
      ctx.closePath();
    }
    const peak = pile.heights.reduce((max, h) => Math.max(max, h), pile.maxHeight);
    const gradient = ctx.createLinearGradient(0, s.y - peak, 0, s.y);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(1, '#cfdff2');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,195,0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  function drawGarland(s, time) {
    const step = 26;
    for (const [a, b] of s.segments) {
      ctx.beginPath();
      ctx.moveTo(a, s.y + 2);
      for (let x = a; x < b; x += step) ctx.quadraticCurveTo(x + step / 2, s.y + 9, Math.min(x + step, b), s.y + 2);
      ctx.strokeStyle = 'rgba(30,70,45,0.9)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // номер лампочки считается от окна, чтобы цвета не прыгали при перекрытии
      for (let n = Math.ceil((a - s.x - 12) / step); s.x + 12 + n * step <= b; n++) {
        const x = s.x + 12 + n * step;
        const color = BULBS[((n % BULBS.length) + BULBS.length) % BULBS.length];
        const glow = 0.5 + 0.5 * Math.sin(time / 420 + n * 1.7);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.28 * glow;
        ctx.beginPath();
        ctx.arc(x, s.y + 8, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.55 + 0.45 * glow;
        ctx.beginPath();
        ctx.ellipse(x, s.y + 8, 3, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  function dot(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    if (settings.paused || scene.fullscreen) return;
    for (const s of surfaces) {
      if (settings.garlands && s.id !== 'floor') drawGarland(s, time);
      drawPile(s);
    }
    // всё летящее видно только там, где открыт рабочий стол
    // снежинки чуть за боковым краем экрана проверяем по самой кромке
    const open = (p) => !isCovered(scene.windows, Math.max(0, Math.min(width - 1, p.x)), p.y);
    for (const c of clumps) if (open(c)) dot(c.x, c.y, 2 + Math.sqrt(c.amount) * 0.6, '#eef6ff');
    if (plow.active && plow.x > -300 && plow.x < width + 300) {
      // между сообщениями машина продолжает ехать, поэтому движение плавное
      const ahead = Math.min(0.05, (performance.now() - plow.received) / 1000) * SPEED * plow.dir;
      window.drawPlow(ctx, { ...plow, x: plow.x + ahead }, surfaces[surfaces.length - 1].y, settings.cat);
    }
    for (const f of flakes) {
      if (open(f)) ctx.drawImage(flakeSprite, f.x - f.r * 1.5, f.y - f.r * 1.5, f.r * 3, f.r * 3);
    }
    for (const s of sparks) if (open(s)) dot(s.x, s.y, s.r, `rgba(235,244,255,${Math.min(1, s.life * 2)})`);
  }
  let relaxClock = 0;
  function frame(time) {
    // 60 кадров хватает; на быстрых мониторах это заметно разгружает компьютер
    if (time - last < 15) {
      requestAnimationFrame(frame);
      return;
    }
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    if (!settings.paused && !scene.fullscreen) {
      pushSnow();
      updateFlakes(dt, time);
      updateClumps(dt);
      updateSparks(dt);
      const floor = surfaces[surfaces.length - 1];
      if (!plow.active && time - askedForPlow > 1000 && needsPlow(pileOf(floor))) {
        askedForPlow = time;
        bridge.needPlow();
      }
      // 20 раз в секунду хватает, чтобы снег осыпался плавно и не грузил компьютер
      relaxClock += dt;
      if (relaxClock >= 0.05) {
        relaxClock = 0;
        for (const s of surfaces) {
          const pile = pileOf(s);
          pile.relax(2.5, 2);
          drop(s, pile.settle(s.id !== 'floor'));
        }
      }
    }
    cursor.px = cursor.x;
    cursor.py = cursor.y;
    previousX = new Map(surfaces.map((s) => [s.id, s.x]));
    draw(time);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', () => {
    resize();
    updateSurfaces();
  });

  bridge.onScene((next) => {
    const moved = JSON.stringify(next) !== JSON.stringify(scene);
    scene = next;
    updateSurfaces();
    // перерисовываем сразу, не дожидаясь кадра, чтобы не отставать от окна
    if (moved) draw(performance.now());
  });
  bridge.onCursor((point) => {
    cursor.x = point.x;
    cursor.y = point.y;
  });
  bridge.onSettings((next) => {
    settings = next;
  });
  bridge.onPlow((next) => {
    plow = { ...next, received: performance.now() };
    if (!next.active) return;
    const floor = surfaces[surfaces.length - 1];
    const collected = sweep(pileOf(floor), next.from, next.x);
    if (collected > 0) bridge.collected(collected);
  });
  bridge.onClear(() => {
    for (const { pile } of piles.values()) pile.clear();
    clumps.length = 0;
  });

  if (demo) {
    window.debugState = () => ({
      piles: Object.fromEntries([...piles].map(([id, { pile }]) => [id, Math.round(pile.total())])),
      falling: clumps.length,
      plow: plow.active ? Math.round(plow.x) : null,
      floorMax: Math.round(Math.max(...pileOf(surfaces[surfaces.length - 1]).heights)),
    });
  }

  resize();
  updateSurfaces();
  bridge.getSettings().then((value) => {
    settings = value;
  });
  requestAnimationFrame(frame);
})();
