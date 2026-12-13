'use strict';

const LIFE_CATEGORIES = ['Deen', 'Work', 'Health', 'Family', 'Personal'];
const LIFE_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function activeTasks() {
  return (state.tasks || []).filter((task) => task && !task.archived);
}

function taskVisibleOn(task, dateKey) {
  if (!task || task.archived) return false;
  if (task.repeat === 'daily') return true;
  if (task.repeat === 'weekly') return new Date(`${dateKey}T12:00:00`).getDay() === Number(task.weekday);
  if (task.repeat === 'once') {
    if (!task.dueDate || task.dueDate > dateKey) return false;
    return !task.completedAt || task.completedDate === dateKey;
  }
  return false;
}

function taskDoneOn(task, dateKey) {
  if (!task) return false;
  if (task.repeat === 'once') return Boolean(task.completedAt);
  const day = state.days[dateKey];
  return Boolean(day && day.tasks && day.tasks[task.id] && day.tasks[task.id].done);
}

function visibleTasks(dateKey = todayKey()) {
  return activeTasks()
    .filter((task) => taskVisibleOn(task, dateKey))
    .sort((left, right) => {
      const leftDone = taskDoneOn(left, dateKey) ? 1 : 0;
      const rightDone = taskDoneOn(right, dateKey) ? 1 : 0;
      if (leftDone !== rightDone) return leftDone - rightDone;
      return String(left.reminderTime || '99:99').localeCompare(String(right.reminderTime || '99:99')) ||
        String(left.title).localeCompare(String(right.title));
    });
}

function upcomingTasks(dateKey = todayKey()) {
  const limit = addDays(dateKey, 30);
  return activeTasks()
    .filter((task) => task.repeat === 'once' && !task.completedAt && task.dueDate && task.dueDate > dateKey && task.dueDate <= limit)
    .sort((left, right) => String(left.dueDate).localeCompare(String(right.dueDate)));
}

function taskSummary(dateKey = todayKey()) {
  const tasks = visibleTasks(dateKey);
  return {
    total: tasks.length,
    done: tasks.filter((task) => taskDoneOn(task, dateKey)).length,
    tasks
  };
}

function taskRepeatLabel(task) {
  if (task.repeat === 'daily') return 'Daily';
  if (task.repeat === 'weekly') return `Weekly / ${LIFE_WEEKDAYS[Number(task.weekday)] || 'Sunday'}`;
  if (task.repeat === 'once') return task.dueDate ? `Once / ${formatDate(task.dueDate, { month: 'short', day: 'numeric' })}` : 'Once';
  return 'Task';
}

function toggleTask(taskId) {
  const task = activeTasks().find((entry) => entry.id === taskId);
  if (!task) return;
  const dateKey = todayKey();
  const day = ensureDay(dateKey);
  if (!day.tasks) day.tasks = {};
  if (task.repeat === 'once') {
    if (task.completedAt) {
      delete task.completedAt;
      delete task.completedDate;
      day.tasks[task.id] = { done: false, at: Date.now() };
    } else {
      task.completedAt = Date.now();
      task.completedDate = dateKey;
      day.tasks[task.id] = { done: true, at: Date.now() };
    }
  } else {
    const current = day.tasks[task.id] || { done: false };
    day.tasks[task.id] = { done: !current.done, at: Date.now() };
  }
  task.updatedAt = Date.now();
  day.updatedAt = Date.now();
  saveState();
  renderLife();
  renderToday();
  if (notificationPermission() === 'granted') scheduleAllReminders();
}

function taskRowHTML(task, dateKey) {
  const done = taskDoneOn(task, dateKey);
  const meta = [task.category, taskRepeatLabel(task)];
  if (task.reminderTime) meta.push(task.reminderTime);
  return `
    <div class="task-row ${done ? 'done' : ''}">
      <button class="task-check" type="button" data-action="toggle-task" data-id="${escAttr(task.id)}" aria-label="Toggle task">
        ${done ? icon('check') : ''}
      </button>
      <div class="task-copy">
        <strong>${esc(task.title)}</strong>
        <span>${esc(meta.join(' / '))}</span>
      </div>
      <button class="icon-btn" type="button" data-action="edit-task" data-id="${escAttr(task.id)}" aria-label="Edit task">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4"/></svg>
      </button>
    </div>
  `;
}

