'use strict';

function switchView(view) {
  currentView = view;
  closeModal();
  document.querySelectorAll('.view').forEach((element) => {
    element.classList.toggle('active', element.dataset.view === view);
  });
  document.querySelectorAll('.nav-btn').forEach((element) => {
    element.classList.toggle('active', element.dataset.nav === view);
  });
  window.scrollTo({ top: 0, behavior: 'auto' });
  if (view === 'today') renderToday();
  if (view === 'deen') {
    renderDeen();
    if (prayerLocationReady()) ensurePrayerTimes();
  }
  if (view === 'life') renderLife();
  if (view === 'train') renderTrain();
  if (view === 'progress') {
    renderProgress();
    requestAnimationFrame(drawProgressCharts);
  }
  if (view === 'me') renderMe();
}

async function handleAction(action, element) {
  switch (action) {
    case 'toggle-set':
      toggleSet(Number(element.dataset.ex), Number(element.dataset.set));
      break;
    case 'add-set':
      addSet(Number(element.dataset.ex));
      break;
    case 'finish-workout':
      finishWorkout();
      break;
    case 'restart-workout':
      restartWorkout();
      break;
    case 'rest':
      startRest(Number(element.dataset.seconds) || 90);
      break;
    case 'start-workout':
      startWorkout(element.dataset.workoutId);
      break;
    case 'resume-workout':
      openWorkoutModal();
      break;
    case 'edit-plan':
      openSetupModal();
      break;
    case 'how-it-works':
      openHowItWorksModal();
      break;
    case 'export':
      await exportBackup();
      break;
    case 'reset':
      await resetAll();
      break;
    case 'install':
      await installApp();
      break;
    case 'view-photo':
      viewPhoto(element.dataset.id);
      break;
    case 'delete-photo':
      await deletePhotoById(element.dataset.id);
      break;
    case 'cloud-sync':
      openCloudSyncModal();
      break;
    case 'create-sync-key':
      await createCloudSyncKey();
      break;
    case 'sync-now':
      await syncNow();
      break;
    case 'copy-sync-key':
      await copyCloudSyncKey();
      break;
    case 'disable-cloud':
      disableCloudSync();
      break;
    case 'prayer-toggle':
      togglePrayer(element.dataset.prayer);
      break;
    case 'prayer-jamaah':
      toggleJamaah(element.dataset.prayer);
      break;
    case 'dhikr-add':
      adjustDhikr(Number(element.dataset.amount) || 1);
      break;
    case 'dhikr-reset':
      resetDhikr();
      break;
    case 'deen-settings':
      openPrayerSettingsModal();
      break;
    case 'deen-refresh':
      await ensurePrayerTimes(true);
      notify('Prayer times refreshed.');
      break;
    case 'use-my-location':
      useMyLocationForPrayer();
      break;
    case 'ayah-load':
    case 'ayah-refresh':
      await ensureDailyAyah(true);
      break;
    case 'ayah-wallpaper':
      await generateAyahWallpaper();
      break;
    case 'reminder-settings':
      openReminderSettingsModal();
      break;
    case 'enable-notifications':
      await enableBrowserNotifications();
      break;
    case 'test-notification':
      await testNotification();
      break;
    case 'download-alarms':
      await downloadAlarmCalendar();
      break;
    case 'open-task':
      openTaskModal();
      break;
    case 'edit-task':
      openTaskModal(element.dataset.id);
      break;
    case 'toggle-task':
      toggleTask(element.dataset.id);
      break;
    case 'delete-task':
      archiveTask(element.dataset.id);
      break;
    case 'manage-tasks':
      openManageTasksModal();
      break;
    case 'open-diary':
      openDiaryModal(element.dataset.date || todayKey());
      break;
    case 'regenerate-diary':
      regenerateDiary(element.dataset.date || todayKey());
      break;
    default:
      break;
  }
}

function handleGlobalClick(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const nav = target.closest('[data-nav]');
  if (nav) {
    switchView(nav.dataset.nav);
    return;
  }

  const close = target.closest('[data-close-modal]');
  if (close) {
    closeModal();
    return;
  }

  const log = target.closest('[data-log]');
  if (log) {
    openLogModal(log.dataset.log);
    return;
  }

  const metric = target.closest('[data-metric]');
  if (metric) {
    chartMetric = metric.dataset.metric;
    renderProgress();
    return;
  }

  const actionElement = target.closest('[data-action]');
  if (actionElement) {
    handleAction(actionElement.dataset.action, actionElement).catch((error) => {
      console.error(error);
      notify('Something went wrong. Try again.', 'red');
    });
  }
}

async function handleGlobalChange(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;

  if (target.matches('[data-set-input]')) {
    const day = state.days[todayKey()];
    if (!day || !day.workout) return;
    const exercise = day.workout.exercises[Number(target.dataset.ex)];
    const set = exercise && exercise.sets[Number(target.dataset.set)];
    if (!set) return;
    const field = target.dataset.field;
    const value = toNumber(target.value);
    set[field] = value === null ? '' : value;
    day.updatedAt = Date.now();
    saveState();
    return;
  }

  if (target.matches('[data-photo-input]')) {
    await handlePhotoInput(target);
    return;
  }

  if (target.id === 'importFile') {
    const file = target.files && target.files[0];
    if (file) {
      await importBackup(file);
      target.value = '';
    }
  }
}

function bindEvents() {
  document.addEventListener('click', handleGlobalClick);
  document.addEventListener('change', (event) => {
    handleGlobalChange(event).catch((error) => {
      console.error(error);
      notify('Could not apply that change.', 'red');
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeModal();
  });
  window.addEventListener('resize', debounce(() => {
    if (currentView === 'progress') drawProgressCharts();
  }, 180));
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (state.settings.syncKey) setTimeout(() => syncNow({ silent: true }), 500);
    if (notificationPermission() === 'granted') scheduleAllReminders();
  });
  window.addEventListener('online', () => {
    if (state.settings.syncKey) syncNow({ silent: true });
    if (notificationPermission() === 'granted') scheduleAllReminders();
  });
}

function init() {
  bindEvents();
  hydratePrayerCache();
  hydrateDailyAyah();
  renderAll();
  switchView('today');
  if (prayerLocationReady()) {
    setTimeout(() => ensurePrayerTimes(), 700);
  }
  if (!dailyAyahState.data) {
    setTimeout(() => ensureDailyAyah(), 900);
  }
  if (notificationPermission() === 'granted') {
    setTimeout(() => scheduleAllReminders(), 1200);
  }
  setInterval(() => {
    updateDeenClocks();
    if (prayerState.data && prayerState.key !== prayerCacheKey()) {
      ensurePrayerTimes(true);
    }
  }, 30000);
  if (!state.initialized) {
    setTimeout(() => openSetupModal(), 320);
  }
  if (state.settings.syncKey) {
    setTimeout(() => syncNow({ silent: true }), 900);
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => console.error('Service worker failed.', error));
    });
  }
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
