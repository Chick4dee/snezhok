// Трактор с котом в кабине. Начало координат — низ отвала, машина смотрит вправо.
(function (root) {
  'use strict';

  const OUTLINE = '#3a2a22';

  function shape(ctx, fill, path, line = 1.5) {
    ctx.beginPath();
    path();
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = line;
      ctx.stroke();
    }
  }

  const circle = (ctx, x, y, r, fill, line) => shape(ctx, fill, () => ctx.arc(x, y, r, 0, Math.PI * 2), line);
  const box = (ctx, x, y, w, h, r, fill, line) => shape(ctx, fill, () => ctx.roundRect(x, y, w, h, r), line);
  const polygon = (ctx, points, fill, line) =>
    shape(ctx, fill, () => {
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    }, line);

  function wheel(ctx, x, r, angle) {
    circle(ctx, x, -r, r, '#262b33', 1.5);
    circle(ctx, x, -r, r * 0.5, '#c9d2de', 1);
    ctx.strokeStyle = '#59616d';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = angle + (Math.PI / 2) * i;
      ctx.beginPath();
      ctx.moveTo(x, -r);
      ctx.lineTo(x + Math.cos(a) * r * 0.45, -r + Math.sin(a) * r * 0.45);
      ctx.stroke();
    }
  }

  // машину рисуем крупнее, чтобы кота было видно
  const SCALE = 1.15;

  function drawPlow(ctx, plow, floorY, catId) {
    const { time } = plow;
    const spin = time * 9;
    ctx.save();
    ctx.translate(plow.x, floorY);
    ctx.scale(plow.dir * SCALE, SCALE);
    ctx.lineJoin = 'round';

    // дым из трубы
    for (let i = 0; i < 3; i++) {
      const age = (time * 1.4 + i / 3) % 1;
      circle(ctx, -36 - age * 26, -66 - age * 26, 3 + age * 7, `rgba(150,160,175,${0.55 * (1 - age)})`, 0);
    }
    box(ctx, -39, -64, 7, 26, 2, '#4a515c');

    // рама и капот
    box(ctx, -116, -42, 96, 22, 6, '#e5533d');
    box(ctx, -56, -52, 38, 22, 7, '#e5533d');
    box(ctx, -23, -46, 5, 12, 2, '#ffe27a', 1);

    // кабина
    box(ctx, -108, -92, 56, 52, 8, '#e5533d');
    box(ctx, -103, -87, 46, 45, 5, '#bfe4fa', 1);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-103, -87, 46, 45, 5);
    ctx.clip();
    ctx.save();
    ctx.translate(-79, -58 + Math.sin(time * 9) * 0.6);
    // окрас не должен зеркалиться, когда машина едет влево
    ctx.scale(plow.dir * 0.92, 0.92);
    window.Cats.drawCat(ctx, catId, time);
    ctx.restore();
    window.Cats.drawPaw(ctx, catId, -66, -45);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(-70, -87);
    ctx.lineTo(-60, -87);
    ctx.lineTo(-76, -42);
    ctx.lineTo(-86, -42);
    ctx.fill();
    ctx.restore();
    box(ctx, -113, -98, 66, 8, 4, '#ffffff');

    // мигалка
    const lit = Math.sin(time * 12) > 0;
    if (lit) circle(ctx, -80, -103, 13, 'rgba(255,190,40,0.35)', 0);
    box(ctx, -86, -106, 12, 9, 4, lit ? '#ffc21f' : '#c98a12', 1);

    wheel(ctx, -92, 21, spin * 0.7);
    wheel(ctx, -38, 15, spin);

    // отвал
    box(ctx, -24, -27, 18, 6, 2, '#4a515c', 1);
    shape(ctx, '#ffc83d', () => {
      ctx.moveTo(-8, -46);
      ctx.quadraticCurveTo(-20, -22, 2, 0);
      ctx.lineTo(8, -2);
      ctx.quadraticCurveTo(-8, -24, 1, -45);
      ctx.closePath();
    });

    // ком снега перед отвалом растёт по мере уборки
    if (plow.load > 20) {
      const size = Math.min(52, 8 + Math.sqrt(plow.load) * 0.55);
      shape(ctx, '#eef6ff', () => {
        ctx.moveTo(-1, 0);
        ctx.quadraticCurveTo(0, -size * 1.1, size * 0.55, -size * 0.85);
        ctx.quadraticCurveTo(size * 1.15, -size * 0.8, size * 1.2, -size * 0.4);
        ctx.quadraticCurveTo(size * 1.7, -size * 0.25, size * 1.8, 0);
        ctx.closePath();
      }, 0);
      ctx.strokeStyle = 'rgba(120,150,195,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  root.drawPlow = drawPlow;
})(this);
