// Коты-водители. Голова рисуется вокруг (0, 0), её радиус около 15.
(function (root) {
  'use strict';

  const LINE = '#3a2a22';

  const CATS = {
    // пушистая кремово-белая, с большими добрыми глазами
    iriska: {
      fur: '#fbf1e2',
      chest: '#fffaf1',
      outline: '#8a6a50',
      ear: '#e9b681',
      earInside: '#f6cabb',
      eye: '#7d6a2c',
      pupil: 2.3,
      nose: '#ee9a98',
      fluffy: true,
      markings(ctx) {
        // рыжевато-кремовая шапочка с белым клином до носа
        blob(ctx, '#eebd86', [[-19, -18], [-3, -18], [-1.5, -9], [-3.5, -2], [-10, 0], [-19, 4]]);
        blob(ctx, '#eebd86', [[19, -18], [4, -18], [2, -9], [4, -2], [11, 0], [19, 4]]);
        stripes(ctx, '#d99e66', [[-8, -14, -6, -9], [-1, -15, -1, -10], [8, -14, 6, -9], [-14, -3, -10, -3]]);
      },
    },
    // бенгал: золотистый, в тёмных пятнах, с зелёными глазами
    alan: {
      fur: '#d8943f',
      chest: '#efc98c',
      outline: '#4a2c14',
      ear: '#a8682a',
      earInside: '#e8ab93',
      eye: '#9fc23c',
      pupil: 1.2,
      nose: '#b4564a',
      markings(ctx) {
        blob(ctx, '#f6e2bd', [[-10, 4], [-4, 1], [0, 3], [4, 1], [10, 4], [8, 13], [0, 16], [-8, 13]]);
        // «М» на лбу и полосы от глаз к щекам
        stripes(ctx, '#3d230f', [
          [-9, -13, -6.5, -6], [-6.5, -6, -3.5, -10], [-3.5, -10, 0, -6],
          [0, -6, 3.5, -10], [3.5, -10, 6.5, -6], [6.5, -6, 9, -13],
          [-2, -15, -1.5, -11], [2, -15, 1.5, -11],
          [-10, -1, -16, 1], [-9.5, 2, -14, 7],
          [10, -1, 16, 1], [9.5, 2, 14, 7],
        ], 1.6);
        for (const [x, y, r] of [[-12, -8, 1.7], [12, -8, 1.7], [-13, 4.5, 1.2], [13, 4.5, 1.2], [-11, 10, 1.5], [11, 10, 1.5]]) {
          oval(ctx, x, y, r * 1.3, r, '#3d230f');
        }
      },
      body(ctx) {
        for (const [x, y] of [[-8, 17], [-2, 21], [6, 18], [9, 23], [-7, 24]]) {
          oval(ctx, x, y, 2.6, 2, '#a05f22');
          ctx.strokeStyle = '#3d230f';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      },
    },
    // трёхцветная: белая мордочка и проточина, тёмная макушка
    muska: {
      fur: '#fbf8f2',
      chest: '#fffdf8',
      outline: '#5d4737',
      ear: '#7c675a',
      earInside: '#d7a59a',
      eye: '#a39440',
      pupil: 2,
      nose: '#e88f92',
      markings(ctx) {
        // левая сторона — буро-полосатая, правая — рыжая
        blob(ctx, '#8a6642', [[-19, -19], [-3, -19], [-1.5, -11], [-5, -4], [-8, 3], [-19, 8]]);
        blob(ctx, '#d3914c', [[19, -19], [3, -19], [1.5, -11], [5, -4], [8.5, 2], [19, 7]]);
        blob(ctx, '#2f2620', [[-9, -19], [8, -19], [4, -12], [1, -13], [-1, -9], [-4, -13]]);
        blob(ctx, '#d3914c', [[-10, -12], [-5, -11], [-4, -6], [-9, -5]]);
        stripes(ctx, '#3c2d22', [[-15, -5, -9, -4], [-16, 0, -10, 1], [-14, 4, -10, 4], [-11, -13, -9, -9]], 1.3);
      },
    },
  };

  function trace(ctx, points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }

  function blob(ctx, color, points) {
    trace(ctx, points);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function oval(ctx, x, y, rx, ry, color, angle = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function stripes(ctx, color, lines, width = 1.5) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [ax, ay, bx, by] of lines) {
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
  }

  function outline(ctx, color, width = 1.1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function headPath(ctx, cat) {
    ctx.beginPath();
    if (!cat.fluffy) {
      ctx.ellipse(0, 0, 15, 14, 0, 0, Math.PI * 2);
      return;
    }
    // пушистые щёки с кисточками
    ctx.moveTo(-13, -7);
    ctx.bezierCurveTo(-9, -16, 9, -16, 13, -7);
    for (const [x, y] of [[17, -1], [15, 1], [19, 6], [14, 7], [16, 11], [8, 12], [4, 15], [0, 13.5],
      [-4, 15], [-8, 12], [-16, 11], [-14, 7], [-19, 6], [-15, 1], [-17, -1], [-13, -7]]) ctx.lineTo(x, y);
    ctx.closePath();
  }

  function ears(ctx, cat) {
    for (const side of [-1, 1]) {
      trace(ctx, [[side * 14, -3], [side * 13.5, -19], [side * 3, -12]]);
      ctx.fillStyle = cat.ear;
      ctx.fill();
      outline(ctx, cat.outline);
      blob(ctx, cat.earInside, [[side * 12, -7], [side * 11.8, -15.5], [side * 6, -11]]);
    }
  }

  function eyes(ctx, cat, time) {
    const blink = time % 3.4 > 3.25;
    for (const side of [-1, 1]) {
      const x = side * 6;
      if (blink) {
        stripes(ctx, LINE, [[x - 3, -1.5, x + 3, -1.5]], 1.3);
        continue;
      }
      oval(ctx, x, -1.5, 3.4, 3.1, cat.eye);
      outline(ctx, LINE, 0.8);
      oval(ctx, x, -1.5, cat.pupil, 2.6, '#17100a');
      oval(ctx, x + 1.1, -2.7, 0.95, 0.95, '#ffffff');
      oval(ctx, x - 1, -0.4, 0.45, 0.45, '#ffffff');
    }
  }
  function muzzle(ctx, cat) {
    oval(ctx, -3, 6.5, 4.6, 3.8, cat.chest);
    oval(ctx, 3, 6.5, 4.6, 3.8, cat.chest);
    blob(ctx, cat.nose, [[-2.4, 3], [2.4, 3], [0, 5.8]]);
    ctx.beginPath();
    ctx.moveTo(0, 5.8);
    ctx.lineTo(0, 7.4);
    // улыбка
    ctx.moveTo(-3.5, 8.4);
    ctx.quadraticCurveTo(-1.5, 10.2, 0, 7.4);
    ctx.quadraticCurveTo(1.5, 10.2, 3.5, 8.4);
    outline(ctx, LINE, 0.8);
    for (const side of [-1, 1]) {
      for (const [y, end] of [[5.5, 3], [7, 7.5]]) {
        ctx.beginPath();
        ctx.moveTo(side * 6, y);
        ctx.quadraticCurveTo(side * 14, y - 1, side * 22, end);
        outline(ctx, 'rgba(90,75,65,0.75)', 0.6);
      }
    }
  }

  // Колпак надет набекрень и закрывает левое ухо.
  function hat(ctx) {
    ctx.save();
    ctx.translate(-9, -12);
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.quadraticCurveTo(-11, -13, -5, -17);
    ctx.quadraticCurveTo(5, -14, 10, 0);
    ctx.closePath();
    ctx.fillStyle = '#d8403a';
    ctx.fill();
    outline(ctx, LINE, 0.9);
    oval(ctx, 0, 0, 11.5, 3.4, '#ffffff');
    outline(ctx, LINE, 0.8);
    oval(ctx, -5.5, -17, 3.5, 3.5, '#ffffff');
    outline(ctx, LINE, 0.8);
    ctx.restore();
  }
  function drawCat(ctx, id, time) {
    const cat = CATS[id] || CATS.iriska;
    // туловище и грудка
    ctx.beginPath();
    ctx.ellipse(0, 22, cat.fluffy ? 17 : 13, 14, 0, 0, Math.PI * 2);
    ctx.fillStyle = cat.fluffy ? cat.chest : cat.fur;
    ctx.fill();
    outline(ctx, cat.outline);
    if (cat.body) cat.body(ctx);
    else oval(ctx, 0, 19, 8, 8, cat.chest);

    ears(ctx, cat);
    headPath(ctx, cat);
    ctx.fillStyle = cat.fur;
    ctx.fill();
    ctx.save();
    ctx.clip();
    cat.markings(ctx);
    ctx.restore();
    headPath(ctx, cat);
    outline(ctx, cat.outline);

    muzzle(ctx, cat);
    eyes(ctx, cat, time);
    hat(ctx);
  }

  // Лапа на руле.
  function drawPaw(ctx, id, x, y) {
    const cat = CATS[id] || CATS.iriska;
    oval(ctx, x, y, 4.2, 3.6, cat === CATS.alan ? cat.fur : cat.chest);
    outline(ctx, cat.outline);
  }

  root.Cats = { drawCat, drawPaw };
})(this);
