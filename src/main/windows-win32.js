// Список видимых окон Windows сверху вниз (физические пиксели).
const koffi = require('koffi');
const { screen } = require('electron');

const user32 = koffi.load('user32.dll');
const dwmapi = koffi.load('dwmapi.dll');

koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });

const GetTopWindow = user32.func('intptr_t __stdcall GetTopWindow(intptr_t hwnd)');
const GetWindow = user32.func('intptr_t __stdcall GetWindow(intptr_t hwnd, uint32_t cmd)');
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(intptr_t hwnd)');
const IsIconic = user32.func('bool __stdcall IsIconic(intptr_t hwnd)');
const GetWindowLongW = user32.func('long __stdcall GetWindowLongW(intptr_t hwnd, int index)');
const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr_t hwnd, _Out_ uint8_t *name, int max)');
const GetWindowThreadProcessId = user32.func(
  'uint32_t __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32_t *pid)',
);
const GetWindowRect = user32.func('bool __stdcall GetWindowRect(intptr_t hwnd, _Out_ RECT *rect)');
const DwmRect = dwmapi.func(
  'long __stdcall DwmGetWindowAttribute(intptr_t hwnd, uint32_t attr, _Out_ RECT *value, uint32_t size)',
);
const DwmInt = dwmapi.func(
  'long __stdcall DwmGetWindowAttribute(intptr_t hwnd, uint32_t attr, _Out_ int *value, uint32_t size)',
);

const GW_HWNDNEXT = 2;
const GWL_EXSTYLE = -20;
const WS_EX_TRANSPARENT = 0x20;
const WS_EX_TOOLWINDOW = 0x80;
const DWMWA_EXTENDED_FRAME_BOUNDS = 9;
const DWMWA_CLOAKED = 14;
const SYSTEM_CLASSES = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd']);

const nameBuffer = Buffer.alloc(512);

function className(hwnd) {
  const length = GetClassNameW(hwnd, nameBuffer, 256);
  return nameBuffer.toString('utf16le', 0, length * 2);
}

function listWindows() {
  const result = [];
  let hwnd = GetTopWindow(0);
  for (let guard = 0; hwnd && guard < 3000; guard++, hwnd = GetWindow(hwnd, GW_HWNDNEXT)) {
    if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) continue;
    if (GetWindowLongW(hwnd, GWL_EXSTYLE) & (WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT)) continue;
    const pid = [0];
    GetWindowThreadProcessId(hwnd, pid);
    if (pid[0] === process.pid) continue;
    const cloaked = [0];
    if (DwmInt(hwnd, DWMWA_CLOAKED, cloaked, 4) === 0 && cloaked[0]) continue;
    if (SYSTEM_CLASSES.has(className(hwnd))) continue;

    const found = measure(hwnd);
    if (found) result.push(found);
  }
  return result;
}

function measure(hwnd) {
  const rect = {};
  if (DwmRect(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, rect, 16) !== 0 && !GetWindowRect(hwnd, rect)) return null;
  const width = rect.right - rect.left;
  const height = rect.bottom - rect.top;
  if (width < 120 || height < 60) return null;
  const dip = screen.screenToDipRect(null, { x: rect.left, y: rect.top, width, height });
  return { id: String(hwnd), x: dip.x, y: dip.y, w: dip.width, h: dip.height };
}

// Дешёвое обновление положения уже найденных окон — вызывается много чаще полного обхода.
function followWindows(windows) {
  const result = [];
  for (const { id } of windows) {
    const hwnd = Number(id);
    if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) continue;
    const found = measure(hwnd);
    if (found) result.push(found);
  }
  return result;
}

// Без этого таймеры Windows срабатывают не чаще раза в 15 мс, и снег отстаёт от окна.
koffi.load('winmm.dll').func('uint32_t __stdcall timeBeginPeriod(uint32_t period)')(1);

module.exports = { listWindows, followWindows };
