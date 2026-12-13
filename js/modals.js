'use strict';

let modalBodyOverflow = '';

function openModal(options) {
  const root = document.getElementById('modal-root');
  const body = document.getElementById('modal-body');
  const foot = document.getElementById('modal-foot');
  const title = document.getElementById('modal-title');
  const eyebrow = document.getElementById('modal-eyebrow');
  if (!root || !body || !foot || !title || !eyebrow) return;

  const previousScroll = options.preserveScroll ? body.scrollTop : 0;
  title.textContent = options.title || 'Forge';
  eyebrow.textContent = options.eyebrow || 'FORGE';
  body.innerHTML = options.body || '';
  foot.innerHTML = options.footer || '';
  foot.classList.toggle('show', Boolean(options.footer));

  if (!root.classList.contains('open')) {
    modalBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => {
    if (options.preserveScroll) body.scrollTop = previousScroll;
    else body.scrollTop = 0;
  });
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root || !root.classList.contains('open')) return;
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = modalBodyOverflow || '';
}

function inputField(label, name, value, options = {}) {
  const type = options.type || 'number';
  const min = options.min !== undefined ? `min="${escAttr(options.min)}"` : '';
  const max = options.max !== undefined ? `max="${escAttr(options.max)}"` : '';
  const stepAttribute = type === 'number' ? 'step="any"' : '';
  const inputMode = type === 'number' ? 'inputmode="decimal"' : '';
  return `
    <div class="field">
      <label for="f-${escAttr(name)}">${esc(label)}${options.unit ? ` <b>${esc(options.unit)}</b>` : ''}</label>
      <input id="f-${escAttr(name)}" name="${escAttr(name)}" type="${escAttr(type)}" ${inputMode} ${stepAttribute} ${min} ${max} value="${escAttr(value)}" placeholder="${escAttr(options.placeholder || '')}">
    </div>
  `;
}

function selectField(label, name, value, options) {
  return `
    <div class="field">
      <label for="f-${escAttr(name)}">${esc(label)}</label>
      <select id="f-${escAttr(name)}" name="${escAttr(name)}">
        ${options.map((option) => `
          <option value="${escAttr(option.value)}" ${String(option.value) === String(value) ? 'selected' : ''}>${esc(option.label)}</option>
        `).join('')}
      </select>
    </div>
  `;
}

function textareaField(label, name, value, options = {}) {
  return `
    <div class="field">
      <label for="f-${escAttr(name)}">${esc(label)}</label>
      <textarea id="f-${escAttr(name)}" name="${escAttr(name)}" placeholder="${escAttr(options.placeholder || '')}">${esc(value)}</textarea>
    </div>
  `;
}

