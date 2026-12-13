'use strict';

const STORAGE_KEY = 'forge_state_v1';
const PHOTO_DB = 'forge_photos_v1';
const PHOTO_STORE = 'photos';

const DEFAULT_PROFILE = {
  name: 'Omar',
  age: 26,
  height: 171,
  startWeight: 115,
  goalWeight: 88,
  calorieTarget: 2350,
  proteinTarget: 185,
  stepTarget: 8000,
  waterTarget: 3,
  sleepTarget: 7,
  trainingPhase: 'foundation',
  prayerCity: '',
  prayerCountry: '',
  prayerLat: null,
  prayerLon: null,
  prayerLabel: '',
  prayerMethod: 3,
  asrSchool: 0,
  quranTarget: 4,
  dhikrTarget: 100,
  ramadanMode: false,
  prayerAlerts: true,
  prayerAlertOffset: 0,
  dhikrAlerts: true,
  dhikrAlertTime: '20:00',
  quranAlerts: true,
  quranAlertTime: '06:30'
};

const RANKS = [
  { min: 1, name: 'Initiate' },
  { min: 5, name: 'Iron' },
  { min: 10, name: 'Bronze' },
  { min: 20, name: 'Silver' },
  { min: 30, name: 'Gold' },
  { min: 40, name: 'Platinum' },
  { min: 50, name: 'Diamond' },
  { min: 70, name: 'Elite' },
  { min: 100, name: 'Legend' }
];

const BOSS_NAMES = ['The Iron Gate', 'The Consistency Gate', 'The Scalebreaker', 'The Grind'];

const ICONS = {
  scale: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path d="M7 3v8M4 3v4a3 3 0 0 0 6 0V3M7 11v10M16 3v18M16 3c3 0 4 2 4 5s-1 5-4 5"/></svg>',
  steps: '<svg viewBox="0 0 24 24"><path d="M8 4c-2 0-3 2-3 5 0 2 1 3 1 5 0 2 1 4 3 4s2-2 2-4c0-2-1-3-1-5 0-2-1-5-2-5ZM17 9c-2 0-3 2-3 4 0 2 1 3 1 5 0 1 .5 2 2 2s2-1 2-3c0-2-1-3-1-4 0-2-1-4-1-4Z"/></svg>',
  water: '<svg viewBox="0 0 24 24"><path d="M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11Z"/></svg>',
  sleep: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4 8.4 8.4 0 1 0 20 14.5Z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3 20 6v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>',
  dumbbell: '<svg viewBox="0 0 24 24"><path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3l1.5-2h7L17 8h3v11H4V8Z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>',
  upload: '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 21h16"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6.2 9.5 4.5 4.5 0 0 0 7 18Z"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></svg>'
};

let state = loadState();
let currentView = 'today';
let chartMetric = 'weight';
let photoCache = [];
let deferredInstallPrompt = null;
let toastQueue = [];
let toastTimer = null;
let toastActive = false;
let pendingLevelUp = null;
let restTimeout = null;

function pad2(value) {
  return String(value).padStart(2, '0');
}

function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseDateKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDays(key, amount) {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}

function todayKey() {
  return dateKey(new Date());
}

function startOfWeekKey(key) {
  const date = parseDateKey(key);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return dateKey(date);
}

