const { app, BrowserWindow, Menu, Tray, ipcMain, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { createTrayIcon } = require('./tray-icon');
const { Tour } = require('../shared/plow');

const isMac = process.platform === 'darwin';
// Проверочный запуск: SNEZHOK_SMOKE=<папка> — сохранить снимки оверлеев и выйти.
const smokeDir = process.env.SNEZHOK_SMOKE;
// свой профиль, чтобы проверка не мешала уже запущенному приложению
if (smokeDir) app.setPath('userData', path.join(smokeDir, 'profile'));

const defaults = { paused: false, intensity: 'normal', wind: 'calm', garlands: true, cat: 'iriska' };
let settings = { ...defaults };
let overlays = []; // { win, display, sent }
let tray = null;
let windowSource = null;
let windowSourceError = null;
let lastWindows = [];
const tour = new Tour();
let tourClock = 0;

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  try {
    settings = { ...defaults, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')), paused: false };
  } catch {
    settings = { ...defaults };
  }
}

function change(patch) {
  Object.assign(settings, patch);
  try {
    fs.writeFileSync(settingsFile(), JSON.stringify(settings));
  } catch (error) {
    console.error('Настройки не сохранены:', error.message);
  }
  send('settings', settings);
  buildMenu();
}

function send(channel, data) {
  for (const { win } of overlays) {
    if (!win.isDestroyed()) win.webContents.send(channel, data);
  }
}

function createOverlay(display) {
  const { x, y, width, height } = display.bounds;
  const win = new BrowserWindow({
    x,
    y,
    width,
    // на пиксель ниже экрана, иначе Windows считает окно полноэкранным
    height: isMac ? height : height - 1,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    enableLargerThanScreen: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      backgroundThrottling: false,
    },
  });
  const overlay = { win, display, sent: '' };
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  if (isMac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true });
  win.webContents.on('console-message', (event) => {
    if (smokeDir || event.level === 'error') console.log('[overlay]', event.message);
  });
  win.once('ready-to-show', () => win.showInactive());
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'), smokeDir ? { query: { demo: '1' } } : {});
  return overlay;
}

// Экраны в том порядке, в котором их проезжает уборщик.
const road = () =>
  overlays
    .filter((o) => !o.win.isDestroyed())
    .sort((a, b) => a.display.bounds.x - b.display.bounds.x || a.display.bounds.y - b.display.bounds.y);

function startTour() {
  if (tour.active || settings.paused) return;
  tour.start(road().reduce((sum, o) => sum + o.win.getBounds().width, 0));
  tourClock = performance.now();
}

function sendTour() {
  let offset = 0;
  for (const { win } of road()) {
    const { x, from, dir, load, time, active } = tour;
    win.webContents.send('plow', { active, x: x - offset, from: from - offset, dir, load, time });
    offset += win.getBounds().width;
  }
}

function driveTour() {
  if (!tour.active) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - tourClock) / 1000);
  tourClock = now;
  if (settings.paused) return;
  tour.update(dt);
  sendTour();
}

function rebuildOverlays() {
  tour.stop();
  overlays.forEach((o) => o.win.destroy());
  overlays = screen.getAllDisplays().map(createOverlay);
}

// Рабочая область и окна в координатах конкретного оверлея.
function sceneFor(overlay) {
  const origin = overlay.win.getBounds();
  const bounds = overlay.display.bounds;
  // Dock на Mac уже экрана, и сугроб на его высоте висел бы по бокам в воздухе,
  // поэтому там снег лежит по самому низу. Панель задач Windows — во всю ширину.
  const ground = isMac ? bounds : overlay.display.workArea;  const windows = lastWindows
    .map((w) => ({ ...w, x: w.x - origin.x, y: w.y - origin.y }))
    .filter((w) => w.x < origin.width && w.x + w.w > 0 && w.y < origin.height && w.y + w.h > 0);
  const front = lastWindows.find((w) => overlaps(w, bounds));
  return {
    floor: ground.y + ground.height - origin.y,
    windows,
    // верхнее окно закрывает весь экран — игра или видео, не мешаем
    fullscreen: Boolean(front && covers(front, bounds)),
  };
}