function openLogModal(kind) {
  const day = state.days[todayKey()] || {};
  const weightFields = `
    <div class="form-row">
      ${inputField('Weight', 'weight', day.weight, { unit: 'kg', step: '0.1', min: 40, max: 300 })}
      ${inputField('Body fat', 'bodyFat', day.bodyFat, { unit: '%', step: '0.1', min: 3, max: 70 })}
    </div>
    ${inputField('Waist', 'waist', day.waist, { unit: 'cm', step: '0.1', min: 40, max: 250 })}
  `;
  const nutritionFields = `
    <div class="form-row">
      ${inputField('Calories', 'calories', day.calories, { unit: 'kcal', step: '10', min: 0, max: 10000 })}
      ${inputField('Protein', 'protein', day.protein, { unit: 'g', step: '1', min: 0, max: 500 })}
    </div>
    ${textareaField('Notes', 'notes', day.notes, { placeholder: 'Meals, hunger, anything worth remembering' })}
  `;
  const activityFields = `
    <div class="form-row">
      ${inputField('Steps', 'steps', day.steps, { unit: 'steps', step: '100', min: 0, max: 100000 })}
      ${inputField('Water', 'water', day.water, { unit: 'L', step: '0.25', min: 0, max: 15 })}
    </div>
    ${inputField('Sleep', 'sleep', day.sleep, { unit: 'hours', step: '0.25', min: 0, max: 24 })}
  `;
  const checkinFields = `
    <div class="form-row">
      ${inputField('Weight', 'weight', day.weight, { unit: 'kg', step: '0.1', min: 40, max: 300 })}
      ${inputField('Body fat', 'bodyFat', day.bodyFat, { unit: '%', step: '0.1', min: 3, max: 70 })}
    </div>
    <div class="form-row">
      ${inputField('Waist', 'waist', day.waist, { unit: 'cm', step: '0.1', min: 40, max: 250 })}
      ${inputField('Sleep', 'sleep', day.sleep, { unit: 'hours', step: '0.25', min: 0, max: 24 })}
    </div>
    <div class="form-row">
      ${inputField('Calories', 'calories', day.calories, { unit: 'kcal', step: '10', min: 0, max: 10000 })}
      ${inputField('Protein', 'protein', day.protein, { unit: 'g', step: '1', min: 0, max: 500 })}
    </div>
    <div class="form-row">
      ${inputField('Steps', 'steps', day.steps, { unit: 'steps', step: '100', min: 0, max: 100000 })}
      ${inputField('Water', 'water', day.water, { unit: 'L', step: '0.25', min: 0, max: 15 })}
    </div>
    ${textareaField('Notes', 'notes', day.notes, { placeholder: 'Energy, hunger, joints, anything worth remembering' })}
  `;

  const presets = {
    weight: {
      title: 'Log weight',
      eyebrow: 'MEASUREMENT',
      body: weightFields,
      helper: 'Weigh in first thing, after the bathroom and before food. Judge the weekly average, not one reading.'
    },
    nutrition: {
      title: 'Log nutrition',
      eyebrow: 'DAILY INTAKE',
      body: nutritionFields,
      helper: 'Enter the running total for the day, not one meal. Protein and calories are the two numbers that matter most.'
    },
    activity: {
      title: 'Log activity',
      eyebrow: 'DAILY HABITS',
      body: activityFields,
      helper: 'Steps, water and sleep are the recovery engine behind the training.'
    },
    checkin: {
      title: 'Daily check-in',
      eyebrow: 'FULL LOG',
      body: checkinFields,
      helper: 'Fill what you know. Four or more metrics completes the daily check-in quest.'
    }
  };
  const preset = presets[kind] || presets.checkin;

  openModal({
    title: preset.title,
    eyebrow: preset.eyebrow,
    body: `
      <form id="log-form" class="form-grid" novalidate>
        ${preset.body}
        <p class="helper">${preset.helper}</p>
      </form>
    `,
    footer: `<button class="btn btn-primary" type="submit" form="log-form">Save log</button>`
  });

  const form = document.getElementById('log-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      handleLogSubmit(kind, form);
    });
  }
}

function handleLogSubmit(kind, form) {
  const data = new FormData(form);
  const day = ensureDay(todayKey());
  ['weight', 'bodyFat', 'waist', 'calories', 'protein', 'steps', 'water', 'sleep'].forEach((key) => {
    if (!data.has(key)) return;
    const value = toNumber(data.get(key));
    if (value !== null) day[key] = value;
  });
  if (data.has('notes')) day.notes = String(data.get('notes') || '').trim();
  day.updatedAt = Date.now();
  if (day.weight !== null || day.waist !== null || day.bodyFat !== null) {
    recordMeasurement(todayKey(), {
      weight: day.weight,
      waist: day.waist,
      bodyFat: day.bodyFat
    });
  }
  closeModal();
  const messages = {
    weight: 'Weight logged.',
    nutrition: 'Nutrition logged.',
    activity: 'Activity logged.',
    checkin: 'Check-in saved.'
  };
  commit(messages[kind] || 'Saved.');
}

