// Сугроб: высоты снега колонками вдоль поверхности. Координата x локальная,
// поэтому сугроб переезжает вместе с окном.
(function (root) {
  'use strict';

  const CELL = 4;

  class Pile {
    constructor(width, maxHeight) {
      this.maxHeight = maxHeight;
      this.heights = new Float32Array(Math.max(1, Math.ceil(width / CELL)));
    }

    resize(width) {
      const size = Math.max(1, Math.ceil(width / CELL));
      if (size === this.heights.length) return;
      const next = new Float32Array(size);
      next.set(this.heights.subarray(0, size));
      this.heights = next;
    }

    heightAt(x) {
      const i = Math.floor(x / CELL);
      return i >= 0 && i < this.heights.length ? this.heights[i] : 0;
    }

    deposit(x, amount, spread = 3) {
      const center = Math.floor(x / CELL);
      for (let d = -spread; d <= spread; d++) {
        const i = center + d;
        if (i < 0 || i >= this.heights.length) continue;
        // у краёв окна снег лежит ниже
        const edge = Math.min(1, (Math.min(i, this.heights.length - 1 - i) + 1) / 6);
        const limit = this.maxHeight * edge;
        const add = amount * (1 - Math.abs(d) / (spread + 1));
        if (this.heights[i] < limit) this.heights[i] = Math.min(limit, this.heights[i] + add);
      }
    }

    // Крутые склоны осыпаются. Проходы в обе стороны, чтобы куча расползалась ровно.
    relax(maxStep = 2.5, rounds = 1) {
      const h = this.heights;
      const slide = (i) => {
        const diff = h[i] - h[i + 1];
        if (Math.abs(diff) <= maxStep) return;
        const move = ((Math.abs(diff) - maxStep) / 2) * Math.sign(diff);
        h[i] -= move;
        h[i + 1] += move;
      };
      for (let r = 0; r < rounds; r++) {
        for (let i = 0; i < h.length - 1; i++) slide(i);
        for (let i = h.length - 2; i >= 0; i--) slide(i);
      }
    }

    // Не даёт сугробу расти выше предела. open — с краёв можно упасть (крыша окна):
    // лишнее у края возвращается как выпавшее. Иначе излишек расходится по соседям.
    settle(open = false) {
      const h = this.heights;
      const spill = { left: 0, right: 0 };
      const limit = this.maxHeight * 2;
      if (open) {
        const last = h.length - 1;
        for (let i = 0; i <= last; i++) {
          const distance = Math.min(i, last - i);
          const extra = h[i] - Math.min(limit, this.maxHeight + distance * 3);
          if (extra <= 0 || distance * 3 >= this.maxHeight) continue;
          h[i] -= extra;
          spill[i <= last - i ? 'left' : 'right'] += extra;
        }
      }
      for (const [start, step] of [[0, 1], [h.length - 1, -1]]) {
        let carry = 0;
        for (let i = start; i >= 0 && i < h.length; i += step) {
          const sum = h[i] + carry;
          h[i] = Math.min(sum, limit);
          carry = sum - h[i];
        }
        if (carry <= 0) break;
        // всё, что дошло до края и не поместилось, уносим на следующий проход
        const edge = step > 0 ? h.length - 1 : 0;
        if (open) spill[step > 0 ? 'right' : 'left'] += carry;
        else if (step > 0) h[edge] += carry;
        if (open) break;
      }
      return spill;
    }

    // Сгребает снег выше level при движении от from к to и складывает его впереди.
    // Возвращает, сколько снега вытолкнуто за левый и правый края.
    push(from, to, level = 0, blade = 10) {
      const spill = { left: 0, right: 0 };
      const dir = Math.sign(to - from);
      if (!dir) return spill;
      const back = Math.floor((from - dir * blade) / CELL);
      const front = Math.floor((to + dir * blade) / CELL);
      const first = Math.max(0, Math.min(back, front));
      const last = Math.min(this.heights.length - 1, Math.max(back, front));
      let carried = 0;
      for (let i = first; i <= last; i++) {
        const extra = this.heights[i] - level;
        if (extra <= 0) continue;
        this.heights[i] = level;
        carried += extra;
      }
      if (carried <= 0) return spill;
      // кучу, насыпанную прошлыми толчками, забираем целиком, чтобы она не росла плоским блоком
      for (let i = front + dir; this.heights[i] > Math.max(level, this.maxHeight); i += dir) {
        carried += this.heights[i] - level;
        this.heights[i] = level;
      }
      const rest = this.pour(front + dir, dir, carried);
      if (rest > 0) spill[dir > 0 ? 'right' : 'left'] = rest;
      return spill;
    }

    // Насыпает снег колонками начиная с cell; возвращает то, что не поместилось до края.
    pour(cell, dir, amount) {
      const limit = this.maxHeight * 2;
      // куча округлая: чем больше снега, тем она выше и шире
      const peak = Math.min(limit, 6 + Math.sqrt(amount));
      const size = Math.max(3, Math.ceil(amount / (peak * 0.64)));
      const weight = (k) => Math.sin((Math.PI * (k + 1)) / (size + 1));
      let sum = 0;
      for (let k = 0; k < size; k++) sum += weight(k);
      const share = amount / sum;
      for (let k = 0; amount > 0.01; k++) {
        const i = cell + dir * k;
        if (i < 0 || i >= this.heights.length) break;
        const want = k < size ? share * weight(k) : amount;
        const add = Math.max(0, Math.min(amount, want, limit - this.heights[i]));
        this.heights[i] += add;
        amount -= add;
      }
      return amount > 0.01 ? amount : 0;
    }

    // Принимает упавший ком целиком, распределяя по соседним колонкам.
    add(x, amount) {
      const last = this.heights.length - 1;
      const center = Math.max(0, Math.min(last, Math.floor(x / CELL)));
      const weights = [1, 2, 3, 2, 1];
      weights.forEach((weight, k) => {
        const i = Math.max(0, Math.min(last, center + k - 2));
        this.heights[i] += (amount * weight) / 9;
      });
    }

    total() {
      return this.heights.reduce((sum, h) => sum + h, 0);
    }

    clear() {
      this.heights.fill(0);
    }
  }

  const api = { Pile, CELL };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Snow = api;
})(this);
