'use strict';

const ALARM_CALENDAR_DAYS = 90;

let prayerAlertTimer = null;
let dhikrAlertTimer = null;
let quranAlertTimer = null;
let taskAlertTimers = [];

function notificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function reminderStatusLabel() {
  const permission = notificationPermission();
  if (permission === 'granted') return 'ON';
  if (permission === 'denied') return 'BLOCKED';
  if (permission === 'unsupported') return 'CALENDAR';
  return 'OFF';
}

function reminderCardHTML() {
  const permission = notificationPermission();
  return `
    <section class="card card-pad">
      <div class="section-head">
        <h3>Reminders</h3>
        <span class="phase-pill" style="${permission === 'granted' ? '' : 'border-color:var(--line);background:rgba(255,255,255,.04);color:var(--faint)'}">${reminderStatusLabel()}</span>
      </div>
      <p class="helper">Prayer, dhikr, Qur'an and task alerts. Browser alerts work while Forge is open; the 90-day calendar file gives you real phone alarms even when Forge is closed.</p>
      <div class="deen-actions" style="margin-top:12px">
        <button class="btn btn-small btn-primary" type="button" data-action="reminder-settings">Set alarms</button>
        <button class="btn btn-small btn-ghost" type="button" data-action="download-alarms">Calendar alarms</button>
        ${permission === 'default' ? '<button class="btn btn-small btn-ghost" type="button" data-action="enable-notifications">Enable alerts</button>' : ''}
      </div>
    </section>
  `;
}

function openReminderSettingsModal() {
  const profile = state.profile;
  const permission = notificationPermission();
  const permissionText = permission === 'granted'
    ? 'Browser notifications are enabled on this device.'
    : permission === 'denied'
      ? 'Browser notifications are blocked. Enable them in your browser settings.'
      : permission === 'unsupported'
        ? 'This browser does not support web notifications. Use calendar alarms.'
        : 'Browser notifications need permission.';

  openModal({
    title: 'Reminders + alarms',
    eyebrow: 'DEEN',
    body: `
      <form id="reminder-settings-form" class="form-grid" novalidate>
        <p class="helper">${esc(permissionText)}</p>
        <div class="deen-actions">
          <button class="btn btn-small btn-primary" type="button" data-action="enable-notifications">Enable browser notifications</button>
          <button class="btn btn-small btn-ghost" type="button" data-action="test-notification">Test</button>
        </div>
        <div class="divider"></div>
        <label class="check-line ${profile.prayerAlerts ? 'checked' : ''}">
          <input type="checkbox" name="prayerAlerts" ${profile.prayerAlerts ? 'checked' : ''}>
          <span>Prayer alarms</span>
          <small>Five daily prayers</small>
        </label>
        <div class="field">
          <label for="prayer-alert-offset">Prayer alert timing</label>
          <select id="prayer-alert-offset" name="prayerAlertOffset">
            ${[0, 5, 10, 15].map((minutes) => `<option value="${minutes}" ${Number(profile.prayerAlertOffset) === minutes ? 'selected' : ''}>${minutes === 0 ? 'At prayer time' : `${minutes} minutes before`}</option>`).join('')}
          </select>
        </div>
        <div class="form-row">
          <label class="check-line ${profile.dhikrAlerts ? 'checked' : ''}">
            <input type="checkbox" name="dhikrAlerts" ${profile.dhikrAlerts ? 'checked' : ''}>
            <span>Dhikr alarm</span>
          </label>
          <div class="field">
            <label for="dhikr-alert-time">Time</label>
            <input id="dhikr-alert-time" name="dhikrAlertTime" type="time" value="${escAttr(profile.dhikrAlertTime || '20:00')}">
          </div>
        </div>
        <div class="form-row">
          <label class="check-line ${profile.quranAlerts ? 'checked' : ''}">
            <input type="checkbox" name="quranAlerts" ${profile.quranAlerts ? 'checked' : ''}>
            <span>Qur'an alarm</span>
          </label>
          <div class="field">
            <label for="quran-alert-time">Time</label>
            <input id="quran-alert-time" name="quranAlertTime" type="time" value="${escAttr(profile.quranAlertTime || '06:30')}">
          </div>
        </div>
        <div class="divider"></div>
        <p class="helper"><b style="color:var(--text)">Reliable phone alarms:</b> download the 90-day calendar and import it into your phone's calendar. It creates prayer events plus dhikr, Qur'an and timed task reminders with alarms. Re-download when you travel or after 90 days.</p>
        <button class="btn btn-ghost btn-wide" type="button" data-action="download-alarms">Download 90-day alarm calendar</button>
      </form>
    `,
    footer: `<button class="btn btn-primary" type="submit" form="reminder-settings-form">Save reminders</button>`
  });

  const form = document.getElementById('reminder-settings-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      saveReminderSettings(form);
    });
  }
}

