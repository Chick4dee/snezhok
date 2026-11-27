// Снегоуборщик. Дорога общая: экраны выстроены слева направо, и машина
// проезжает их по очереди. Положение ведёт главный процесс, снег чистит каждый экран.
(function (root) {
  'use strict';

  const CELL = typeof module !== 'undefined' ? require('./snow').CELL : root.Snow.CELL;
  const SPEED = 170; // px/с
  const LENGTH = 150; // от отвала до кормы
  const START_AT = 24; // средняя высота сугроба, при которой пора чистить
  const LEFTOVER = 3;

  class Tour {
    constructor() {
      this.active = false;
      this.x = 0; // положение отвала на общей дороге
      this.from = 0; // где отвал был шаг назад
      this.dir = -1;
      this.load = 0;
      this.time = 0;
      this.length = 0;
    }

    start(length) {
      if (this.active) return;
      this.active = true;
      this.dir = -this.dir;
      this.length = length;
      this.x = this.from = this.dir > 0 ? 0 : length;
      this.load = 0;
      this.time = 0;
    }

    update(dt) {
      if (!this.active) return;
      this.time += dt;
      this.from = this.x;
      this.x += this.dir * SPEED * dt;
      // отъезжаем, пока не скроемся целиком
      if (this.dir > 0 ? this.x > this.length + LENGTH : this.x < -LENGTH) this.stop();
    }

    stop() {
      this.active = false;
      this.load = 0;
    }
  }

  // Расчищает колонки, которые отвал прошёл от from до to, и возвращает собранный снег.
  // Нападавшее позади машины не трогает.
  function sweep(pile, from, to) {
    const low = Math.min(from, to) - CELL;
    const high = Math.max(from, to) + CELL;
    const h = pile.heights;
    const first = Math.max(0, Math.floor(low / CELL));
    const last = Math.min(h.length - 1, Math.floor(high / CELL));
    let collected = 0;
    for (let i = first; i <= last; i++) {
      const passed = to > from ? i * CELL <= to : (i + 1) * CELL >= to;
      if (!passed || h[i] <= LEFTOVER) continue;
      collected += h[i] - LEFTOVER;
      h[i] = LEFTOVER;
    }
    return collected;
  }

  const needsPlow = (pile) => pile.total() / pile.heights.length >= START_AT;

  const api = { Tour, sweep, needsPlow, SPEED, LENGTH, LEFTOVER };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Snowplow = api;
})(this);
