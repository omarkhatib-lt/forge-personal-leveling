'use strict';

const PRAYER_CACHE_KEY = 'forge_prayer_cache_v1';
const PRAYER_NAMES = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_LABELS = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha'
};

const PRAYER_METHODS = [
  { value: 3, label: 'Muslim World League' },
  { value: 2, label: 'ISNA (North America)' },
  { value: 1, label: 'University of Karachi' },
  { value: 4, label: 'Umm al-Qura, Makkah' },
  { value: 5, label: 'Egyptian Authority' },
  { value: 8, label: 'Gulf Region' },
  { value: 9, label: 'Kuwait' },
  { value: 10, label: 'Qatar' },
  { value: 13, label: 'Diyanet (Turkey)' },
  { value: 15, label: 'Moonsighting Committee' },
  { value: 16, label: 'Dubai' },
  { value: 17, label: 'JAKIM (Malaysia)' },
  { value: 20, label: 'Kemenag (Indonesia)' },
  { value: 23, label: 'Jordan' },
  { value: 0, label: 'Shia Ithna-Ashari' }
];

const CHARACTER_ITEMS = [
  { key: 'honesty', label: 'Honesty' },
  { key: 'patience', label: 'Patience' },
  { key: 'anger', label: 'Anger control' },
  { key: 'parents', label: 'Parents / family' },
  { key: 'tongue', label: 'Guarding the tongue' }
];

let prayerState = {
  data: null,
  loading: false,
  error: '',
  key: ''
};

let lastPrayerClockDate = todayKey();

function prayerCacheKey() {
  const profile = state.profile;
  const location = profile.prayerLat !== null && profile.prayerLon !== null
    ? `coords:${Number(profile.prayerLat).toFixed(4)},${Number(profile.prayerLon).toFixed(4)}`
    : `city:${profile.prayerCity || ''},${profile.prayerCountry || ''}`;
  return `${todayKey()}|${location}|${profile.prayerMethod || 3}|${profile.asrSchool || 0}`;
}

function readPrayerCache() {
  try {
    const raw = localStorage.getItem(PRAYER_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function writePrayerCache(key, data) {
  try {
    localStorage.setItem(PRAYER_CACHE_KEY, JSON.stringify({ key, data }));
  } catch (error) {
    console.error('Could not cache prayer times.', error);
  }
}

function hydratePrayerCache() {
  if (prayerState.data && prayerState.key === prayerCacheKey()) return;
  const cache = readPrayerCache();
  if (cache && cache.key === prayerCacheKey() && cache.data) {
    prayerState.data = cache.data;
    prayerState.key = cache.key;
    prayerState.error = '';
  }
}

function prayerLocationReady() {
  const profile = state.profile;
  return (profile.prayerLat !== null && profile.prayerLon !== null) ||
    Boolean(profile.prayerCity && profile.prayerCountry);
}

function prayerLocationLabel() {
  const profile = state.profile;
  if (profile.prayerLabel) return profile.prayerLabel;
  if (profile.prayerLat !== null && profile.prayerLon !== null) return 'Current location';
  if (profile.prayerCity) return `${profile.prayerCity}${profile.prayerCountry ? `, ${profile.prayerCountry}` : ''}`;
  return 'Location not set';
}

function prayerMethodLabel() {
  const method = PRAYER_METHODS.find((item) => Number(item.value) === Number(state.profile.prayerMethod));
  return method ? method.label : 'Muslim World League';
}

function hijriParts(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric'
    }).formatToParts(date);
    const result = {};
    parts.forEach((part) => {
      if (part.type !== 'literal') result[part.type] = part.value;
    });
    return {
      day: Number(result.day),
      month: Number(result.month),
      year: Number(result.year)
    };
  } catch (error) {
    return null;
  }
}

function hijriLabel(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date);
  } catch (error) {
    return 'Hijri date unavailable';
  }
}