function lifeTaskListHTML(dateKey) {
  const tasks = visibleTasks(dateKey);
  if (!tasks.length) {
    return '<div class="empty">No tasks for today. Add one thing that matters.</div>';
  }
  return tasks.map((task) => taskRowHTML(task, dateKey)).join('');
}

function lifeTodayCardHTML() {
  const summary = taskSummary(todayKey());
  const diary = state.days[todayKey()] && state.days[todayKey()].diary;
  return `
    <section class="card card-pad life-mini">
      <div class="section-head">
        <h3>Today's plan</h3>
        <p>${summary.done} / ${summary.total} tasks</p>
      </div>
      <p class="helper">${summary.total ? (summary.done === summary.total ? 'All tasks complete. Alhamdulillah.' : `${summary.total - summary.done} task${summary.total - summary.done === 1 ? '' : 's'} left today.`) : 'Add your daily tasks and let Forge build the diary from what you actually do.'}</p>
      <div class="deen-actions" style="margin-top:12px">
        <button class="btn btn-small btn-primary" type="button" data-nav="life">Open Life</button>
        <button class="btn btn-small btn-ghost" type="button" data-action="open-task">Add task</button>
        ${diary && diary.text ? '<button class="btn btn-small btn-ghost" type="button" data-action="open-diary" data-date="' + todayKey() + '">View diary</button>' : ''}
      </div>
    </section>
  `;
}

function renderLife() {
  const target = document.getElementById('view-life');
  if (!target) return;
  const today = todayKey();
  const summary = taskSummary(today);
  const upcoming = upcomingTasks(today);
  const shouldGenerate = currentView === 'life' || Boolean(state.days[today] && state.days[today].diary);
  let diaryChanged = shouldGenerate ? ensureDiary(today) : false;
  const recent = allDays()
    .filter((day) => day.date <= today && (hasLog(day.date) || (day.diary && day.diary.text)))
    .slice(-7)
    .reverse();
  if (shouldGenerate) {
    recent.forEach((day) => {
      if (ensureDiary(day.date)) diaryChanged = true;
    });
  }
  if (diaryChanged) saveState();
  const day = state.days[today] || {};
  const diary = day.diary || null;

  target.innerHTML = `
    <div class="stack">
      <div class="section-head">
        <div>
          <p class="eyebrow">PLAN / DO / REVIEW</p>
          <h3>Life</h3>
        </div>
        <p>${formatDate(today, { weekday: 'short', month: 'short', day: 'numeric' })}</p>
      </div>

      <section class="card card-pad">
        <div class="section-head">
          <h3>Today's tasks</h3>
          <p>${summary.done} / ${summary.total} done</p>
        </div>
        <div class="task-list">${lifeTaskListHTML(today)}</div>
        <div class="deen-actions" style="margin-top:12px">
          <button class="btn btn-small btn-primary" type="button" data-action="open-task">Add task</button>
          <button class="btn btn-small btn-ghost" type="button" data-action="manage-tasks">Manage all</button>
        </div>
      </section>

      ${upcoming.length ? `
        <section class="card card-pad">
          <div class="section-head"><h3>Upcoming</h3><p>Next 30 days</p></div>
          <div class="task-list">
            ${upcoming.slice(0, 5).map((task) => taskRowHTML(task, today)).join('')}
          </div>
        </section>
      ` : ''}

      <section class="card card-pad diary-card">
        <div class="section-head">
          <h3>Auto diary</h3>
          <p>${diary && diary.edited ? 'Edited by you' : 'Generated from today'}</p>
        </div>
        <form id="life-diary-form" class="form-grid" novalidate>
          <div class="field">
            <label for="life-diary-text">${formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}</label>
            <textarea id="life-diary-text" name="diary" placeholder="Your day will appear here after you log it.">${esc(diary ? diary.text : '')}</textarea>
          </div>
          <div class="deen-actions">
            <button class="btn btn-primary" type="submit">Save diary</button>
            <button class="btn btn-ghost" type="button" data-action="regenerate-diary" data-date="${today}">Regenerate</button>
          </div>
        </form>
        <p class="helper" style="margin-top:9px">The diary is drafted from your logs. Edit it freely; once you edit, Forge will not overwrite your words automatically.</p>
      </section>

      <div class="section-head"><h3>Recent days</h3><p>Your record</p></div>
      <section class="card card-pad">
        ${recent.length ? `<div class="diary-history">${recent.map((entry) => {
          const entryDiary = entry.diary;
          const snippet = entryDiary && entryDiary.text ? entryDiary.text.slice(0, 120) : 'No diary yet.';
          return `
            <button class="diary-history-row" type="button" data-action="open-diary" data-date="${escAttr(entry.date)}">
              <span>${formatDate(entry.date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
              <strong>${esc(snippet)}</strong>
            </button>
          `;
        }).join('')}</div>` : '<div class="empty">No history yet. Today is the first page.</div>'}
      </section>

      <p class="about">Tasks and diary are private. They sync through your encrypted cloud copy, not a public feed.</p>
    </div>
  `;

  const diaryForm = document.getElementById('life-diary-form');
  if (diaryForm) {
    diaryForm.addEventListener('submit', (event) => {
      event.preventDefault();
      saveDiary(diaryForm, today);
    });
  }
  scheduleTaskAlerts();
}