function saveReminderSettings(form) {
  const data = new FormData(form);
  const profile = state.profile;
  profile.prayerAlerts = data.has('prayerAlerts');
  profile.prayerAlertOffset = Number(data.get('prayerAlertOffset')) || 0;
  profile.dhikrAlerts = data.has('dhikrAlerts');
  profile.dhikrAlertTime = String(data.get('dhikrAlertTime') || '20:00');
  profile.quranAlerts = data.has('quranAlerts');
  profile.quranAlertTime = String(data.get('quranAlertTime') || '06:30');
  state.settings.profileUpdatedAt = Date.now();
  saveState();
  closeModal();
  renderAll();
  scheduleAllReminders();
  notify('Reminder settings saved.');
}

async function enableBrowserNotifications() {
  if (!('Notification' in window)) {
    notify('This browser does not support web notifications. Use calendar alarms.', 'red');
    return;
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      scheduleAllReminders();
      await showLocalNotification('Forge reminders are on', 'Prayer, dhikr and Qur\'an alerts are now enabled while Forge is open.', 'forge-enabled');
      notify('Browser notifications enabled.');
      if (currentView === 'deen') renderDeen();
    } else {
      notify('Notification permission was not granted. Calendar alarms still work.', 'red');
    }
  } catch (error) {
    console.error(error);
    notify('Could not enable notifications. Use calendar alarms instead.', 'red');
  }
}

async function showLocalNotification(title, body, tag = 'forge') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const icon = new URL('./icons/icon-192.png', location.href).toString();
  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && registration.showNotification) {
        await registration.showNotification(title, {
          body,
          icon,
          badge: icon,
          tag,
          vibrate: [180, 80, 180],
          data: { url: location.href }
        });
        return;
      }
    }
    new Notification(title, { body, icon, tag });
  } catch (error) {
    console.error('Could not show notification.', error);
    try {
      new Notification(title, { body, icon });
    } catch (fallbackError) {
      console.error(fallbackError);
    }
  }
}

function nextTimeOccurrence(timeString) {
  const [hours, minutes] = String(timeString || '').split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  const now = new Date();
  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);
  if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
  return target;
}

function scheduleNextPrayerAlert() {
  clearTimeout(prayerAlertTimer);
  const profile = state.profile;
  if (!profile.prayerAlerts || notificationPermission() !== 'granted') return;
  const next = nextPrayerInfo();
  if (!next) return;
  const offset = Number(profile.prayerAlertOffset) || 0;
  const minutesUntil = Math.max(0, next.minutes - offset);
  const delay = Math.max(1000, minutesUntil * 60 * 1000);
  prayerAlertTimer = setTimeout(async () => {
    await showLocalNotification(
      `${next.label} — Forge`,
      `${next.label}${offset ? ` in ${offset} minutes` : ' time'}. ${prayerLocationLabel()}.`,
      `prayer-${next.key}`
    );
    scheduleNextPrayerAlert();
  }, delay);
}

function scheduleDailyAlert(kind, timeString, title, body) {
  const target = nextTimeOccurrence(timeString);
  if (!target) return null;
  const delay = target.getTime() - Date.now();
  if (delay <= 0) return null;
  return setTimeout(async () => {
    await showLocalNotification(title, body, kind);
    const nextTimer = scheduleDailyAlert(kind, timeString, title, body);
    if (kind === 'dhikr') dhikrAlertTimer = nextTimer;
    if (kind === 'quran') quranAlertTimer = nextTimer;
  }, delay);
}

