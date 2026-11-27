// Список окон macOS сверху вниз (в точках, как координаты Electron).
// Границы окон доступны без разрешения на запись экрана: названия не читаются.
const koffi = require('koffi');

const cf = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
const cg = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');

koffi.struct('CGRect', { x: 'double', y: 'double', width: 'double', height: 'double' });

const CFRelease = cf.func('void CFRelease(void *ref)');
const CFArrayGetCount = cf.func('long CFArrayGetCount(void *array)');
const CFArrayGetValueAtIndex = cf.func('void *CFArrayGetValueAtIndex(void *array, long index)');
const CFDictionaryGetValue = cf.func('void *CFDictionaryGetValue(void *dict, void *key)');
const CFStringCreateWithCString = cf.func(
  'void *CFStringCreateWithCString(void *allocator, const char *text, uint32_t encoding)',
);
const CFNumberGetValue = cf.func('bool CFNumberGetValue(void *number, long type, _Out_ double *value)');
const CGWindowListCopyWindowInfo = cg.func('void *CGWindowListCopyWindowInfo(uint32_t option, uint32_t window)');
const CGRectFromDictionary = cg.func(
  'bool CGRectMakeWithDictionaryRepresentation(void *dict, _Out_ CGRect *rect)',
);

const UTF8 = 0x08000100;
const DOUBLE_TYPE = 13;
const ON_SCREEN_ONLY = 1;
const EXCLUDE_DESKTOP = 16;

const key = (name) => CFStringCreateWithCString(null, name, UTF8);
const KEY_NUMBER = key('kCGWindowNumber');
const KEY_LAYER = key('kCGWindowLayer');
const KEY_ALPHA = key('kCGWindowAlpha');
const KEY_PID = key('kCGWindowOwnerPID');
const KEY_BOUNDS = key('kCGWindowBounds');

function numberIn(dict, k) {
  const ref = CFDictionaryGetValue(dict, k);
  if (!ref) return null;
  const out = [0];
  return CFNumberGetValue(ref, DOUBLE_TYPE, out) ? out[0] : null;
}

function listWindows() {
  const list = CGWindowListCopyWindowInfo(ON_SCREEN_ONLY | EXCLUDE_DESKTOP, 0);
  if (!list) return [];
  const result = [];
  try {
    const count = Number(CFArrayGetCount(list));
    for (let i = 0; i < count; i++) {
      const info = CFArrayGetValueAtIndex(list, i);
      // слой 0 — обычные окна приложений; Dock и строка меню выше
      if (numberIn(info, KEY_LAYER) !== 0) continue;
      if (numberIn(info, KEY_ALPHA) === 0) continue;
      if (numberIn(info, KEY_PID) === process.pid) continue;
      const bounds = CFDictionaryGetValue(info, KEY_BOUNDS);
      const rect = {};
      if (!bounds || !CGRectFromDictionary(bounds, rect)) continue;
      if (rect.width < 120 || rect.height < 60) continue;
      result.push({
        id: String(numberIn(info, KEY_NUMBER)),
        x: rect.x,
        y: rect.y,
        w: rect.width,
        h: rect.height,
      });
    }
  } finally {
    CFRelease(list);
  }
  return result;
}

module.exports = { listWindows };