function openTaskModal(taskId = null) {
  const task = taskId ? activeTasks().find((entry) => entry.id === taskId) : null;
  const repeat = task ? task.repeat : 'once';
  const dueDate = task && task.dueDate ? task.dueDate : todayKey();
  const weekday = task && task.weekday !== undefined ? task.weekday : new Date().getDay();
  openModal({
    title: task ? 'Edit task' : 'New task',
    eyebrow: 'LIFE',
    body: `
      <form id="task-form" class="form-grid" novalidate>
        <div class="field">
          <label for="task-title">Task</label>
          <input id="task-title" name="title" type="text" value="${escAttr(task ? task.title : '')}" placeholder="What needs to be done?" required>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="task-category">Area</label>
            <select id="task-category" name="category">
              ${LIFE_CATEGORIES.map((category) => `<option value="${category}" ${task && task.category === category ? 'selected' : ''}>${category}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="task-repeat">Repeat</label>
            <select id="task-repeat" name="repeat">
              <option value="once" ${repeat === 'once' ? 'selected' : ''}>Once</option>
              <option value="daily" ${repeat === 'daily' ? 'selected' : ''}>Daily</option>
              <option value="weekly" ${repeat === 'weekly' ? 'selected' : ''}>Weekly</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="task-due-date">Due date <b>for once</b></label>
            <input id="task-due-date" name="dueDate" type="date" value="${escAttr(dueDate)}">
          </div>
          <div class="field">
            <label for="task-weekday">Weekday <b>for weekly</b></label>
            <select id="task-weekday" name="weekday">
              ${LIFE_WEEKDAYS.map((day, index) => `<option value="${index}" ${Number(weekday) === index ? 'selected' : ''}>${day}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="task-reminder">Reminder time <b>optional</b></label>
          <input id="task-reminder" name="reminderTime" type="time" value="${escAttr(task && task.reminderTime ? task.reminderTime : '')}">
        </div>
        <div class="field">
          <label for="task-notes">Notes</label>
          <textarea id="task-notes" name="notes" placeholder="Context, next step, or why it matters">${esc(task ? task.notes || '' : '')}</textarea>
        </div>
        <p class="helper">Daily tasks appear every day. Weekly tasks appear on the selected weekday. Once tasks appear on the due date and stay until completed.</p>
      </form>
    `,
    footer: `
      ${task ? '<button class="btn btn-danger" type="button" data-action="delete-task" data-id="' + escAttr(task.id) + '">Delete</button>' : ''}
      <button class="btn btn-primary" type="submit" form="task-form">Save task</button>
    `
  });
  const form = document.getElementById('task-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      saveTask(form, taskId);
    });
  }
}

