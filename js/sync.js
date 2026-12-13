'use strict';

const FORGE_CLOUD_URL = 'https://forge-level-115-default-rtdb.firebaseio.com/forge';

let cloudSyncTimer = null;
let cloudSyncInFlight = false;
let cloudSyncSuspended = false;

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value) {
  const normalised = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalised + '='.repeat((4 - (normalised.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function generateSyncKey() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `FRG-${bytesToBase64Url(bytes)}`;
}

function syncAvailable() {
  return Boolean(window.crypto && window.crypto.subtle && window.crypto.getRandomValues);
}

async function syncIdFor(key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`forge-sync:${key}`));
  return bytesToBase64Url(new Uint8Array(digest));
}

async function encryptionKeyFor(key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`forge-aes:${key}`));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function encryptState(key) {
  const aesKey = await encryptionKeyFor(key);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(state));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  return bytesToBase64Url(combined);
}

async function decryptState(key, ciphertext) {
  const aesKey = await encryptionKeyFor(key);
  const combined = base64UrlToBytes(ciphertext);
  const iv = combined.slice(0, 12);
  const cipher = combined.slice(12);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipher);
  return JSON.parse(new TextDecoder().decode(plain));
}

function cloudPath(key) {
  return syncIdFor(key).then((id) => `${FORGE_CLOUD_URL}/${id}.json`);
}