function openSetupModal() {
  const onboarding = !state.initialized;
  const profile = state.profile;
  const body = `
    <form id="profile-form" class="form-grid" novalidate>
      <div class="form-row">
        ${inputField('Name', 'name', profile.name, { type: 'text', placeholder: 'Your name' })}
        ${inputField('Age', 'age', profile.age, { unit: 'years', step: '1', min: 14, max: 100 })}
      </div>
      <div class="form-row">
        ${inputField(onboarding ? 'Current weight' : 'Start weight', 'startWeight', profile.startWeight, { unit: 'kg', step: '0.1', min: 40, max: 300 })}
        ${inputField('Height', 'height', profile.height, { unit: 'cm', step: '1', min: 120, max: 230 })}
      </div>
      <div class="form-row">
        ${inputField('Goal weight', 'goalWeight', profile.goalWeight, { unit: 'kg', step: '0.1', min: 40, max: 200 })}
        ${selectField('Training phase', 'trainingPhase', profile.trainingPhase, [
          { value: 'foundation', label: 'Phase 1: 3 full-body days' },
          { value: 'split', label: 'Phase 2: 4 upper/lower days' }
        ])}
      </div>
      <div class="divider"></div>
      <div class="form-row">
        ${inputField('Daily calories', 'calorieTarget', profile.calorieTarget, { unit: 'kcal', step: '50', min: 1500, max: 5000 })}
        ${inputField('Protein', 'proteinTarget', profile.proteinTarget, { unit: 'g', step: '5', min: 80, max: 300 })}
      </div>
      <div class="form-row">
        ${inputField('Steps', 'stepTarget', profile.stepTarget, { unit: 'steps', step: '500', min: 1000, max: 30000 })}
        ${inputField('Water', 'waterTarget', profile.waterTarget, { unit: 'L', step: '0.25', min: 1, max: 8 })}
      </div>
      <div class="form-row">
        ${inputField('Sleep', 'sleepTarget', profile.sleepTarget, { unit: 'hours', step: '0.5', min: 4, max: 12 })}
      </div>
      <p class="helper">${onboarding
        ? 'This creates a private profile on this device. No account, no subscription. Cloud copy is optional and encrypted. Your starting weight becomes the anchor for every change.'
        : 'Adjust targets after 3 weeks using your weekly average. A 0.5-0.8 kg loss per week is the goal.'}</p>
    </form>
  `;

  openModal({
    title: onboarding ? 'Initialize Forge' : 'Edit my plan',
    eyebrow: onboarding ? 'WELCOME' : 'SETTINGS',
    body,
    footer: `<button class="btn btn-primary" type="submit" form="profile-form">${onboarding ? 'Start my run' : 'Save plan'}</button>`
  });

  const form = document.getElementById('profile-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      saveProfile(form, onboarding);
    });
  }
}

function saveProfile(form, onboarding) {
  const data = new FormData(form);
  const previous = state.profile;
  const startWeight = toNumber(data.get('startWeight')) ?? previous.startWeight;
  const next = {
    ...previous,
    name: String(data.get('name') || '').trim() || 'Omar',
    age: toNumber(data.get('age')) ?? previous.age,
    height: toNumber(data.get('height')) ?? previous.height,
    startWeight,
    goalWeight: toNumber(data.get('goalWeight')) ?? previous.goalWeight,
    calorieTarget: toNumber(data.get('calorieTarget')) ?? previous.calorieTarget,
    proteinTarget: toNumber(data.get('proteinTarget')) ?? previous.proteinTarget,
    stepTarget: toNumber(data.get('stepTarget')) ?? previous.stepTarget,
    waterTarget: toNumber(data.get('waterTarget')) ?? previous.waterTarget,
    sleepTarget: toNumber(data.get('sleepTarget')) ?? previous.sleepTarget,
    trainingPhase: data.get('trainingPhase') === 'split' ? 'split' : 'foundation'
  };
  state.profile = next;
  state.initialized = true;
  state.settings.profileUpdatedAt = Date.now();

  if (onboarding) {
    const today = todayKey();
    const day = ensureDay(today);
    day.weight = startWeight;
    recordMeasurement(today, { weight: startWeight });
  }

  closeModal();
  commit(onboarding ? 'Forge initialized. Level 1 begins.' : 'Plan updated.');
}