function ramadanActive() {
  const hijri = hijriParts();
  return Boolean(state.profile.ramadanMode || (hijri && hijri.month === 9));
}

function fastingSuggestion() {
  const date = new Date();
  const hijri = hijriParts(date);
  if (!hijri) return '';
  if (hijri.month === 9) return 'Ramadan';
  if (hijri.month === 1 && hijri.day === 10) return 'Ashura';
  if (hijri.month === 12 && hijri.day === 9) return 'Day of Arafah';
  if ([13, 14, 15].includes(hijri.day)) return 'Ayyam al-Bid';
  if (date.getDay() === 1) return 'Monday';
  if (date.getDay() === 4) return 'Thursday';
  return '';
}

function prayerDateString() {
  const date = new Date();
  return `${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${date.getFullYear()}`;
}

async function ensurePrayerTimes(force = false) {
  if (!prayerLocationReady()) return null;
  hydratePrayerCache();
  const key = prayerCacheKey();
  if (!force && prayerState.data && prayerState.key === key) return prayerState.data;
  if (prayerState.loading) return null;

  prayerState.loading = true;
  prayerState.error = '';
  try {
    const profile = state.profile;
    const date = prayerDateString();
    let url;
    if (profile.prayerLat !== null && profile.prayerLon !== null) {
      url = `https://api.aladhan.com/v1/timings/${date}?latitude=${encodeURIComponent(profile.prayerLat)}&longitude=${encodeURIComponent(profile.prayerLon)}&method=${encodeURIComponent(profile.prayerMethod || 3)}&school=${encodeURIComponent(profile.asrSchool || 0)}`;
    } else {
      url = `https://api.aladhan.com/v1/timingsByCity/${date}?city=${encodeURIComponent(profile.prayerCity)}&country=${encodeURIComponent(profile.prayerCountry)}&method=${encodeURIComponent(profile.prayerMethod || 3)}&school=${encodeURIComponent(profile.asrSchool || 0)}`;
    }
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Prayer times request failed (${response.status}).`);
    const json = await response.json();
    if (!json || !json.data || !json.data.timings) throw new Error('Prayer times response was empty.');
    const data = {
      timings: json.data.timings,
      meta: json.data.meta || {},
      date: json.data.date || {},
      fetchedAt: Date.now()
    };
    prayerState.data = data;
    prayerState.key = key;
    prayerState.error = '';
    writePrayerCache(key, data);
    updateDeenClocks();
    if (typeof scheduleNextPrayerAlert === 'function') scheduleNextPrayerAlert();
    if (currentView === 'deen') renderDeen();
    if (currentView === 'today') renderToday();
    return data;
  } catch (error) {
    console.error('Could not load prayer times.', error);
    prayerState.error = 'Could not load prayer times. Check your connection or location.';
    if (currentView === 'deen') renderDeen();
    if (currentView === 'today') renderToday();
    return null;
  } finally {
    prayerState.loading = false;
  }
}

function currentMinutesInZone(timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
    const minute = Number(parts.find((part) => part.type === 'minute')?.value || 0);
    return hour * 60 + minute;
  } catch (error) {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }
}

function prayerMinutes(timeString) {
  const [hours, minutes] = String(timeString || '').split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

function nextPrayerInfo() {
  const data = prayerState.data;
  if (!data || !data.timings) return null;
  const timeZone = data.meta && data.meta.timezone ? data.meta.timezone : undefined;
  const now = currentMinutesInZone(timeZone);
  for (const key of PRAYER_NAMES) {
    const minutes = prayerMinutes(data.timings[PRAYER_LABELS[key]] || data.timings[key]);
    if (minutes !== null && minutes > now) {
      return {
        key,
        label: PRAYER_LABELS[key],
        time: data.timings[PRAYER_LABELS[key]] || data.timings[key],
        minutes: minutes - now,
        tomorrow: false
      };
    }
  }
  const fajrTime = data.timings.Fajr;
  const fajrMinutes = prayerMinutes(fajrTime);
  return {
    key: 'fajr',
    label: 'Fajr',
    time: fajrTime,
    minutes: (24 * 60 - now) + (fajrMinutes || 0),
    tomorrow: true
  };
}

function formatPrayerTime(timeString) {
  const minutes = prayerMinutes(timeString);
  if (minutes === null) return '--';
  const hour24 = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const hour12 = ((hour24 + 11) % 12) + 1;
  const suffix = hour24 < 12 ? 'AM' : 'PM';
  return `${hour12}:${pad2(minute)} ${suffix}`;
}

function formatCountdown(minutes) {
  const value = Math.max(0, Math.round(minutes));
  if (value >= 60) return `${Math.floor(value / 60)}h ${value % 60}m`;
  return `${value}m`;
}

function nextPrayerText() {
  const next = nextPrayerInfo();
  if (!next) return 'Prayer times not set';
  return `${next.tomorrow ? 'Tomorrow ' : ''}${next.label} in ${formatCountdown(next.minutes)}`;
}

function updateDeenClocks() {
  const text = nextPrayerText();
  document.querySelectorAll('[data-next-prayer]').forEach((element) => {
    element.textContent = text;
  });
  const hijri = hijriLabel();
  document.querySelectorAll('[data-hijri-date]').forEach((element) => {
    element.textContent = hijri;
  });
  if (prayerState.data && prayerState.key !== prayerCacheKey()) {
    ensurePrayerTimes(true);
  }
}

function qiblaBearing(latitude, longitude) {
  if (latitude === null || latitude === undefined || latitude === '' ||
      longitude === null || longitude === undefined || longitude === '') return null;
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const kaabaLat = 21.4225;
  const kaabaLon = 39.8262;
  const phi1 = (lat * Math.PI) / 180;
  const phi2 = (kaabaLat * Math.PI) / 180;
  const deltaLon = ((kaabaLon - lon) * Math.PI) / 180;
  const y = Math.sin(deltaLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

function prayerCount(deen) {
  return PRAYER_NAMES.filter((key) => deen.prayers && deen.prayers[key] && deen.prayers[key].done).length;
}

function deenCheckbox(flag, label, checked, hint = '') {
  return `
    <label class="check-line ${checked ? 'checked' : ''}">
      <input type="checkbox" data-deen-flag="${escAttr(flag)}" ${checked ? 'checked' : ''}>
      <span>${esc(label)}</span>
      ${hint ? `<small>${esc(hint)}</small>` : ''}
    </label>
  `;
}

function prayerRowsHTML(deen, data) {
  return PRAYER_NAMES.map((key) => {
    const label = PRAYER_LABELS[key];
    const prayer = (deen.prayers && deen.prayers[key]) || {};
    const time = data && data.timings ? (data.timings[label] || data.timings[key]) : '';
    return `
      <div class="prayer-row ${prayer.done ? 'done' : ''}">
        <button type="button" class="prayer-check" data-action="prayer-toggle" data-prayer="${key}" aria-label="Toggle ${label}">
          ${prayer.done ? icon('check') : ''}
        </button>
        <div class="prayer-main">
          <strong>${label}</strong>
          <span>${time ? formatPrayerTime(time) : '--'}</span>
        </div>
        <button type="button" class="jamaah-btn ${prayer.jamaah ? 'on' : ''}" data-action="prayer-jamaah" data-prayer="${key}">Jama'ah</button>
      </div>
    `;
  }).join('');
}

function renderDeen() {
  const target = document.getElementById('view-deen');
  if (!target) return;
  hydratePrayerCache();
  const day = state.days[todayKey()] || {};
  const deen = day.deen ? ensureDeen(day) : defaultDeen();
  const data = prayerState.data;
  const hasLocation = prayerLocationReady();
  const next = nextPrayerInfo();
  const done = prayerCount(deen);
  const quranTarget = Number(state.profile.quranTarget) || 4;
  const quranPages = Number(deen.quranPages) || 0;
  const quranPercent = Math.min(100, Math.round((quranPages / quranTarget) * 100));
  const dhikrTarget = Number(state.profile.dhikrTarget) || 100;
  const dhikrCount = Number(deen.dhikrCount) || 0;
  const dhikrPercent = Math.min(100, Math.round((dhikrCount / dhikrTarget) * 100));
  const isFriday = new Date().getDay() === 5;
  const suggestion = fastingSuggestion();
  const ramadan = ramadanActive();
  const hijri = hijriParts();
  const bearing = qiblaBearing(state.profile.prayerLat, state.profile.prayerLon);
  const prayerDataLabel = data ? `${prayerLocationLabel()} / ${prayerMethodLabel()}` : prayerLocationLabel();

  if (hasLocation && !data && !prayerState.loading) {
    setTimeout(() => ensurePrayerTimes(), 0);
  }

  target.innerHTML = `
    <div class="stack">
      <div class="section-head">
        <div>
          <p class="eyebrow">WORSHIP + CHARACTER</p>
          <h3>Deen</h3>
        </div>
        <p data-hijri-date>${esc(hijriLabel())}</p>
      </div>

      <section class="card deen-hero">
        <div class="deen-hero-top">
          <div>
            <p class="eyebrow">NEXT PRAYER</p>
            <h2>${next ? esc(next.label) : 'Set your city'}</h2>
            <p class="deen-countdown" data-next-prayer>${next ? `${next.tomorrow ? 'Tomorrow ' : ''}${formatCountdown(next.minutes)}` : 'Prayer times need a location.'}</p>
          </div>
          <div class="hijri-chip">
            <span>HIJRI</span>
            <strong>${hijri ? `${hijri.day}/${hijri.month}/${hijri.year}` : '--'}</strong>
          </div>
        </div>
        <div class="deen-hero-meta">
          <span>${esc(prayerDataLabel)}</span>
          <span>${done} / 5 prayers logged</span>
        </div>
        ${!hasLocation ? `
          <div class="deen-actions" style="margin-top:12px">
            <button class="btn btn-primary btn-small" type="button" data-action="deen-settings">Set location</button>
          </div>
        ` : `
          <div class="deen-actions" style="margin-top:12px">
            <button class="btn btn-ghost btn-small" type="button" data-action="deen-settings">Prayer settings</button>
            <button class="btn btn-ghost btn-small" type="button" data-action="deen-refresh">Refresh times</button>
          </div>
        `}
        ${prayerState.error ? `<p class="helper" style="color:var(--red);margin-top:10px">${esc(prayerState.error)}</p>` : ''}
      </section>

      ${ramadan ? `
        <section class="card deen-ramadan card-pad">
          <p class="eyebrow">RAMADAN MODE</p>
          <h3>Fast, Qur'an, Taraweeh</h3>
          <p class="helper">Suhoor ends at Fajr and iftar is at Maghrib on the calculated times. Confirm the local moon sighting with your masjid.</p>
        </section>
      ` : ''}

      ${dailyAyahCardHTML()}

      ${reminderCardHTML()}

      <div class="section-head"><h3>Prayers</h3><p>${done} / 5</p></div>
      <section class="card card-pad">
        <div class="prayer-list">${prayerRowsHTML(deen, data)}</div>
        <p class="helper" style="margin-top:10px">Calculated times, not a fatwa. Confirm with your local masjid and scholar.</p>
      </section>

      <div class="section-head"><h3>Qur'an</h3><p>${fmt(quranPages, 1)} / ${fmt(quranTarget, 0)} pages</p></div>
      <section class="card card-pad">
        <div class="mini-track"><div class="mini-fill" style="width:${quranPercent}%"></div></div>
        <form id="deen-quran-form" class="deen-inline-form" novalidate>
          <input type="number" name="quranPages" inputmode="decimal" step="any" min="0" value="${escAttr(deen.quranPages === null || deen.quranPages === undefined ? '' : deen.quranPages)}" placeholder="Pages today">
          <button class="btn btn-small btn-primary" type="submit">Log</button>
        </form>
        <input class="deen-wide-input" type="text" name="quranNote" form="deen-quran-form" value="${escAttr(deen.quranNote || '')}" placeholder="Surah / reflection (optional)">
      </section>

      <div class="section-head"><h3>Dhikr</h3><p>${fmt(dhikrCount, 0)} / ${fmt(dhikrTarget, 0)}</p></div>
      <section class="card card-pad">
        <div class="dhikr-top">
          <div class="dhikr-number">${fmt(dhikrCount, 0)}</div>
          <div class="deen-actions">
            <button class="btn btn-small btn-ghost" type="button" data-action="dhikr-add" data-amount="1">+1</button>
            <button class="btn btn-small btn-ghost" type="button" data-action="dhikr-add" data-amount="10">+10</button>
            <button class="btn btn-small btn-ghost" type="button" data-action="dhikr-add" data-amount="33">+33</button>
            <button class="btn btn-small btn-ghost" type="button" data-action="dhikr-reset">Reset</button>
          </div>
        </div>
        <div class="mini-track" style="margin-top:10px"><div class="mini-fill" style="width:${dhikrPercent}%"></div></div>
        <div class="deen-toggles" style="margin-top:12px">
          ${deenCheckbox('dhikrMorning', 'Morning adhkar', deen.dhikrMorning)}
          ${deenCheckbox('dhikrEvening', 'Evening adhkar', deen.dhikrEvening)}
          ${deenCheckbox('dhikrSleep', 'Before sleep', deen.dhikrSleep)}
        </div>
      </section>

      <div class="section-head"><h3>Daily acts</h3><p>${suggestion ? `Sunnah fast: ${suggestion}` : 'One day at a time'}</p></div>
      <section class="card card-pad">
        <div class="deen-daily">
          ${deenCheckbox('fajrWake', 'Wake for Fajr', deen.fajrWake)}
          ${deenCheckbox('fasting', 'Fasting', deen.fasting, suggestion)}
          <input class="deen-wide-input" type="text" data-deen-text="fastingType" value="${escAttr(deen.fastingType || '')}" placeholder="Fast type: Ramadan, Mon/Thu, Ayyam al-Bid, Ashura...">
          ${deenCheckbox('sadaqah', 'Sadaqah / charity', deen.sadaqah)}
          <input class="deen-wide-input" type="number" inputmode="decimal" min="0" step="any" data-deen-number="sadaqahAmount" value="${escAttr(deen.sadaqahAmount === null || deen.sadaqahAmount === undefined ? '' : deen.sadaqahAmount)}" placeholder="Amount given (optional)">
          ${deenCheckbox('study', 'Islamic study', deen.study)}
          ${deenCheckbox('masjid', 'Masjid / congregation', deen.masjid)}
          ${isFriday ? deenCheckbox('jumuah', "Jumu'ah", deen.jumuah) : ''}
          ${ramadan ? deenCheckbox('taraweeh', 'Taraweeh', deen.taraweeh) : ''}
          ${deenCheckbox('halal', 'Halal + tayyib food', deen.halal)}
        </div>
      </section>

      <div class="section-head"><h3>Character</h3><p>Private review</p></div>
      <section class="card card-pad">
        <div class="check-grid">
          ${CHARACTER_ITEMS.map((item) => deenCheckbox(`character:${item.key}`, item.label, Boolean(deen.character[item.key]))).join('')}
        </div>
      </section>

      <div class="section-head"><h3>Intention + reflection</h3></div>
      <section class="card card-pad">
        <form id="deen-reflection-form" class="form-grid" novalidate>
          <div class="field">
            <label for="deen-intention">Today's intention</label>
            <input id="deen-intention" name="intention" type="text" value="${escAttr(deen.intention || '')}" placeholder="Why am I doing today?">
          </div>
          <div class="field">
            <label for="deen-reflection">Reflection</label>
            <textarea id="deen-reflection" name="reflection" placeholder="What did I learn? Where did I fall short? What is one change for tomorrow?">${esc(deen.reflection || '')}</textarea>
          </div>
          <button class="btn btn-primary btn-wide" type="submit">Save reflection</button>
        </form>
      </section>

      ${bearing !== null ? `
        <section class="card card-pad">
          <div class="qibla-row">
            <div class="qibla-arrow" style="transform:rotate(${bearing.toFixed(1)}deg)">↑</div>
            <div>
              <p class="eyebrow">QIBLA</p>
              <strong>${Math.round(bearing)}° from true north</strong>
              <span>Use a compass or a trusted Qibla app. This is a calculated bearing.</span>
            </div>
          </div>
        </section>
      ` : ''}

      <p class="about">Deen tracking is separate from the fitness XP system so worship is not turned into a game. This app is a tracker, not a fatwa. Prayer times and Hijri dates are calculated and may differ by a minute or a day. Confirm with your local masjid and scholar.</p>
    </div>
  `;

  bindDeenHandlers();
  updateDeenClocks();
}

function bindDeenHandlers() {
  const quranForm = document.getElementById('deen-quran-form');
  if (quranForm) {
    quranForm.addEventListener('submit', (event) => {
      event.preventDefault();
      saveQuranLog(quranForm);
    });
  }
  const reflectionForm = document.getElementById('deen-reflection-form');
  if (reflectionForm) {
    reflectionForm.addEventListener('submit', (event) => {
      event.preventDefault();
      saveReflection(reflectionForm);
    });
  }
  document.querySelectorAll('#view-deen [data-deen-flag]').forEach((input) => {
    input.addEventListener('change', () => {
      setDeenFlag(input.dataset.deenFlag, input.checked);
    });
  });
  document.querySelectorAll('#view-deen [data-deen-number]').forEach((input) => {
    input.addEventListener('change', () => {
      setDeenNumber(input.dataset.deenNumber, input.value);
    });
  });
  document.querySelectorAll('#view-deen [data-deen-text]').forEach((input) => {
    input.addEventListener('change', () => {
      setDeenText(input.dataset.deenText, input.value);
    });
  });
}

function deenTodayCardHTML() {
  hydratePrayerCache();
  const day = state.days[todayKey()] || {};
  const deen = day.deen ? ensureDeen(day) : defaultDeen();
  const done = prayerCount(deen);
  const next = nextPrayerInfo();
  const hasLocation = prayerLocationReady();

  if (!hasLocation) {
    return `
      <section class="card card-pad">
        <div class="section-head"><h3>Deen</h3><p>Prayer + worship</p></div>
        <p class="helper">Set your city to load prayer times and track the five prayers, Qur'an, dhikr, fasting and character.</p>
        <div class="deen-actions" style="margin-top:12px">
          <button class="btn btn-small btn-primary" type="button" data-action="deen-settings">Set prayer location</button>
          <button class="btn btn-small btn-ghost" type="button" data-nav="deen">Open Deen</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="card deen-mini card-pad">
      <div class="deen-mini-top">
        <div>
          <p class="eyebrow">DEEN</p>
          <h3>${next ? esc(next.label) : 'Prayer times'}</h3>
          <p class="muted tiny" data-next-prayer>${next ? `${next.tomorrow ? 'Tomorrow ' : ''}${formatCountdown(next.minutes)}` : (prayerState.loading ? 'Loading...' : '')}</p>
        </div>
        <div class="hijri-chip">
          <span>HIJRI</span>
          <strong data-hijri-date>${esc(hijriLabel())}</strong>
        </div>
      </div>
      <div class="deen-mini-stats">
        <span>${done} / 5 prayers</span>
        <span>${Number(deen.quranPages) || 0} pages</span>
        <span>${Number(deen.dhikrCount) || 0} dhikr</span>
      </div>
      <div class="deen-actions" style="margin-top:12px">
        <button class="btn btn-small btn-primary" type="button" data-nav="deen">Open Deen</button>
        <button class="btn btn-small btn-ghost" type="button" data-action="deen-settings">Settings</button>
      </div>
    </section>
  `;
}

function setDeenFlag(flag, value) {
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  if (flag.startsWith('character:')) {
    deen.character[flag.split(':')[1]] = Boolean(value);
  } else {
    deen[flag] = Boolean(value);
  }
  touchDeen(day);
  saveState();
  renderDeen();
}

function setDeenNumber(field, value) {
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  const number = toNumber(value);
  deen[field] = number === null ? null : number;
  touchDeen(day);
  saveState();
}

function setDeenText(field, value) {
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  deen[field] = String(value || '').trim();
  touchDeen(day);
  saveState();
}

function saveQuranLog(form) {
  const data = new FormData(form);
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  const pages = toNumber(data.get('quranPages'));
  deen.quranPages = pages === null ? null : pages;
  deen.quranNote = String(data.get('quranNote') || '').trim();
  touchDeen(day);
  saveState();
  renderDeen();
  notify('Qur\'an log saved.');
}

function saveReflection(form) {
  const data = new FormData(form);
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  deen.intention = String(data.get('intention') || '').trim();
  deen.reflection = String(data.get('reflection') || '').trim();
  touchDeen(day);
  saveState();
  notify('Reflection saved.');
}

function togglePrayer(key) {
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  if (!deen.prayers[key]) return;
  deen.prayers[key].done = !deen.prayers[key].done;
  if (!deen.prayers[key].done) deen.prayers[key].jamaah = false;
  touchDeen(day);
  saveState();
  renderDeen();
}

function toggleJamaah(key) {
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  if (!deen.prayers[key]) return;
  deen.prayers[key].jamaah = !deen.prayers[key].jamaah;
  if (deen.prayers[key].jamaah) deen.prayers[key].done = true;
  touchDeen(day);
  saveState();
  renderDeen();
}

function adjustDhikr(amount) {
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  deen.dhikrCount = Math.max(0, (Number(deen.dhikrCount) || 0) + Number(amount || 0));
  touchDeen(day);
  saveState();
  renderDeen();
}

function resetDhikr() {
  const day = ensureDay(todayKey());
  const deen = ensureDeen(day);
  deen.dhikrCount = 0;
  touchDeen(day);
  saveState();
  renderDeen();
}

function openPrayerSettingsModal() {
  const profile = state.profile;
  openModal({
    title: 'Prayer settings',
    eyebrow: 'DEEN',
    body: `
      <form id="prayer-settings-form" class="form-grid" novalidate>
        <div class="form-row">
          ${inputField('City', 'prayerCity', profile.prayerCity, { type: 'text', placeholder: 'e.g. Dubai' })}
          ${inputField('Country', 'prayerCountry', profile.prayerCountry, { type: 'text', placeholder: 'e.g. UAE' })}
        </div>
        <button class="btn btn-ghost btn-small" type="button" data-action="use-my-location">Use current location</button>
        <p class="helper">City and country are stored only on your devices. City lookup uses OpenStreetMap; only the city text is sent. Use current location if you prefer coordinates.</p>
        <div class="form-row">
          ${selectField('Calculation method', 'prayerMethod', profile.prayerMethod, PRAYER_METHODS)}
          ${selectField('Asr calculation', 'asrSchool', profile.asrSchool, [
            { value: 0, label: 'Standard (Shafi, Maliki, Hanbali)' },
            { value: 1, label: 'Hanafi' }
          ])}
        </div>
        <div class="form-row">
          ${inputField('Qur\'an pages / day', 'quranTarget', profile.quranTarget, { unit: 'pages', min: 1, max: 100 })}
          ${inputField('Dhikr target', 'dhikrTarget', profile.dhikrTarget, { unit: 'count', min: 10, max: 10000 })}
        </div>
        <label class="check-line ${profile.ramadanMode ? 'checked' : ''}">
          <input type="checkbox" name="ramadanMode" ${profile.ramadanMode ? 'checked' : ''}>
          <span>Ramadan mode</span>
          <small>Suhoor, iftar and Taraweeh focus.</small>
        </label>
        <p class="helper">Choose the calculation method your local masjid uses. If you follow the Hanafi school, select Hanafi for Asr. This app does not issue fatwas.</p>
      </form>
    `,
    footer: `<button class="btn btn-primary" type="submit" form="prayer-settings-form">Save settings</button>`
  });
  const form = document.getElementById('prayer-settings-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      savePrayerSettings(form);
    });
  }
}

async function geocodeCity(city, country) {
  const query = `${city}, ${country}`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  });
  if (!response.ok) throw new Error(`Location lookup failed (${response.status}).`);
  const results = await response.json();
  if (!Array.isArray(results) || !results.length) throw new Error('City not found.');
  return {
    latitude: Number(results[0].lat),
    longitude: Number(results[0].lon)
  };
}

async function savePrayerSettings(form, coords = null, options = {}) {
  const data = new FormData(form);
  const city = String(data.get('prayerCity') || '').trim();
  const country = String(data.get('prayerCountry') || '').trim();
  const profile = state.profile;
  const hasExistingCoords = profile.prayerLat !== null && profile.prayerLon !== null;
  if (!coords && (!city || !country) && !hasExistingCoords) {
    notify('Enter a city and country, or use current location.', 'red');
    return;
  }

  const usingExistingCoords = !coords && (!city || !country) && hasExistingCoords;
  const sameCity = !options.deviceLocation && !usingExistingCoords &&
    city === profile.prayerCity &&
    country === profile.prayerCountry &&
    hasExistingCoords;

  let latitude = coords ? Number(coords.latitude) : null;
  let longitude = coords ? Number(coords.longitude) : null;
  const label = (options.deviceLocation || usingExistingCoords)
    ? 'Current location'
    : `${city}, ${country}`;

  if (!coords && (sameCity || usingExistingCoords)) {
    latitude = Number(profile.prayerLat);
    longitude = Number(profile.prayerLon);
  } else if (!coords) {
    notify('Looking up your city...');
    try {
      const geocoded = await geocodeCity(city, country);
      latitude = geocoded.latitude;
      longitude = geocoded.longitude;
    } catch (error) {
      console.error(error);
      notify('Could not look up the city. Using city-based prayer times; Qibla needs coordinates.', 'red');
    }
  }

  profile.prayerCity = (options.deviceLocation || usingExistingCoords) ? '' : city;
  profile.prayerCountry = (options.deviceLocation || usingExistingCoords) ? '' : country;
  profile.prayerLat = latitude;
  profile.prayerLon = longitude;
  profile.prayerLabel = label;
  profile.prayerMethod = Number(data.get('prayerMethod')) || 3;
  profile.asrSchool = Number(data.get('asrSchool')) || 0;
  profile.quranTarget = Number(data.get('quranTarget')) || 4;
  profile.dhikrTarget = Number(data.get('dhikrTarget')) || 100;
  profile.ramadanMode = data.has('ramadanMode');
  state.settings.profileUpdatedAt = Date.now();
  prayerState.data = null;
  prayerState.key = '';
  prayerState.error = '';
  closeModal();
  saveState();
  renderAll();
  ensurePrayerTimes(true);
  notify('Prayer settings saved.');
}

function useMyLocationForPrayer() {
  const form = document.getElementById('prayer-settings-form');
  if (!form) return;
  if (!navigator.geolocation) {
    notify('Location is not available in this browser.', 'red');
    return;
  }
  notify('Getting your location...');
  navigator.geolocation.getCurrentPosition(
    (position) => {
      savePrayerSettings(form, {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      }, { deviceLocation: true });
    },
    () => notify('Location permission denied. Enter your city instead.', 'red'),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 600000 }
  );
}