async function fetchRemoteState(key) {
  const url = await cloudPath(key);
  const response = await fetch(`${url}?ts=${Date.now()}`, { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Cloud read failed (${response.status}).`);
  const data = await response.json();
  if (!data || !data.ciphertext) return null;
  const decrypted = await decryptState(key, data.ciphertext);
  return mergeState(decrypted);
}

async function pushRemoteState(key) {
  const url = await cloudPath(key);
  const ciphertext = await encryptState(key);
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      version: 1,
      updatedAt: Date.now(),
      ciphertext
    })
  });
  if (!response.ok) throw new Error(`Cloud write failed (${response.status}).`);
  return response.json();
}

function mergeDeen(left, right) {
  const base = defaultDeen();
  const a = left || {};
  const b = right || {};
  const aTime = Number(a.updatedAt) || 0;
  const bTime = Number(b.updatedAt) || 0;
  const newer = bTime > aTime ? b : a;
  const merged = {
    ...base,
    ...a,
    ...b,
    ...newer,
    updatedAt: Math.max(aTime, bTime)
  };
  merged.prayers = {
    ...base.prayers,
    ...(a.prayers || {}),
    ...(b.prayers || {}),
    ...(newer.prayers || {})
  };
  merged.character = {
    ...base.character,
    ...(a.character || {}),
    ...(b.character || {}),
    ...(newer.character || {})
  };
  return merged;
}

function mergeDay(left, right) {
  if (!left) return right;
  if (!right) return left;
  const leftTime = Number(left.updatedAt) || 0;
  const rightTime = Number(right.updatedAt) || 0;
  const newer = rightTime > leftTime ? right : left;
  const result = {
    date: left.date || right.date,
    updatedAt: Math.max(leftTime, rightTime)
  };
  ['weight', 'calories', 'protein', 'steps', 'water', 'sleep', 'waist', 'bodyFat'].forEach((field) => {
    const leftValue = left[field];
    const rightValue = right[field];
    const leftHas = leftValue !== null && leftValue !== undefined && leftValue !== '';
    const rightHas = rightValue !== null && rightValue !== undefined && rightValue !== '';
    if (leftHas && rightHas) result[field] = newer[field];
    else if (leftHas) result[field] = leftValue;
    else if (rightHas) result[field] = rightValue;
    else result[field] = null;
  });
  const leftNotes = String(left.notes || '').trim();
  const rightNotes = String(right.notes || '').trim();
  if (leftNotes && rightNotes) result.notes = newer.notes || '';
  else result.notes = leftNotes ? left.notes : right.notes || '';
  if (left.workout && right.workout) result.workout = newer.workout;
  else result.workout = left.workout || right.workout || null;
  result.deen = mergeDeen(left.deen, right.deen);
  result.tasks = {
    ...(left.tasks || {}),
    ...(right.tasks || {}),
    ...(newer.tasks || {})
  };
  const leftDiaryAt = Number(left.diary && left.diary.updatedAt) || 0;
  const rightDiaryAt = Number(right.diary && right.diary.updatedAt) || 0;
  result.diary = rightDiaryAt > leftDiaryAt ? right.diary : (left.diary || right.diary || null);
  return result;
}

function mergeMeasurements(leftList, rightList) {
  const map = new Map();
  [...(leftList || []), ...(rightList || [])].forEach((entry) => {
    if (!entry || !entry.date) return;
    const existing = map.get(entry.date);
    if (!existing) {
      map.set(entry.date, { ...entry });
      return;
    }
    const leftTime = Number(existing.updatedAt) || 0;
    const rightTime = Number(entry.updatedAt) || 0;
    const newer = rightTime > leftTime ? entry : existing;
    const result = {
      date: entry.date,
      updatedAt: Math.max(leftTime, rightTime)
    };
    ['weight', 'waist', 'bodyFat'].forEach((field) => {
      const leftValue = existing[field];
      const rightValue = entry[field];
      const leftHas = leftValue !== null && leftValue !== undefined && leftValue !== '';
      const rightHas = rightValue !== null && rightValue !== undefined && rightValue !== '';
      if (leftHas && rightHas) result[field] = newer[field];
      else if (leftHas) result[field] = leftValue;
      else if (rightHas) result[field] = rightValue;
      else result[field] = null;
    });
    map.set(entry.date, result);
  });
  return [...map.values()].sort((left, right) => left.date.localeCompare(right.date));
}

function mergeTasks(leftTasks, rightTasks) {
  const map = new Map();
  [...(leftTasks || []), ...(rightTasks || [])].forEach((task) => {
    if (!task || !task.id) return;
    const existing = map.get(task.id);
    if (!existing || Number(task.updatedAt || 0) > Number(existing.updatedAt || 0)) {
      map.set(task.id, task);
    }
  });
  return [...map.values()].sort((left, right) => Number(left.createdAt || 0) - Number(right.createdAt || 0));
}

function mergeStates(local, remote) {
  const left = mergeState(local);
  const right = mergeState(remote);
  const leftProfileAt = Number(left.settings.profileUpdatedAt) || 0;
  const rightProfileAt = Number(right.settings.profileUpdatedAt) || 0;
  const profile = rightProfileAt > leftProfileAt ? right.profile : left.profile;

  const days = {};
  const dates = new Set([...Object.keys(left.days), ...Object.keys(right.days)]);
  dates.forEach((date) => {
    days[date] = mergeDay(left.days[date], right.days[date]);
  });

  const achievements = { ...right.achievements, ...left.achievements };

  const prs = { ...right.prs };
  Object.entries(left.prs).forEach(([name, record]) => {
    const existing = prs[name];
    if (!existing || Number(record.e1rm || 0) > Number(existing.e1rm || 0)) prs[name] = record;
  });

  const weeklyBosses = { ...right.weeklyBosses };
  Object.entries(left.weeklyBosses).forEach(([week, boss]) => {
    const existing = weeklyBosses[week];
    if (!existing || (boss.completed && !existing.completed)) weeklyBosses[week] = boss;
  });

  const xpMap = new Map();
  [...left.xpEvents, ...right.xpEvents].forEach((event) => {
    if (event && event.id && !xpMap.has(event.id)) xpMap.set(event.id, event);
  });

  return mergeState({
    ...left,
    profile,
    initialized: left.initialized || right.initialized,
    days,
    measurements: mergeMeasurements(left.measurements, right.measurements),
    xpEvents: [...xpMap.values()],
    achievements,
    prs,
    weeklyBosses,
    tasks: mergeTasks(left.tasks, right.tasks),
    settings: {
      ...right.settings,
      ...left.settings,
      profileUpdatedAt: Math.max(leftProfileAt, rightProfileAt)
    }
  });
}

function scheduleCloudSync() {
  if (cloudSyncSuspended || cloudSyncInFlight) return;
  if (!state.settings || !state.settings.syncKey) return;
  clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(() => {
    syncNow({ silent: true });
  }, 2600);
}

async function syncNow(options = {}) {
  const key = state.settings && state.settings.syncKey;
  if (!key) {
    if (!options.silent) notify('Set up cloud copy first.', 'red');
    return false;
  }
  if (cloudSyncInFlight) return false;
  if (!syncAvailable()) {
    if (!options.silent) notify('Cloud sync needs a secure HTTPS browser.', 'red');
    return false;
  }

  clearTimeout(cloudSyncTimer);
  cloudSyncInFlight = true;
  cloudSyncSuspended = true;
  try {
    const remote = await fetchRemoteState(key);
    if (options.requireRemote && !remote) throw new Error('NO_REMOTE');
    if (remote) state = mergeStates(state, remote);
    saveState();
    await pushRemoteState(key);
    state.settings.lastSyncAt = Date.now();
    state.settings.lastSyncStatus = 'ok';
    state.settings.lastSyncError = '';
    saveState();
    if (options.render !== false) renderAll();
    if (!options.silent) notify('Cloud copy updated.');
    return true;
  } catch (error) {
    console.error('Forge cloud sync failed.', error);
    state.settings.lastSyncStatus = 'error';
    state.settings.lastSyncError = String(error.message || error);
    saveState();
    if (!options.silent) {
      notify(error.message === 'NO_REMOTE' ? 'No cloud copy found for that key.' : 'Cloud sync failed. Check connection.', 'red');
    }
    if (currentView === 'me') renderMe();
    return false;
  } finally {
    cloudSyncInFlight = false;
    cloudSyncSuspended = false;
  }
}

async function createCloudSyncKey() {
  if (!syncAvailable()) {
    notify('Cloud sync needs a secure HTTPS browser.', 'red');
    return;
  }
  if (state.settings.syncKey && !window.confirm('Replace the current cloud sync key? The old encrypted copy stays online but this device will stop using it.')) {
    return;
  }
  state.settings.syncKey = generateSyncKey();
  state.settings.syncCreatedAt = Date.now();
  state.settings.lastSyncAt = null;
  state.settings.lastSyncStatus = '';
  state.settings.lastSyncError = '';
  const pushed = await syncNow({ silent: true, render: false });
  renderAll();
  openCloudSyncModal();
  if (pushed) notify('Cloud copy created. Keep the key safe.', 'gold');
  else notify('Key created, but cloud sync failed. Tap Sync now when online.', 'red');
}

async function joinCloudSyncKey(key) {
  const clean = String(key || '').trim();
  if (clean.length < 20) {
    notify('That sync key looks too short.', 'red');
    return;
  }
  const previous = state.settings.syncKey;
  state.settings.syncKey = clean;
  saveState();
  const connected = await syncNow({ silent: true, requireRemote: true, render: false });
  if (!connected) {
    state.settings.syncKey = previous || '';
    saveState();
    openCloudSyncModal();
    notify('No cloud copy found for that key.', 'red');
    return;
  }
  renderAll();
  openCloudSyncModal();
  notify('Cloud copy connected.');
}

async function copyCloudSyncKey() {
  const key = state.settings.syncKey;
  if (!key) return;
  try {
    await navigator.clipboard.writeText(key);
    notify('Sync key copied.');
  } catch (error) {
    console.error(error);
    notify('Could not copy. Long-press the key to select it.', 'red');
  }
}

function disableCloudSync() {
  if (!window.confirm('Turn off cloud copy on this device? The encrypted cloud copy stays online.')) return;
  delete state.settings.syncKey;
  state.settings.lastSyncAt = null;
  state.settings.lastSyncStatus = '';
  state.settings.lastSyncError = '';
  saveState();
  closeModal();
  renderAll();
  notify('Cloud copy turned off on this device.');
}

function lastSyncLabel() {
  const timestamp = Number(state.settings.lastSyncAt) || 0;
  if (!timestamp) return 'Waiting';
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function cloudSyncCardHTML() {
  const key = state.settings.syncKey;
  return `
    <section class="card settings-card">
      <div class="section-head">
        <h3>Cloud copy</h3>
        <span class="phase-pill" style="${key ? '' : 'border-color:var(--line);background:rgba(255,255,255,.04);color:var(--faint)'}">${key ? 'ON' : 'OFF'}</span>
      </div>
      <div class="settings-list">
        ${settingsRow('Phone + PC', key ? 'Encrypted logs synced between devices' : 'Keep the same logs on phone and PC', `<button class="btn btn-small ${key ? 'btn-ghost' : 'btn-primary'}" type="button" data-action="cloud-sync">${key ? 'Manage' : 'Set up'}</button>`)}
        ${key ? settingsRow('Last sync', state.settings.lastSyncStatus === 'error' ? 'Last attempt failed. Retries on next edit.' : 'Private and encrypted', `<b>${esc(lastSyncLabel())}</b>`) : ''}
        ${key ? settingsRow('Sync now', 'Pull, merge and push changes', '<button class="btn btn-small btn-ghost" type="button" data-action="sync-now">Sync</button>') : ''}
      </div>
    </section>
  `;
}

function openCloudSyncModal() {
  const key = state.settings.syncKey;
  if (!key) {
    openModal({
      title: 'Cloud copy',
      eyebrow: 'PHONE + PC',
      body: `
        <div class="stack-sm">
          <p class="helper">Cloud copy keeps your logs on your phone and PC without an account. Forge encrypts the data on this device with a key only you hold, then stores only the encrypted blob in a free Firebase database. The server cannot read it.</p>
          <button class="btn btn-primary btn-wide" type="button" data-action="create-sync-key">Create new sync key</button>
          <div class="divider"></div>
          <form id="join-sync-form" class="form-grid">
            <div class="field">
              <label for="sync-key-input">Already have a sync key?</label>
              <input id="sync-key-input" name="syncKey" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="FRG-...">
            </div>
            <button class="btn btn-ghost btn-wide" type="submit">Join with key</button>
          </form>
          <p class="helper">On your PC, open this same Forge link, choose Set up, paste the key, and the logs will merge. Progress photos stay on the device and are not uploaded.</p>
        </div>
      `,
      footer: `<button class="btn btn-ghost" type="button" data-close-modal>Close</button>`
    });
    const form = document.getElementById('join-sync-form');
    if (form) {
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(form);
        joinCloudSyncKey(data.get('syncKey'));
      });
    }
    return;
  }

  openModal({
    title: 'Cloud copy',
    eyebrow: 'ENCRYPTED SYNC',
    body: `
      <div class="stack-sm">
        <div class="sync-key-box">
          <span>YOUR SYNC KEY</span>
          <code>${esc(key)}</code>
        </div>
        <p class="helper">Keep this key private. Anyone with it can decrypt the cloud copy. Paste it into Forge on your PC under Cloud copy. The key stays on your devices; it is not posted anywhere.</p>
        <div class="settings-list">
          ${settingsRow('Status', state.settings.lastSyncStatus === 'error' ? 'Sync error. Check connection.' : 'Encryption active', `<b>${state.settings.lastSyncStatus === 'error' ? 'RETRY' : 'ON'}</b>`)}
          ${settingsRow('Last sync', 'Phone and PC share the same encrypted state', `<b>${esc(lastSyncLabel())}</b>`)}
          ${settingsRow('What syncs', 'Weight, food, workouts, steps, sleep, XP, achievements', '<b>Logs only</b>')}
        </div>
        <div class="program-actions">
          <button class="btn btn-primary" type="button" data-action="sync-now">Sync now</button>
          <button class="btn btn-ghost" type="button" data-action="copy-sync-key">Copy key</button>
        </div>
        <button class="btn btn-danger btn-wide" type="button" data-action="disable-cloud">Turn off on this device</button>
        <p class="helper">The PC copy updates when you open Forge there and tap Sync now. Your phone pushes changes automatically after you log.</p>
      </div>
    `,
    footer: `<button class="btn btn-ghost" type="button" data-close-modal>Close</button>`
  });
}
