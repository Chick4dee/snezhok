// Какие участки верхних краёв окон видны и могут собирать снег.
(function (root) {
  'use strict';

  const MIN_TOP = 40; // выше этого сугроб уезжает за край экрана
  const MIN_SEGMENT = 24;

  function subtract(segments, from, to) {
    const result = [];
    for (const [a, b] of segments) {
      if (to <= a || from >= b) {
        result.push([a, b]);
        continue;
      }
      if (from > a) result.push([a, from]);
      if (to < b) result.push([to, b]);
    }
    return result;
  }

  // windows идут от верхнего к нижнему, координаты относительно оверлея.
  function visibleSurfaces(windows, width, height) {
    const surfaces = [];
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      if (w.y < MIN_TOP || w.y > height - MIN_TOP) continue;
      const from = Math.max(0, w.x);
      const to = Math.min(width, w.x + w.w);
      if (to - from < MIN_SEGMENT) continue;

      let segments = [[from, to]];
      for (let j = 0; j < i && segments.length; j++) {
        const above = windows[j];
        if (above.y <= w.y && above.y + above.h > w.y) {
          segments = subtract(segments, above.x, above.x + above.w);
        }
      }
      segments = segments.filter(([a, b]) => b - a >= MIN_SEGMENT);
      if (segments.length) surfaces.push({ id: String(w.id), x: w.x, y: w.y, w: w.w, segments });
    }
    return surfaces;
  }

  function inSegments(surface, x) {
    return surface.segments.some(([a, b]) => x >= a && x <= b);
  }

  // Точка заслонена окном: снег идёт на фоне рабочего стола, то есть позади окон.
  // Над окном у самого верха экрана (развёрнутым) снежинки только мелькали бы
  // по его шапке, поэтому оно заслоняет и полоску над собой.
  function isCovered(windows, x, y) {
    return windows.some(
      (w) => x >= w.x && x < w.x + w.w && (w.y < MIN_TOP || y > w.y) && y < w.y + w.h,
    );
  }

  const api = { visibleSurfaces, subtract, inSegments, isCovered, MIN_TOP };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Geometry = api;
})(this);