function workoutModalHTML(workout) {
  const doneSets = workoutDoneSets(workout);
  const totalSets = workoutTotalSets(workout);
  const percent = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;
  const locked = workout.completed;

  return `
    <div class="workout-summary">
      <div>
        <strong>${esc(workout.name)}</strong>
        <span>${doneSets} / ${totalSets} sets logged - ${esc(workout.focus || 'Training')}</span>
      </div>
      <span class="phase-pill">${workout.completed ? 'COMPLETE' : `${percent}%`}</span>
    </div>

    ${workout.exercises.map((exercise, exerciseIndex) => `
      <section class="exercise-card">
        <div class="exercise-head">
          <div>
            <h4>${esc(exercise.name)}</h4>
            <span>${exercise.targetSets} x ${esc(exercise.targetReps)}</span>
          </div>
          ${state.prs[exercise.name] ? `<span class="pr-note">PR ${fmt(state.prs[exercise.name].weight, 1)}kg x ${fmt(state.prs[exercise.name].reps, 0)}</span>` : ''}
        </div>
        <div class="set-table">
          <div class="set-head"><span>Set</span><span>Weight</span><span>Reps</span><span>Done</span></div>
          ${exercise.sets.map((set, setIndex) => `
            <div class="set-row">
              <span class="set-num">${setIndex + 1}</span>
              <input type="number" inputmode="decimal" step="any" min="0" placeholder="kg" value="${escAttr(set.weight)}" data-set-input data-ex="${exerciseIndex}" data-set="${setIndex}" data-field="weight" ${locked ? 'disabled' : ''}>
              <input type="number" inputmode="numeric" step="1" min="0" placeholder="reps" value="${escAttr(set.reps)}" data-set-input data-ex="${exerciseIndex}" data-set="${setIndex}" data-field="reps" ${locked ? 'disabled' : ''}>
              <button type="button" class="set-check ${set.done ? 'done' : ''}" data-action="toggle-set" data-ex="${exerciseIndex}" data-set="${setIndex}" ${locked ? 'disabled' : ''} aria-label="Toggle set ${setIndex + 1}">
                ${icon('check')}
              </button>
            </div>
          `).join('')}
        </div>
        ${locked ? '' : `<div class="exercise-foot"><button type="button" class="add-set" data-action="add-set" data-ex="${exerciseIndex}">+ add set</button></div>`}
      </section>
    `).join('')}

    ${locked ? '' : `
      <div class="rest-row">
        <span>Rest</span>
        <button type="button" data-action="rest" data-seconds="60">60s</button>
        <button type="button" data-action="rest" data-seconds="90">90s</button>
        <button type="button" data-action="rest" data-seconds="120">120s</button>
      </div>
      <p class="helper" style="margin-top:10px">Tap the check when a set is done. Weight and reps are remembered for the next session. Finish the session for +80 XP.</p>
    `}
  `;
}

function openWorkoutModal(preserveScroll = false) {
  const day = state.days[todayKey()];
  if (!day || !day.workout) {
    notify('No workout started yet.');
    return;
  }
  const workout = day.workout;
  const footer = workout.completed
    ? `<button class="btn btn-primary" type="button" data-close-modal>Done</button>`
    : `<button class="btn btn-ghost" type="button" data-action="finish-workout">Finish workout</button><button class="btn btn-primary" type="button" data-close-modal>Keep open</button>`;

  openModal({
    title: workout.completed ? 'Session log' : 'Workout live',
    eyebrow: workout.completed ? 'COMPLETED' : 'IN PROGRESS',
    body: workoutModalHTML(workout),
    footer,
    preserveScroll
  });
}

function openHowItWorksModal() {
  const progress = levelProgress();
  openModal({
    title: 'How leveling works',
    eyebrow: 'SYSTEM',
    body: `
      <div class="stack-sm">
        <p class="helper">Every useful action earns XP. XP never expires and is never taken away. Missing a day breaks the streak, not your level.</p>
        <div class="settings-list">
          ${settingsRow('Daily quests', 'Weight, protein, calories, steps, water, sleep, check-in, workout', '<b>20-80 XP each</b>')}
          ${settingsRow('Logged set', 'Each completed set in a workout', '<b>+2 XP</b>')}
          ${settingsRow('Personal record', 'Beat your estimated 1RM on an exercise', '<b>+50 XP</b>')}
          ${settingsRow('Weekly boss', 'Clear all five weekly objectives', '<b>+200 XP</b>')}
          ${settingsRow('Achievement', 'Milestones for weight, workouts, streaks and records', '<b>+50-1000 XP</b>')}
        </div>
        <div class="divider"></div>
        <p class="helper"><b style="color:var(--text)">Levels:</b> Level 1 to 2 needs 100 XP. Each level after that needs 50 XP more than the last. You are currently Level ${progress.level} with ${fmt(totalXp(), 0)} total XP.</p>
        <p class="helper"><b style="color:var(--text)">Ranks:</b> Initiate, Iron, Bronze, Silver, Gold, Platinum, Diamond, Elite, Legend. Ranks are cosmetic. They exist to make the boring days feel like progress.</p>
        <p class="helper"><b style="color:var(--text)">The real goal:</b> Use XP to reinforce the behaviours that drive fat loss and muscle retention, not to chase points at the expense of recovery.</p>
      </div>
    `,
    footer: `<button class="btn btn-primary" type="button" data-close-modal>Understood</button>`
  });
}