function saveTask(form, taskId) {
  const data = new FormData(form);
  const title = String(data.get('title') || '').trim();
  if (!title) {
    notify('Give the task a title.', 'red');
    return;
  }
  const repeat = ['once', 'daily', 'weekly'].includes(String(data.get('repeat'))) ? String(data.get('repeat')) : 'once';
  const category = LIFE_CATEGORIES.includes(String(data.get('category'))) ? String(data.get('category')) : 'Personal';
  const dueDate = repeat === 'once' ? String(data.get('dueDate') || todayKey()) : '';
  const weekday = repeat === 'weekly' ? Number(data.get('weekday')) || 0 : null;
  const reminderTime = String(data.get('reminderTime') || '');
  const notes = String(data.get('notes') || '').trim();
  let task = taskId ? activeTasks().find((entry) => entry.id === taskId) : null;
  if (!task) {
    task = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
      archived: false
    };
    state.tasks.push(task);
  }
  task.title = title;
  task.category = category;
  task.repeat = repeat;
  task.dueDate = dueDate;
  task.weekday = weekday;
  task.reminderTime = reminderTime;
  task.notes = notes;
  task.updatedAt = Date.now();
  saveState();
  closeModal();
  renderLife();
  renderToday();
  if (notificationPermission() === 'granted') scheduleAllReminders();
  notify(taskId ? 'Task updated.' : 'Task added.');
}

function archiveTask(taskId) {
  const task = activeTasks().find((entry) => entry.id === taskId);
  if (!task) return;
  if (!window.confirm('Delete this task? It will be removed from your active plan.')) return;
  task.archived = true;
  task.updatedAt = Date.now();
  saveState();
  closeModal();
  renderAll();
  notify('Task deleted.');
}

function openManageTasksModal() {
  const tasks = activeTasks();
  openModal({
    title: 'All tasks',
    eyebrow: 'LIFE',
    body: tasks.length ? `
      <div class="task-list">
        ${tasks.map((task) => `
          <div class="task-row">
            <div class="task-copy">
              <strong>${esc(task.title)}</strong>
              <span>${esc([task.category, taskRepeatLabel(task), task.reminderTime].filter(Boolean).join(' / '))}</span>
            </div>
            <button class="icon-btn" type="button" data-action="edit-task" data-id="${escAttr(task.id)}" aria-label="Edit task">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4"/></svg>
            </button>
          </div>
        `).join('')}
      </div>
    ` : '<div class="empty">No tasks yet. Add your first one.</div>',
    footer: `<button class="btn btn-primary" type="button" data-action="open-task">Add task</button><button class="btn btn-ghost" type="button" data-close-modal>Close</button>`
  });
}

function diarySourceHash(day, dateKey) {
  const tasks = visibleTasks(dateKey).map((task) => ({
    id: task.id,
    title: task.title,
    done: taskDoneOn(task, dateKey)
  }));
  return JSON.stringify({
    weight: day.weight,
    calories: day.calories,
    protein: day.protein,
    steps: day.steps,
    water: day.water,
    sleep: day.sleep,
    notes: day.notes,
    workout: day.workout ? { name: day.workout.name, completed: day.workout.completed } : null,
    deen: day.deen || null,
    tasks
  });
}

