const test = require('node:test');
const assert = require('node:assert');
const { visibleSurfaces, isCovered } = require('../src/shared/geometry');
const { Pile } = require('../src/shared/snow');
const { Tour, sweep, needsPlow, LEFTOVER } = require('../src/shared/plow');

test('верхнее окно закрывает часть края нижнего', () => {
  const s = visibleSurfaces(
    [
      { id: 1, x: 200, y: 100, w: 200, h: 400 },
      { id: 2, x: 100, y: 200, w: 500, h: 300 },
    ],
    1000, 800,
  );
  assert.deepStrictEqual(s.find((i) => i.id === '2').segments, [[100, 200], [400, 600]]);
});

test('развёрнутое окно не собирает снег, но закрывает окна под ним', () => {
  const s = visibleSurfaces(
    [
      { id: 1, x: 0, y: 0, w: 1000, h: 800 },
      { id: 2, x: 100, y: 200, w: 500, h: 300 },
    ],
    1000, 800,
  );
  assert.deepStrictEqual(s, []);
});

test('сугроб растёт, но не выше предела, и сгребается', () => {
  const pile = new Pile(400, 20);
  for (let i = 0; i < 500; i++) pile.deposit(200, 1);
  assert.ok(pile.heightAt(200) > 19 && pile.heightAt(200) <= 20);
  pile.push(150, 250);
  assert.strictEqual(pile.heightAt(200), 0);
});

test('изменение ширины окна сохраняет снег', () => {
  const pile = new Pile(400, 20);
  pile.deposit(100, 5);
  const before = pile.heightAt(100);
  pile.resize(800);
  assert.strictEqual(pile.heightAt(100), before);
});

const filled = (width, height) => {
  const pile = new Pile(width, 20);
  pile.heights.fill(height);
  return pile;
};

test('толкаемый снег не пропадает, а копится впереди', () => {
  const pile = filled(400, 10);
  const before = pile.total();
  const spill = pile.push(100, 200);
  assert.deepStrictEqual(spill, { left: 0, right: 0 });
  assert.ok(Math.abs(pile.total() - before) < 0.01);
  assert.strictEqual(pile.heightAt(150), 0);
  assert.ok(pile.heightAt(220) > 10);
});

test('снег, столкнутый за край, возвращается как выпавший за этот край', () => {
  const pile = filled(200, 15);
  const before = pile.total();
  const spill = pile.push(40, 0);
  assert.ok(spill.left > 0 && spill.right === 0);
  assert.ok(Math.abs(pile.total() + spill.left - before) < 0.01);
});

test('курсор выше основания снимает только верхушку', () => {
  const pile = filled(400, 10);
  pile.push(100, 200, 6);
  assert.strictEqual(pile.heightAt(150), 6);
});

test('упавший ком добавляется целиком даже у края', () => {
  const pile = new Pile(200, 20);
  pile.add(0, 90);
  assert.ok(Math.abs(pile.total() - 90) < 0.01);
});

test('уборщик нужен только при высоком сугробе', () => {
  assert.ok(!needsPlow(filled(1000, 10)));
  assert.ok(needsPlow(filled(1000, 30)));
});

test('уборщик проезжает все экраны в обе стороны и расчищает каждый', () => {
  const tour = new Tour();
  for (const dir of [1, -1]) {
    const screens = [filled(1000, 30), filled(600, 30)];
    tour.start(1600);
    assert.strictEqual(tour.dir, dir);
    let collected = 0;
    for (let i = 0; i < 900 && tour.active; i++) {
      tour.update(1 / 60);
      collected += sweep(screens[0], tour.from, tour.x) + sweep(screens[1], tour.from - 1000, tour.x - 1000);
    }
    assert.ok(!tour.active);
    assert.ok(screens.every((p) => p.heights.every((h) => h <= LEFTOVER)));
    assert.strictEqual(collected, (250 + 150) * (30 - LEFTOVER));
  }
});
test('долгое толкание даёт округлую кучу и не теряет снег', () => {
  const pile = filled(800, 12);
  const before = pile.total();
  let lost = 0;
  for (let x = 40; x < 400; x += 6) lost += pile.push(x, x + 6).right;
  assert.ok(Math.abs(pile.total() + lost - before) < 0.1);
  const peak = Math.max(...pile.heights);
  assert.ok(pile.heights.filter((h) => h > peak - 0.5).length < 12);
});

test('на крыше окна лишний снег осыпается с края, а не растёт столбом', () => {
  const pile = new Pile(400, 20);
  pile.add(0, 3000);
  const before = pile.total();
  let lost = 0;
  for (let i = 0; i < 60; i++) {
    pile.relax();
    const spill = pile.settle(true);
    lost += spill.left + spill.right;
  }
  assert.ok(Math.max(...pile.heights) <= 40.01);
  assert.ok(pile.heightAt(0) <= 22);
  assert.ok(lost > 0 && Math.abs(pile.total() + lost - before) < 0.1);
});

test('внизу экрана большой объём расползается и не пропадает', () => {
  for (const x of [0, 400, 799]) {
    const pile = new Pile(800, 55);
    pile.add(x, 8000);
    for (let i = 0; i < 60; i++) {
      pile.relax();
      pile.settle();
    }
    assert.ok(Math.max(...pile.heights) <= 111);
    assert.ok(Math.abs(pile.total() - 8000) < 0.5);
  }
});

test('куча ниже курсора не вырастает из воздуха', () => {
  const pile = new Pile(400, 20);
  pile.heights.fill(25);
  const before = pile.total();
  const spill = pile.push(100, 140, 32);
  assert.ok(Math.abs(pile.total() + spill.left + spill.right - before) < 0.1);
});

test('летящий снег заслоняется окнами и виден на рабочем столе', () => {
  const windows = [{ x: 100, y: 200, w: 300, h: 150 }];
  assert.ok(isCovered(windows, 250, 260));
  for (const [x, y] of [[250, 199], [50, 260], [450, 260], [250, 360]]) assert.ok(!isCovered(windows, x, y));
});

test('развёрнутое окно прячет снег и у самого верхнего края', () => {
  // y = 0 на Windows, ниже строки меню на Mac; новые снежинки появляются выше экрана
  for (const top of [0, 25, 38]) {
    const windows = [{ x: 0, y: top, w: 1000, h: 750 }];
    for (const y of [-10, -1, 0, 5, top, top + 1, 400]) assert.ok(isCovered(windows, 500, y), `${top}/${y}`);
    assert.ok(!isCovered(windows, 500, 795));
  }
});