function scheduleTaskAlerts() {
  taskAlertTimers.forEach((timer) => clearTimeout(timer));
  taskAlertTimers = [];
  if (notificationPermission() !== 'granted') return;
  const dateKey = todayKey();
  visibleTasks(dateKey).forEach((task) => {
    if (!task.reminderTime || taskDoneOn(task, dateKey)) return;
    const [hours, minutes] = String(task.reminderTime).split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return;
    const target = new Date();
    target.setHours(hours, minutes, 0, 0);
    if (target.getTime() <= Date.now()) return;
    const timer = setTimeout(() => {
      showLocalNotification('Task — Forge', task.title, `task-${task.id}`);
    }, target.getTime() - Date.now());
    taskAlertTimers.push(timer);
  });
}

function scheduleAllReminders() {
  clearTimeout(prayerAlertTimer);
  clearTimeout(dhikrAlertTimer);
  clearTimeout(quranAlertTimer);
  taskAlertTimers.forEach((timer) => clearTimeout(timer));
  taskAlertTimers = [];
  if (notificationPermission() !== 'granted') return;
  scheduleTaskAlerts();
  const profile = state.profile;
  if (profile.prayerAlerts) scheduleNextPrayerAlert();
  if (profile.dhikrAlerts) {
    dhikrAlertTimer = scheduleDailyAlert(
      'dhikr',
      profile.dhikrAlertTime,
      'Dhikr — Forge',
      'Pause and remember Allah. Morning and evening adhkar are waiting.'
    );
  }
  if (profile.quranAlerts) {
    quranAlertTimer = scheduleDailyAlert(
      'quran',
      profile.quranAlertTime,
      'Qur\'an — Forge',
      'Read your daily portion. A few pages with consistency is better than a lot once.'
    );
  }
}

async function testNotification() {
  if (notificationPermission() !== 'granted') {
    notify('Enable browser notifications first.', 'red');
    return;
  }
  await showLocalNotification('Forge test', 'If you can see this, local notifications are working on this device.', 'forge-test');
  notify('Test notification sent.');
}

function parseAladhanTime(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(\d{1,2}):(\d{2})(?:\s*\(([+-])(\d{2})(?::?(\d{2}))?\))?/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  let offsetMinutes = null;
  if (match[3]) {
    offsetMinutes = (Number(match[4]) * 60 + (Number(match[5]) || 0)) * (match[3] === '-' ? -1 : 1);
  }
  return { hours, minutes, offsetMinutes };
}