const overlaps = (w, r) => w.x < r.x + r.width && w.x + w.w > r.x && w.y < r.y + r.height && w.y + w.h > r.y;
const covers = (w, r) => w.x <= r.x && w.y <= r.y && w.x + w.w >= r.x + r.width && w.y + w.h >= r.y + r.height;

function readWindows(read) {
  try {
    lastWindows = read();
  } catch (error) {
    windowSourceError = error.message;
    console.error('Не удалось получить окна:', error.message);
    windowSource = null;
    lastWindows = [];
    buildMenu();
  }
}

// onlyChanges: частые вызовы шлют сцену, только если что-то сдвинулось.
function sendScenes(onlyChanges) {
  for (const overlay of overlays) {
    if (overlay.win.isDestroyed()) continue;
    const scene = sceneFor(overlay);
    const text = JSON.stringify(scene);
    if (onlyChanges && text === overlay.sent) continue;
    overlay.sent = text;
    overlay.win.webContents.send('scene', scene);
  }
}

// Полный обход: какие окна есть и в каком порядке.
function pollWindows() {
  if (smokeDir) {
    const { x, y } = screen.getAllDisplays()[0].bounds;
    lastWindows = [
      { id: 'a', x: x + 800, y: y + 250, w: 500, h: 300 },
      { id: 'b', x: x + 250, y: y + 400, w: 800, h: 350 },
    ];
  } else if (windowSource && !settings.paused) {
    readWindows(() => windowSource.listWindows());
  }
  sendScenes(false);
}

// Только положение: чтобы снег и гирлянды не отставали от перетаскиваемого окна.
function followWindows() {
  if (smokeDir || settings.paused || !windowSource) return;
  readWindows(() => windowSource.followWindows(lastWindows));
  sendScenes(true);
}

function pollCursor() {
  if (settings.paused || smokeDir) return;
  const point = screen.getCursorScreenPoint();
  for (const { win } of overlays) {
    if (win.isDestroyed()) continue;
    const origin = win.getBounds();
    win.webContents.send('cursor', { x: point.x - origin.x, y: point.y - origin.y });
  }
}

function buildMenu() {
  if (!tray) return;
  const radio = (key, value, label) => ({
    label,
    type: 'radio',
    checked: settings[key] === value,
    click: () => change({ [key]: value }),
  });
  const check = (key, label) => ({
    label,
    type: 'checkbox',
    checked: settings[key],
    click: (item) => change({ [key]: item.checked }),
  });
  const items = [
    { label: settings.paused ? 'Продолжить' : 'Пауза', click: () => change({ paused: !settings.paused }) },
    { type: 'separator' },
    {
      label: 'Снегопад',
      submenu: [
        radio('intensity', 'light', 'Лёгкий'),
        radio('intensity', 'normal', 'Ровный'),
        radio('intensity', 'blizzard', 'Метель'),
      ],
    },
    {
      label: 'Ветер',
      submenu: [radio('wind', 'left', 'Влево'), radio('wind', 'calm', 'Тихо'), radio('wind', 'right', 'Вправо')],
    },
    check('garlands', 'Гирлянды на окнах'),
    {
      label: 'Кот в кабине',
      submenu: [radio('cat', 'iriska', 'Ириска'), radio('cat', 'alan', 'Алан'), radio('cat', 'muska', 'Муська')],
    },
    { label: 'Позвать снегоуборщика', click: startTour },
    { label: 'Убрать весь снег', click: () => send('clear') },
  ];
  if (app.isPackaged) {
    items.push({
      label: 'Запускать вместе с компьютером',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }),
    });
  }
  if (windowSourceError) items.push({ label: 'Окна не определяются, снег только внизу', enabled: false });
  items.push({ type: 'separator' }, { label: 'Выйти', click: () => app.quit() });
  tray.setContextMenu(Menu.buildFromTemplate(items));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Проводит курсором по сугробу, вызывает уборщика и сохраняет снимки.