function openInstallModal() {
  openModal({
    title: 'Install Forge',
    eyebrow: 'HOME SCREEN',
    body: `
      <div class="stack-sm">
        <p class="helper">Forge is a PWA. Installing it gives you a full-screen app icon and offline access. It is still the same local-only data.</p>
        <div class="settings-list">
          ${settingsRow('iPhone / iPad', 'Open in Safari, tap Share, then Add to Home Screen', '<b>Safari</b>')}
          ${settingsRow('Android', 'Open in Chrome, tap the menu, then Install app or Add to Home screen', '<b>Chrome</b>')}
          ${settingsRow('Desktop', 'Use the install icon in the browser address bar', '<b>Chrome / Edge</b>')}
        </div>
        <p class="helper">The app needs to be opened from a web address (https) or a local server for installation. Opening the HTML file directly will not install it.</p>
      </div>
    `,
    footer: `<button class="btn btn-primary" type="button" data-close-modal>Close</button>`
  });
}

async function installApp() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch (error) {
      console.error(error);
    }
    deferredInstallPrompt = null;
    notify('Install prompt opened.');
    return;
  }
  openInstallModal();
}

function viewPhoto(id) {
  const photo = photoCache.find((entry) => String(entry.id) === String(id));
  if (!photo) return;
  openModal({
    title: formatDate(photo.date, { month: 'long', day: 'numeric', year: 'numeric' }),
    eyebrow: 'PROGRESS PHOTO',
    body: `<img src="${photo.data}" alt="Progress photo" style="width:100%;display:block;border-radius:14px">`,
    footer: `<button class="btn btn-danger" type="button" data-action="delete-photo" data-id="${escAttr(photo.id)}">Delete</button><button class="btn btn-ghost" type="button" data-close-modal>Close</button>`
  });
}

async function deletePhotoById(id) {
  if (!window.confirm('Delete this progress photo? This cannot be undone.')) return;
  try {
    await removePhoto(id);
    closeModal();
    await renderPhotos();
    notify('Photo deleted.');
  } catch (error) {
    console.error(error);
    notify('Could not delete photo.', 'red');
  }
}

async function handlePhotoInput(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    notify('Saving photo...');
    const data = await compressImage(file);
    await savePhoto(data);
    input.value = '';
    await renderPhotos();
    notify('Progress photo saved.');
  } catch (error) {
    console.error(error);
    input.value = '';
    notify('Could not save that photo.', 'red');
  }
}

async function exportBackup() {
  try {
    const photos = await getPhotos().catch(() => []);
    const payload = {
      app: 'forge',
      version: 1,
      exportedAt: new Date().toISOString(),
      state,
      photos
    };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `forge-backup-${todayKey()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    notify('Backup downloaded.');
  } catch (error) {
    console.error(error);
    notify('Could not create backup.', 'red');
  }
}

async function importBackup(file) {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const imported = parsed && parsed.state ? parsed.state : parsed;
    if (!imported || !imported.profile || !imported.days) throw new Error('Not a Forge backup.');
    if (!window.confirm('Replace all Forge data on this device with this backup?')) return;

    state = mergeState(imported);
    saveState();

    if (parsed && Array.isArray(parsed.photos)) {
      await clearPhotos();
      for (const photo of parsed.photos) {
        if (photo && photo.id && photo.data) await putPhoto(photo);
      }
    }

    localStorage.removeItem(PRAYER_CACHE_KEY);
    prayerState.data = null;
    prayerState.key = '';
    closeModal();
    renderAll();
    if (prayerLocationReady()) ensurePrayerTimes(true);
    notify('Backup restored.');
  } catch (error) {
    console.error(error);
    notify('That file is not a valid Forge backup.', 'red');
  }
}

async function resetAll() {
  if (!window.confirm('Delete all Forge logs, XP, achievements and photos on this device?')) return;
  if (!window.confirm('This cannot be undone. Export a backup first if you need one. Continue?')) return;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(PRAYER_CACHE_KEY);
  try {
    await clearPhotos();
  } catch (error) {
    console.error(error);
  }
  location.reload();
}