function parseAladhanDate(value) {
  const [day, month, year] = String(value || '').split('-').map(Number);
  if (!year || !month || !day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function formatUtc(date) {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

function formatFloating(date) {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;
}

function icsEscape(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function foldIcsLine(line) {
  if (line.length <= 74) return line;
  const parts = [];
  let rest = line;
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  parts.push(rest);
  return parts.join('\r\n');
}

function icsDateTime(dateKey, timeString, addMinutes = 0) {
  const parsed = parseAladhanTime(timeString);
  const [year, month, day] = dateKey.split('-').map(Number);
  if (!parsed) {
    const fallback = new Date(year, month - 1, day, 12, 0, 0);
    return formatFloating(fallback);
  }
  if (parsed.offsetMinutes === null) {
    const local = new Date(year, month - 1, day, parsed.hours, parsed.minutes + addMinutes, 0);
    return formatFloating(local);
  }
  const utc = new Date(Date.UTC(year, month - 1, day, parsed.hours, parsed.minutes) - parsed.offsetMinutes * 60000 + addMinutes * 60000);
  return formatUtc(utc);
}

async function fetchAladhanMonth(year, month) {
  const profile = state.profile;
  let url;
  if (profile.prayerLat !== null && profile.prayerLon !== null) {
    url = `https://api.aladhan.com/v1/calendar/${year}/${month}?latitude=${encodeURIComponent(profile.prayerLat)}&longitude=${encodeURIComponent(profile.prayerLon)}&method=${encodeURIComponent(profile.prayerMethod || 3)}&school=${encodeURIComponent(profile.asrSchool || 0)}`;
  } else if (profile.prayerCity && profile.prayerCountry) {
    url = `https://api.aladhan.com/v1/calendarByCity/${year}/${month}?city=${encodeURIComponent(profile.prayerCity)}&country=${encodeURIComponent(profile.prayerCountry)}&method=${encodeURIComponent(profile.prayerMethod || 3)}&school=${encodeURIComponent(profile.asrSchool || 0)}`;
  } else {
    throw new Error('Set a prayer location first.');
  }
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Calendar request failed (${response.status}).`);
  const json = await response.json();
  if (!json || json.code !== 200 || !Array.isArray(json.data)) throw new Error('Calendar response was empty.');
  return json.data;
}

function buildRecurringEvent(uid, summary, timeString, days) {
  const target = nextTimeOccurrence(timeString);
  if (!target) return [];
  const end = new Date(target.getTime() + 15 * 60000);
  return [
    'BEGIN:VEVENT',
    `UID:${uid}@forge`,
    `DTSTAMP:${formatUtc(new Date())}`,
    `DTSTART:${formatFloating(target)}`,
    `DTEND:${formatFloating(end)}`,
    `RRULE:FREQ=DAILY;COUNT=${days}`,
    `SUMMARY:${icsEscape(summary)}`,
    `DESCRIPTION:${icsEscape('Forge reminder.')}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(summary)}`,
    'END:VALARM',
    'END:VEVENT'
  ];
}

function buildWeeklyTaskEvent(task, days) {
  if (!task.reminderTime) return [];
  const [hours, minutes] = String(task.reminderTime).split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return [];
  const target = new Date();
  target.setHours(hours, minutes, 0, 0);
  const desired = Number(task.weekday);
  const diff = (desired - target.getDay() + 7) % 7;
  target.setDate(target.getDate() + diff);
  if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 7);
  const end = new Date(target.getTime() + 15 * 60000);
  return [
    'BEGIN:VEVENT',
    `UID:forge-task-${task.id}@forge`,
    `DTSTAMP:${formatUtc(new Date())}`,
    `DTSTART:${formatFloating(target)}`,
    `DTEND:${formatFloating(end)}`,
    `RRULE:FREQ=WEEKLY;COUNT=${Math.max(1, Math.ceil(days / 7))}`,
    `SUMMARY:${icsEscape(`${task.title} — Forge`)}`,
    `DESCRIPTION:${icsEscape('Forge task reminder.')}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(task.title)}`,
    'END:VALARM',
    'END:VEVENT'
  ];
}

function buildOnceTaskEvent(task, startDate, endDate) {
  if (!task.reminderTime || !task.dueDate) return [];
  const due = new Date(`${task.dueDate}T00:00:00`);
  if (due < startDate || due > endDate) return [];
  const [hours, minutes] = String(task.reminderTime).split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return [];
  const target = new Date(`${task.dueDate}T${pad2(hours)}:${pad2(minutes)}:00`);
  const end = new Date(target.getTime() + 15 * 60000);
  return [
    'BEGIN:VEVENT',
    `UID:forge-task-${task.id}@forge`,
    `DTSTAMP:${formatUtc(new Date())}`,
    `DTSTART:${formatFloating(target)}`,
    `DTEND:${formatFloating(end)}`,
    `SUMMARY:${icsEscape(`${task.title} — Forge`)}`,
    `DESCRIPTION:${icsEscape('Forge task reminder.')}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(task.title)}`,
    'END:VALARM',
    'END:VEVENT'
  ];
}

async function buildAlarmCalendar() {
  const profile = state.profile;
  const taskReminders = activeTasks().filter((task) => task.reminderTime && !task.archived);
  if (!profile.prayerAlerts && !profile.dhikrAlerts && !profile.quranAlerts && !taskReminders.length) {
    throw new Error('Enable at least one reminder first.');
  }
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + ALARM_CALENDAR_DAYS - 1);

  const dayMap = new Map();
  if (profile.prayerAlerts) {
    if (!prayerLocationReady()) throw new Error('Set a prayer location first.');
    const monthKeys = [];
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end) {
      const key = `${cursor.getFullYear()}-${cursor.getMonth() + 1}`;
      if (!monthKeys.includes(key)) monthKeys.push(key);
      cursor.setMonth(cursor.getMonth() + 1);
    }
    for (const key of monthKeys) {
      const [year, month] = key.split('-').map(Number);
      const data = await fetchAladhanMonth(year, month);
      data.forEach((day) => {
        const dateKey = parseAladhanDate(day.date && day.date.gregorian ? day.date.gregorian.date : '');
        if (!dateKey) return;
        const dayTime = new Date(`${dateKey}T00:00:00`).getTime();
        if (dayTime >= start.getTime() && dayTime <= end.getTime()) {
          dayMap.set(dateKey, day);
        }
      });
    }
  }

  const days = [...dayMap.keys()].sort();
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Forge//Prayer Alarms//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Forge Prayer + Reminders',
    'X-WR-CALDESC:Prayer, dhikr and Qur\'an alarms generated by Forge.'
  ];

  if (profile.prayerAlerts) {
    days.forEach((dateKey) => {
      const day = dayMap.get(dateKey);
      if (!day || !day.timings) return;
      PRAYER_NAMES.forEach((key) => {
        const label = PRAYER_LABELS[key];
        const timing = day.timings[label];
        if (!timing) return;
        const startIcs = icsDateTime(dateKey, timing, 0);
        const endIcs = icsDateTime(dateKey, timing, 15);
        const offset = Number(profile.prayerAlertOffset) || 0;
        lines.push(
          'BEGIN:VEVENT',
          `UID:forge-prayer-${dateKey}-${key}@forge`,
          `DTSTAMP:${formatUtc(new Date())}`,
          `DTSTART:${startIcs}`,
          `DTEND:${endIcs}`,
          `SUMMARY:${icsEscape(`${label} — Forge`)}`,
          `DESCRIPTION:${icsEscape(`${label} prayer time for ${prayerLocationLabel()}. Calculated reminder; confirm with your local masjid.`)}`,
          'BEGIN:VALARM',
          offset ? `TRIGGER:-PT${offset}M` : 'TRIGGER:PT0M',
          'ACTION:DISPLAY',
          `DESCRIPTION:${icsEscape(`${label} — Forge`)}`,
          'END:VALARM',
          'END:VEVENT'
        );
      });
    });
  }

  if (profile.dhikrAlerts) {
    lines.push(...buildRecurringEvent(
      'forge-dhikr',
      'Dhikr — Forge',
      profile.dhikrAlertTime || '20:00',
      ALARM_CALENDAR_DAYS
    ));
  }
  if (profile.quranAlerts) {
    lines.push(...buildRecurringEvent(
      'forge-quran',
      'Qur\'an - Forge',
      profile.quranAlertTime || '06:30',
      ALARM_CALENDAR_DAYS
    ));
  }

  taskReminders.forEach((task) => {
    if (task.repeat === 'daily') {
      lines.push(...buildRecurringEvent(
        `forge-task-${task.id}`,
        `${task.title} — Forge`,
        task.reminderTime,
        ALARM_CALENDAR_DAYS
      ));
    } else if (task.repeat === 'weekly') {
      lines.push(...buildWeeklyTaskEvent(task, ALARM_CALENDAR_DAYS));
    } else if (task.repeat === 'once' && !task.completedAt) {
      lines.push(...buildOnceTaskEvent(task, start, end));
    }
  });

  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

function downloadTextFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function downloadAlarmCalendar() {
  if (!prayerLocationReady()) {
    notify('Set your prayer location first.', 'red');
    return;
  }
  notify('Building 90-day alarm calendar...');
  try {
    const calendar = await buildAlarmCalendar();
    downloadTextFile(calendar, `forge-prayer-alarms-${todayKey()}.ics`, 'text/calendar;charset=utf-8');
    notify('Calendar downloaded. Import it into your phone calendar.');
  } catch (error) {
    console.error(error);
    notify(String(error.message || error), 'red');
  }
}