async function smoke() {
  const [first] = overlays;
  const state = () => first.win.webContents.executeJavaScript('debugState()');
  const shot = async (overlay, name) =>
    fs.writeFileSync(path.join(smokeDir, name), (await overlay.win.webContents.capturePage()).toPNG());

  await sleep(3000);
  console.log('before push', JSON.stringify(await state()));
  for (let x = 760; x >= 200; x -= 8) {
    first.win.webContents.send('cursor', { x, y: 399 });
    await sleep(25);
    // кадр посреди толчка и кадр с осыпающимся снегом
    if (x === 400) await shot(first, 'pushing.png');
    if (x === 224) await shot(first, 'falling.png');
  }
  console.log('after push', JSON.stringify(await state()));
  await sleep(1500);
  console.log('after fall', JSON.stringify(await state()));
  await shot(first, 'pushed.png');

  // много снега вплотную к краю экрана
  const sweepFloor = async (from, to) => {
    const y = sceneFor(first).floor - 2;
    for (let x = from; x !== to; x += Math.sign(to - from) * 10) {
      first.win.webContents.send('cursor', { x, y });
      await sleep(18);
    }
  };
  for (let i = 0; i < 3; i++) await sweepFloor(900 - i * 150, 0);
  await sleep(500);
  console.log('floor heap', JSON.stringify(await state()));
  await shot(first, 'heap.png');

  // уборщик на стыке первого и второго экрана дороги
  startTour();
  const [left, right] = road();
  const joint = left.win.getBounds().width + 40;
  while (tour.active && tour.x < joint) await sleep(10);
  if (right) {
    await Promise.all([shot(left, 'joint-left.png'), shot(right, 'joint-right.png')]);
    console.log(`joint at ${Math.round(tour.x)} of ${tour.length}, load ${Math.round(tour.load)}`);
  }
  while (tour.active) await sleep(200);
  console.log('plow done', JSON.stringify(await state()));

  if (windowSource) {
    let start = performance.now();
    const found = windowSource.listWindows();
    console.log(`full scan ${(performance.now() - start).toFixed(2)} ms, windows ${found.length}`);
    if (windowSource.followWindows) {
      start = performance.now();
      for (let i = 0; i < 100; i++) windowSource.followWindows(found);
      console.log(`follow ${((performance.now() - start) / 100).toFixed(3)} ms`);
    }
    let ticks = 0;
    const timer = setInterval(() => ticks++, 8);
    await sleep(1000);
    clearInterval(timer);
    console.log(`follow timer ticks per second: ${ticks}`);
  }
  app.quit();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(() => {
    if (isMac) app.dock.hide();
    loadSettings();
    try {
      if (isMac) windowSource = require('./windows-darwin');
      else if (process.platform === 'win32') windowSource = require('./windows-win32');
    } catch (error) {
      windowSourceError = error.message;
      console.error('Окна не определяются:', error.message);
    }

    ipcMain.handle('settings', () => settings);
    ipcMain.on('need-plow', startTour);
    ipcMain.on('collected', (_event, amount) => {
      if (tour.active) tour.load += amount;
    });

    rebuildOverlays();
    tray = new Tray(createTrayIcon());
    tray.setToolTip('Снежок');
    buildMenu();

    for (const name of ['display-added', 'display-removed', 'display-metrics-changed']) {
      screen.on(name, rebuildOverlays);
    }
    setInterval(pollCursor, 16);
    setInterval(driveTour, 16);
    // на Mac окна дёшево читаются только общим списком, на Windows есть быстрый путь
    setInterval(pollWindows, isMac ? 16 : 120);
    if (windowSource?.followWindows) setInterval(followWindows, 8);
    // панель задач Windows умеет всплывать поверх
    if (!isMac) setInterval(() => overlays.forEach((o) => o.win.isDestroyed() || o.win.moveTop()), 2000);
    if (smokeDir) smoke();
  });

  app.on('window-all-closed', () => {});
}