function weekDays(key) {
  const start = startOfWeekKey(key);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

function formatDate(key, options = {}) {
  return parseDateKey(key).toLocaleDateString(undefined, options);
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function fmt(value, digits = 0) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '--';
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}

function escAttr(value) {
  return esc(value).replace(/`/g, '&#96;');
}

function icon(name) {
  return ICONS[name] || '';
}

function debounce(fn, wait) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

function defaultState() {
  return {
    version: 1,
    initialized: false,
    createdAt: new Date().toISOString(),
    profile: { ...DEFAULT_PROFILE },
    days: {},
    measurements: [],
    xpEvents: [],
    achievements: {},
    prs: {},
    weeklyBosses: {},
    tasks: [],
    settings: {}
  };
}

function mergeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    profile: { ...base.profile, ...(raw.profile || {}) },
    days: raw.days && typeof raw.days === 'object' ? raw.days : {},
    measurements: Array.isArray(raw.measurements) ? raw.measurements : [],
    xpEvents: Array.isArray(raw.xpEvents) ? raw.xpEvents : [],
    achievements: raw.achievements && typeof raw.achievements === 'object' ? raw.achievements : {},
    prs: raw.prs && typeof raw.prs === 'object' ? raw.prs : {},
    weeklyBosses: raw.weeklyBosses && typeof raw.weeklyBosses === 'object' ? raw.weeklyBosses : {},
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    settings: raw.settings && typeof raw.settings === 'object' ? raw.settings : {}
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return mergeState(JSON.parse(raw));
  } catch (error) {
    console.error('Could not load Forge state.', error);
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (typeof scheduleCloudSync === 'function') scheduleCloudSync();
  } catch (error) {
    console.error('Could not save Forge state.', error);
    notify('Could not save. Storage may be full.', 'red');
  }
}

function defaultDeen() {
  return {
    prayers: {
      fajr: { done: false, jamaah: false },
      dhuhr: { done: false, jamaah: false },
      asr: { done: false, jamaah: false },
      maghrib: { done: false, jamaah: false },
      isha: { done: false, jamaah: false }
    },
    quranPages: null,
    quranNote: '',
    dhikrMorning: false,
    dhikrEvening: false,
    dhikrSleep: false,
    dhikrCount: 0,
    sadaqah: false,
    sadaqahAmount: null,
    fasting: false,
    fastingType: '',
    study: false,
    masjid: false,
    jumuah: false,
    taraweeh: false,
    halal: false,
    fajrWake: false,
    character: {
      honesty: false,
      patience: false,
      anger: false,
      parents: false,
      tongue: false
    },
    reflection: '',
    intention: '',
    updatedAt: 0
  };
}

function ensureDeen(day) {
  if (!day.deen || typeof day.deen !== 'object') day.deen = defaultDeen();
  const base = defaultDeen();
  day.deen.prayers = { ...base.prayers, ...(day.deen.prayers || {}) };
  day.deen.character = { ...base.character, ...(day.deen.character || {}) };
  return day.deen;
}

function touchDeen(day) {
  const deen = ensureDeen(day);
  deen.updatedAt = Date.now();
  day.updatedAt = Date.now();
}

function ensureDay(date = todayKey()) {
  if (!state.days[date]) {
    state.days[date] = {
      date,
      weight: null,
      calories: null,
      protein: null,
      steps: null,
      water: null,
      sleep: null,
      waist: null,
      bodyFat: null,
      notes: '',
      workout: null,
      deen: defaultDeen(),
      tasks: {},
      diary: null,
      updatedAt: Date.now()
    };
  }
  ensureDeen(state.days[date]);
  if (!state.days[date].tasks || typeof state.days[date].tasks !== 'object') {
    state.days[date].tasks = {};
  }
  if (state.days[date].diary === undefined) {
    state.days[date].diary = null;
  }
  return state.days[date];
}

function allDays() {
  return Object.values(state.days)
    .filter((day) => day && day.date)
    .sort((left, right) => left.date.localeCompare(right.date));
}

function hasDeenLog(day) {
  if (!day || !day.deen) return false;
  const deen = day.deen;
  return Object.values(deen.prayers || {}).some((prayer) => prayer && prayer.done) ||
    Number(deen.quranPages) > 0 ||
    Number(deen.dhikrCount) > 0 ||
    deen.dhikrMorning || deen.dhikrEvening || deen.dhikrSleep ||
    deen.sadaqah || deen.fasting || deen.study || deen.masjid || deen.jumuah || deen.taraweeh ||
    deen.halal || deen.fajrWake ||
    Object.values(deen.character || {}).some(Boolean) ||
    Boolean(deen.reflection && deen.reflection.trim()) ||
    Boolean(deen.intention && deen.intention.trim());
}

function hasLog(date) {
  const day = state.days[date];
  if (!day) return false;
  return ['weight', 'calories', 'protein', 'steps', 'water', 'sleep', 'waist', 'bodyFat'].some(
    (key) => day[key] !== null && day[key] !== undefined && day[key] !== ''
  ) || Boolean(day.workout && day.workout.completed) || hasDeenLog(day) ||
    Boolean(day.tasks && Object.values(day.tasks).some((entry) => entry && entry.done)) ||
    Boolean(day.diary && day.diary.text && day.diary.text.trim()) ||
    Boolean(day.notes && day.notes.trim());
}

function computeStreak() {
  let cursor = todayKey();
  if (!hasLog(cursor)) cursor = addDays(cursor, -1);
  let streak = 0;
  while (hasLog(cursor) && streak < 3650) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function currentWeight() {
  const days = allDays();
  for (let index = days.length - 1; index >= 0; index -= 1) {
    if (days[index].weight !== null && days[index].weight !== undefined) {
      return { value: Number(days[index].weight), date: days[index].date };
    }
  }
  return { value: Number(state.profile.startWeight) || 0, date: null };
}

function latestMeasurement(field) {
  const sorted = state.measurements
    .filter((entry) => entry && entry[field] !== null && entry[field] !== undefined)
    .sort((left, right) => left.date.localeCompare(right.date));
  if (!sorted.length) return null;
  const latest = sorted[sorted.length - 1];
  return { value: Number(latest[field]), date: latest.date };
}

function totalWorkouts() {
  return allDays().filter((day) => day.workout && day.workout.completed).length;
}

function totalSteps() {
  return allDays().reduce((sum, day) => sum + (Number(day.steps) || 0), 0);
}

function totalProteinDays() {
  return allDays().filter((day) => (Number(day.protein) || 0) >= Number(state.profile.proteinTarget)).length;
}

function currentLoss() {
  return (Number(state.profile.startWeight) || 0) - currentWeight().value;
}

function bossCount() {
  return Object.values(state.weeklyBosses).filter((boss) => boss && boss.completed).length;
}

function recordMeasurement(date, values) {
  const clean = {};
  ['weight', 'waist', 'bodyFat'].forEach((key) => {
    if (values[key] !== null && values[key] !== undefined) clean[key] = Number(values[key]);
  });
  if (!Object.keys(clean).length) return;
  let entry = state.measurements.find((measurement) => measurement.date === date);
  if (!entry) {
    entry = { date };
    state.measurements.push(entry);
  }
  Object.assign(entry, clean);
  entry.updatedAt = Date.now();
}

function notify(message, type = '') {
  toastQueue.push({ message, type });
  if (!toastActive) nextToast();
}

function nextToast() {
  if (!toastQueue.length) {
    toastActive = false;
    return;
  }
  toastActive = true;
  const item = toastQueue.shift();
  const element = document.getElementById('toast');
  if (!element) {
    toastActive = false;
    return;
  }
  element.textContent = item.message;
  element.className = `toast show ${item.type || ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    element.className = `toast ${item.type || ''}`;
    setTimeout(nextToast, 140);
  }, 2300);
}