function generateDiaryText(dateKey) {
  const day = state.days[dateKey] || {};
  const sentences = [];
  const deen = day.deen || {};
  const prayers = PRAYER_NAMES.filter((key) => deen.prayers && deen.prayers[key] && deen.prayers[key].done);
  if (prayers.length) {
    sentences.push(`I prayed ${prayers.map((key) => PRAYER_LABELS[key]).join(', ')} (${prayers.length}/5).`);
  }
  if (Number(deen.quranPages) > 0) sentences.push(`I read ${fmt(deen.quranPages, 1)} pages of Qur'an.`);
  if (Number(deen.dhikrCount) > 0) sentences.push(`I completed ${fmt(deen.dhikrCount, 0)} dhikr.`);
  if (deen.fasting) sentences.push('I fasted.');
  if (deen.sadaqah) sentences.push('I gave sadaqah.');
  if (deen.study) sentences.push('I made time for Islamic study.');
  if (deen.masjid) sentences.push('I went to the masjid.');
  if (deen.halal) sentences.push('I kept my food halal and tayyib.');
  if (Number(day.weight) > 0) sentences.push(`My weight was ${fmt(day.weight, 1)} kg.`);
  if (Number(day.steps) > 0) sentences.push(`I walked ${fmt(day.steps, 0)} steps.`);
  if (Number(day.water) > 0) sentences.push(`I drank ${fmt(day.water, 1)}L of water.`);
  if (Number(day.sleep) > 0) sentences.push(`I slept ${fmt(day.sleep, 1)} hours.`);
  if (day.workout && day.workout.completed) sentences.push(`I trained ${day.workout.name}.`);
  if (Number(day.calories) > 0) sentences.push(`I ate ${fmt(day.calories, 0)} kcal with ${fmt(day.protein || 0, 0)}g protein.`);
  const summary = taskSummary(dateKey);
  if (summary.total) {
    const doneTitles = summary.tasks.filter((task) => taskDoneOn(task, dateKey)).map((task) => task.title);
    sentences.push(`I completed ${summary.done} of ${summary.total} tasks${doneTitles.length ? `: ${doneTitles.join(', ')}` : ''}.`);
  }
  if (day.notes && day.notes.trim()) sentences.push(`Notes: ${day.notes.trim()}`);
  if (deen.reflection && deen.reflection.trim()) sentences.push(`Reflection: ${deen.reflection.trim()}`);
  if (!sentences.length) {
    return 'Alhamdulillah. A quiet day. No logs yet — a blank page is still a beginning.';
  }
  return `Alhamdulillah. ${sentences.join(' ')}`;
}

function ensureDiary(dateKey, force = false) {
  let day = state.days[dateKey];
  if (!day && dateKey === todayKey()) day = ensureDay(dateKey);
  if (!day) return false;
  const hash = diarySourceHash(day, dateKey);
  if (!force && day.diary && (day.diary.edited || day.diary.sourceHash === hash)) return false;
  day.diary = {
    text: generateDiaryText(dateKey),
    generatedAt: Date.now(),
    updatedAt: Date.now(),
    edited: false,
    sourceHash: hash
  };
  day.updatedAt = Date.now();
  return true;
}

function saveDiary(form, dateKey = todayKey()) {
  const data = new FormData(form);
  const day = ensureDay(dateKey);
  const text = String(data.get('diary') || '').trim();
  day.diary = {
    ...(day.diary || {}),
    text,
    edited: true,
    updatedAt: Date.now(),
    sourceHash: diarySourceHash(day, dateKey)
  };
  day.updatedAt = Date.now();
  saveState();
  renderLife();
  if (dateKey === todayKey()) renderToday();
  notify('Diary saved.');
}

function regenerateDiary(dateKey = todayKey()) {
  const day = state.days[dateKey];
  if (day && day.diary && day.diary.edited) {
    if (!window.confirm('Regenerate this diary from your logs? Your edited text will be replaced.')) return;
  }
  ensureDiary(dateKey, true);
  saveState();
  renderLife();
  if (dateKey === todayKey()) renderToday();
  if (document.getElementById('diary-modal-form')) openDiaryModal(dateKey);
  notify('Diary regenerated from your logs.');
}

function openDiaryModal(dateKey) {
  let changed = ensureDiary(dateKey);
  if (changed) saveState();
  const day = state.days[dateKey];
  const diary = day && day.diary ? day.diary : { text: '', edited: false };
  openModal({
    title: formatDate(dateKey, { weekday: 'long', month: 'long', day: 'numeric' }),
    eyebrow: 'AUTO DIARY',
    body: `
      <form id="diary-modal-form" class="form-grid" novalidate>
        <div class="field">
          <label for="diary-modal-text">Diary <b>${diary.edited ? 'edited by you' : 'auto draft'}</b></label>
          <textarea id="diary-modal-text" name="diary" style="min-height:240px">${esc(diary.text || '')}</textarea>
        </div>
        <p class="helper">Generated from your logs, then editable by you. Regenerating replaces the text with the latest draft from your data.</p>
      </form>
    `,
    footer: `
      <button class="btn btn-ghost" type="button" data-action="regenerate-diary" data-date="${escAttr(dateKey)}">Regenerate</button>
      <button class="btn btn-primary" type="submit" form="diary-modal-form">Save diary</button>
    `
  });
  const form = document.getElementById('diary-modal-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      saveDiary(form, dateKey);
      closeModal();
    });
  }
}
