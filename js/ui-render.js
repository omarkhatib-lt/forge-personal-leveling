'use strict';

function renderAll() {
  renderHeader();
  renderToday();
  renderDeen();
  renderLife();
  renderTrain();
  renderProgress();
  renderMe();
  if (currentView === 'progress') requestAnimationFrame(drawProgressCharts);
}

function renderHeader() {
  const streak = document.getElementById('streakCount');
  if (streak) streak.textContent = String(computeStreak());
}

function levelCardHTML() {
  const total = totalXp();
  const progress = levelProgress(total);
  const rank = rankForLevel(progress.level);
  const lost = currentLoss();
  const change = lost >= 0 ? `-${fmt(lost, 1)}` : `+${fmt(Math.abs(lost), 1)}`;

  return `
    <section class="level-card">
      <div class="level-top">
        <div>
          <span class="rank-badge">${icon('shield')} ${esc(rank.name)}</span>
          <div class="level-number">
            <strong>${progress.level}</strong>
            <span>Level</span>
          </div>
        </div>
        <div style="text-align:right">
          <span class="eyebrow">TODAY</span>
          <div class="mono" style="margin-top:5px;font-size:17px;font-weight:850;color:var(--lime)">+${fmt(todayXp(), 0)} XP</div>
        </div>
      </div>
      <div class="xp-row">
        <span><b>${fmt(progress.current, 0)}</b> / ${fmt(progress.needed, 0)} XP to Level ${progress.level + 1}</span>
        <span>${fmt(total, 0)} total</span>
      </div>
      <div class="xp-track"><div class="xp-fill" style="width:${progress.percent.toFixed(1)}%"></div></div>
      <div class="level-meta">
        <div><span>Start</span><strong>${fmt(state.profile.startWeight, 1)} kg</strong></div>
        <div><span>Now</span><strong>${fmt(currentWeight().value, 1)} kg</strong></div>
        <div><span>Change</span><strong>${change} kg</strong></div>
      </div>
    </section>
  `;
}

function quickGridHTML(day) {
  const profile = state.profile;
  const tiles = [
    {
      key: 'weight',
      label: 'Weight',
      tone: 'scale',
      value: day.weight !== null && day.weight !== undefined
        ? `${fmt(day.weight, 1)} <small>kg</small>`
        : '<small>Log</small>'
    },
    {
      key: 'nutrition',
      label: 'Calories',
      tone: 'food',
      value: `${day.calories !== null && day.calories !== undefined ? fmt(day.calories, 0) : '--'} <small>/ ${fmt(profile.calorieTarget, 0)}</small>`
    },
    {
      key: 'nutrition',
      label: 'Protein',
      tone: 'food',
      value: `${day.protein !== null && day.protein !== undefined ? fmt(day.protein, 0) : '--'} <small>/ ${fmt(profile.proteinTarget, 0)}g</small>`
    },
    {
      key: 'activity',
      label: 'Steps',
      tone: 'steps',
      value: `${day.steps !== null && day.steps !== undefined ? fmt(day.steps, 0) : '--'} <small>/ ${fmt(profile.stepTarget, 0)}</small>`
    },
    {
      key: 'activity',
      label: 'Water',
      tone: 'water',
      value: `${day.water !== null && day.water !== undefined ? fmt(day.water, 1) : '--'} <small>/ ${fmt(profile.waterTarget, 1)}L</small>`
    },
    {
      key: 'activity',
      label: 'Sleep',
      tone: 'sleep',
      value: `${day.sleep !== null && day.sleep !== undefined ? fmt(day.sleep, 1) : '--'} <small>h</small>`
    }
  ];

  return `
    <div class="quick-grid">
      ${tiles.map((tile) => `
        <button class="quick-tile" type="button" data-log="${tile.key}">
          <span class="q-icon">${icon(tile.tone)}</span>
          <span class="q-label">${tile.label}</span>
          <span class="q-value">${tile.value}</span>
        </button>
      `).join('')}
    </div>
  `;
}

function questsHTML() {
  return getQuests().map((quest) => `
    <div class="quest ${quest.done ? 'done' : ''}">
      <span class="quest-check">${quest.done ? icon('check') : ''}</span>
      <div class="quest-copy">
        <strong>${esc(quest.label)}</strong>
        <span>${esc(quest.hint)}</span>
      </div>
      <span class="quest-xp">${quest.done ? 'DONE' : `+${quest.xp} XP`}</span>
    </div>
  `).join('');
}

function bossHTML(boss) {
  return `
    <section class="card boss card-pad">
      <div class="boss-head">
        <div class="boss-title">
          <span class="boss-mark">${icon('shield')}</span>
          <div>
            <p class="eyebrow">WEEKLY BOSS</p>
            <h3>${esc(boss.name)}</h3>
          </div>
        </div>
        <span class="phase-pill" style="border-color:rgba(255,116,116,.3);background:rgba(255,116,116,.1);color:var(--red)">${boss.complete ? 'DEFEATED' : `HP ${boss.hp}`}</span>
      </div>
      <div class="hp-bar"><div class="hp-fill" style="width:${boss.hp}%"></div></div>
      <div class="boss-objectives">
        ${boss.objectives.map((objective) => {
          const done = objective.value >= objective.target;
          return `
            <div class="boss-objective ${done ? 'done' : ''}">
              <span>${esc(objective.label)}</span>
              <b>${Math.min(objective.value, objective.target)} / ${objective.target}</b>
            </div>
          `;
        }).join('')}
      </div>
      <p class="helper" style="margin-top:10px">${boss.complete ? 'Boss cleared. A new boss arrives Monday.' : 'Each objective removes 20 HP. Clear all five for +200 XP.'}</p>
    </section>
  `;
}

function nextWorkoutHTML(day) {
  const workout = day.workout;
  let program;
  let action;
  let label;
  let subtitle;

  if (workout && !workout.completed) {
    program = { id: workout.programId, name: workout.name, focus: workout.focus };
    action = 'resume-workout';
    label = 'Resume';
    subtitle = 'Workout in progress';
  } else if (workout && workout.completed) {
    program = { id: workout.programId, name: workout.name, focus: workout.focus };
    action = 'resume-workout';
    label = 'View log';
    subtitle = 'Completed today';
  } else {
    program = getNextProgram();
    action = 'start-workout';
    label = 'Start';
    subtitle = program.focus;
  }

  return `
    <section class="card next-workout">
      <span class="next-icon">${icon('dumbbell')}</span>
      <div class="next-copy">
        <p class="eyebrow">${workout && workout.completed ? 'TODAY' : 'NEXT TRAINING'}</p>
        <strong>${esc(program.name)}</strong>
        <span>${esc(subtitle)}</span>
      </div>
      <button class="btn btn-small ${action === 'start-workout' ? 'btn-primary' : 'btn-ghost'}" type="button" data-action="${action}" data-workout-id="${escAttr(program.id)}">${label}</button>
    </section>
  `;
}

function renderToday() {
  const target = document.getElementById('view-today');
  if (!target) return;
  const today = state.days[todayKey()] || {};
  const quests = getQuests();
  const done = quests.filter((quest) => quest.done).length;

  target.innerHTML = `
    <div class="stack">
      ${levelCardHTML()}
      ${deenTodayCardHTML()}
      ${dailyAyahCardHTML(true)}
      ${lifeTodayCardHTML()}
      <div class="section-head">
        <h3>Quick log</h3>
        <button class="btn btn-small btn-ghost" type="button" data-log="checkin">Full check-in</button>
      </div>
      ${quickGridHTML(today)}
      <div class="section-head">
        <h3>Daily quests</h3>
        <p>${done} / ${quests.length} complete</p>
      </div>
      <section class="card card-pad"><div class="quest-list">${questsHTML()}</div></section>
      ${bossHTML(getBoss())}
      ${nextWorkoutHTML(today)}
      <p class="about">Every logged set, quest, personal record and boss adds XP. Your data is local-first; cloud copy is optional and encrypted.</p>
    </div>
  `;
  updateDeenClocks();
}

function renderTrain() {
  const target = document.getElementById('view-train');
  if (!target) return;
  const today = state.days[todayKey()] || {};
  const workout = today.workout;
  const program = getProgram();
  const next = getNextProgram();
  const doneSets = workoutDoneSets(workout);
  const totalSets = workoutTotalSets(workout);
  const percent = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;
  const phaseLabel = state.profile.trainingPhase === 'foundation'
    ? 'PHASE 1 / FOUNDATION'
    : 'PHASE 2 / SPLIT';

  const activeCard = workout ? `
    <section class="card card-pad workout-active">
      <div class="program-head">
        <div>
          <p class="eyebrow">${workout.completed ? 'COMPLETED TODAY' : 'IN PROGRESS'}</p>
          <h3>${esc(workout.name)}</h3>
          <p class="muted tiny">${doneSets} / ${totalSets} sets logged${workout.completed ? ' - session closed' : ''}</p>
        </div>
        <span class="phase-pill">${workout.completed ? 'DONE' : `${percent}%`}</span>
      </div>
      <div class="workout-progress">
        <div class="mini-track"><div class="mini-fill" style="width:${percent}%"></div></div>
        <b class="tiny mono">${percent}%</b>
      </div>
      <div class="program-actions">
        <button class="btn btn-primary" type="button" data-action="resume-workout">${workout.completed ? 'View log' : 'Resume workout'}</button>
      </div>
    </section>
  ` : '';

  target.innerHTML = `
    <div class="stack">
      <div class="section-head">
        <h3>Training</h3>
        <span class="phase-pill">${phaseLabel}</span>
      </div>
      ${activeCard}
      ${program.map((entry) => {
        const isNext = !workout && entry.id === next.id;
        const lockedToday = Boolean(workout && workout.completed);
        return `
          <article class="card program-card ${isNext ? 'workout-active' : ''}">
            <div class="program-head">
              <div>
                <p class="eyebrow">${isNext ? 'NEXT UP' : 'WORKOUT'}</p>
                <h3>${esc(entry.name)}</h3>
                <p class="muted tiny">${esc(entry.focus)}</p>
              </div>
              <span class="phase-pill">${entry.exercises.length} moves</span>
            </div>
            <div class="exercise-preview">
              ${entry.exercises.map((exercise) => `<span>${esc(exercise.name)}</span>`).join('')}
            </div>
            <div class="program-actions">
              <button class="btn ${isNext ? 'btn-primary' : 'btn-ghost'} btn-wide" type="button" data-action="start-workout" data-workout-id="${escAttr(entry.id)}" ${lockedToday ? 'disabled' : ''}>
                ${lockedToday ? 'Done today' : isNext ? 'Start session' : 'Start'}
              </button>
            </div>
          </article>
        `;
      }).join('')}
      <section class="card card-pad">
        <div class="section-head"><h3>Rules of the forge</h3></div>
        <div class="stack-sm">
          <p class="helper">Leave 1-2 reps in reserve. Add weight or reps when you hit the top of the range with clean form.</p>
          <p class="helper">Rest 90 seconds between working sets. Stop 1-2 sets short if form breaks or joints complain.</p>
          <p class="helper">Warm up 5 minutes on the bike or incline treadmill, then do 1-2 lighter ramp-up sets on the first lift.</p>
          <p class="helper">Every 8-10 weeks, take one lighter week at about half the sets.</p>
        </div>
      </section>
    </div>
  `;
}

function metricLabel() {
  if (chartMetric === 'waist') return 'Waist trend';
  if (chartMetric === 'bodyFat') return 'Body fat trend';
  return 'Weight trend';
}

function metricUnit() {
  if (chartMetric === 'bodyFat') return '%';
  return chartMetric === 'waist' ? 'cm' : 'kg';
}

function statHTML(label, value, unit, note) {
  return `
    <div class="stat">
      <span>${esc(label)}</span>
      <strong>${value}${unit ? ` <small>${esc(unit)}</small>` : ''}</strong>
      ${note ? `<em>${esc(note)}</em>` : ''}
    </div>
  `;
}

function achievementGridHTML() {
  return ACHIEVEMENTS.map((achievement) => {
    const done = Boolean(state.achievements[achievement.id]);
    return `
      <div class="achievement ${done ? 'unlocked' : ''}" title="${escAttr(achievement.desc)}">
        <span class="a-icon">${esc(achievement.code)}</span>
        <span class="a-name">${esc(achievement.name)}</span>
      </div>
    `;
  }).join('');
}

function prListHTML() {
  const entries = Object.entries(state.prs)
    .sort((left, right) => String(right[1].date).localeCompare(String(left[1].date)));
  if (!entries.length) return '<div class="empty">No personal records yet. Log a weighted set to set your first baseline.</div>';
  return entries.map(([name, record]) => `
    <div class="pr-row">
      <div>
        <strong>${esc(name)}</strong>
        <span>${formatDate(record.date, { month: 'short', day: 'numeric' })}</span>
      </div>
      <b>${fmt(record.weight, 1)}kg x ${fmt(record.reps, 0)}</b>
    </div>
  `).join('');
}

function historyHTML() {
  const days = allDays().filter((day) => hasLog(day.date));
  if (!days.length) return '<div class="empty">No history yet. Log today to start the chain.</div>';
  return days.slice(-12).reverse().map((day) => {
    const index = days.findIndex((entry) => entry.date === day.date);
    const previous = index > 0 ? days[index - 1] : null;
    let delta = '';
    let deltaClass = '';
    if (previous && previous.weight !== null && previous.weight !== undefined && day.weight !== null && day.weight !== undefined) {
      const difference = Number(day.weight) - Number(previous.weight);
      delta = `${difference > 0 ? '+' : ''}${fmt(difference, 1)} kg`;
      deltaClass = difference < 0 ? 'down' : difference > 0 ? 'up' : '';
    }
    const primary = day.weight !== null && day.weight !== undefined
      ? `${fmt(day.weight, 1)} kg`
      : day.workout && day.workout.completed
        ? 'Workout'
        : 'Logged';
    return `
      <div class="history-row">
        <span class="date">${formatDate(day.date, { month: 'short', day: 'numeric' })}</span>
        <span class="weight">${primary}</span>
        <span class="delta ${deltaClass}">${delta}</span>
      </div>
    `;
  }).join('');
}

function renderProgress() {
  const target = document.getElementById('view-progress');
  if (!target) return;
  const cw = currentWeight();
  const lost = currentLoss();
  const waist = latestMeasurement('waist');
  const bodyFat = latestMeasurement('bodyFat');
  const points = metricPoints();
  const lostPercent = state.profile.startWeight ? (lost / Number(state.profile.startWeight)) * 100 : 0;
  const unlocked = ACHIEVEMENTS.filter((achievement) => state.achievements[achievement.id]).length;

  target.innerHTML = `
    <div class="stack">
      <div class="section-head">
        <h3>Progress</h3>
        <p>${formatDate(todayKey(), { weekday: 'short', month: 'short', day: 'numeric' })}</p>
      </div>

      <div class="stat-grid">
        ${statHTML('Current', fmt(cw.value, 1), 'kg', cw.date ? formatDate(cw.date, { month: 'short', day: 'numeric' }) : 'starting weight')}
        ${statHTML('Lost', fmt(Math.max(0, lost), 1), 'kg', `${fmt(Math.max(0, lostPercent), 1)}% of start`)}
        ${statHTML('To goal', fmt(Math.max(0, cw.value - Number(state.profile.goalWeight)), 1), 'kg', `Goal ${fmt(state.profile.goalWeight, 1)} kg`)}
        ${statHTML('Workouts', fmt(totalWorkouts(), 0), '', 'completed sessions')}
        ${statHTML('Waist', waist ? fmt(waist.value, 1) : '--', 'cm', waist ? formatDate(waist.date, { month: 'short', day: 'numeric' }) : 'not logged')}
        ${statHTML('Body fat', bodyFat ? fmt(bodyFat.value, 1) : '--', '%', bodyFat ? formatDate(bodyFat.date, { month: 'short', day: 'numeric' }) : 'not logged')}
        ${statHTML('Streak', fmt(computeStreak(), 0), 'days', 'consecutive logs')}
        ${statHTML('Total XP', fmt(totalXp(), 0), '', `Level ${levelProgress().level}`)}
      </div>

      <section class="card chart-card">
        <div class="chart-top">
          <div>
            <p class="eyebrow">TREND</p>
            <h3>${metricLabel()}</h3>
          </div>
          <div class="segmented">
            <button type="button" data-metric="weight" class="${chartMetric === 'weight' ? 'active' : ''}">Weight</button>
            <button type="button" data-metric="waist" class="${chartMetric === 'waist' ? 'active' : ''}">Waist</button>
            <button type="button" data-metric="bodyFat" class="${chartMetric === 'bodyFat' ? 'active' : ''}">Body fat</button>
          </div>
        </div>
        <div class="chart-wrap">
          <canvas id="metricChart"></canvas>
          ${points.length ? '' : '<div class="chart-empty">Log a weight, waist or body-fat measurement to draw this line.</div>'}
        </div>
        <div class="legend">
          <span><i></i> Logged ${metricUnit()}</span>
          ${chartMetric === 'weight' ? '<span><i class="dashed"></i> Goal</span>' : ''}
        </div>
      </section>

      <section class="card chart-card">
        <div class="chart-top">
          <div>
            <p class="eyebrow">CONSISTENCY</p>
            <h3>XP earned this week</h3>
          </div>
          <b class="mono" style="color:var(--lime)">${fmt(weeklyXpSeries().reduce((sum, item) => sum + item.xp, 0), 0)} XP</b>
        </div>
        <div class="chart-wrap" style="height:145px"><canvas id="xpChart"></canvas></div>
      </section>

      <div class="section-head">
        <h3>Achievements</h3>
        <p>${unlocked} / ${ACHIEVEMENTS.length} unlocked</p>
      </div>
      <section class="card card-pad">
        <div class="achievement-grid">${achievementGridHTML()}</div>
      </section>

      <div class="section-head"><h3>Personal records</h3></div>
      <section class="card card-pad"><div class="pr-list">${prListHTML()}</div></section>

      <div class="section-head">
        <h3>Progress photos</h3>
        <p>Private, on this device</p>
      </div>
      <section class="card card-pad"><div class="photo-grid" id="photoGrid"></div></section>

      <div class="section-head"><h3>Recent log</h3></div>
      <section class="card card-pad"><div class="history-list">${historyHTML()}</div></section>
    </div>
  `;

  renderPhotos();
}

async function renderPhotos() {
  const grid = document.getElementById('photoGrid');
  if (!grid) return;
  try {
    photoCache = await getPhotos();
  } catch (error) {
    console.error(error);
    grid.innerHTML = '<div class="empty" style="grid-column:1/-1">Photos are unavailable in this browser mode.</div>';
    return;
  }

  const addTile = `
    <label class="photo-add">
      ${icon('camera')}
      <span>Add photo</span>
      <input type="file" accept="image/*" capture="environment" data-photo-input hidden>
    </label>
  `;

  grid.innerHTML = photoCache.map((photo) => `
    <div class="photo-card">
      <img src="${photo.data}" alt="Progress photo from ${escAttr(photo.date)}" data-action="view-photo" data-id="${escAttr(photo.id)}">
      <span class="photo-date">${formatDate(photo.date, { month: 'short', day: 'numeric' })}</span>
      <button type="button" class="photo-del" data-action="delete-photo" data-id="${escAttr(photo.id)}" aria-label="Delete photo">${icon('trash')}</button>
    </div>
  `).join('') + addTile;
}

function settingsRow(title, subtitle, control) {
  return `
    <div class="settings-row">
      <div>
        <strong>${esc(title)}</strong>
        <span>${esc(subtitle)}</span>
      </div>
      ${control}
    </div>
  `;
}

function renderMe() {
  const target = document.getElementById('view-me');
  if (!target) return;
  const progress = levelProgress();
  const rank = rankForLevel(progress.level);
  const name = state.profile.name || 'Operator';
  const initial = name.trim().charAt(0).toUpperCase() || 'F';
  const phase = state.profile.trainingPhase === 'foundation' ? 'Foundation, 3 days' : 'Upper / lower, 4 days';

  target.innerHTML = `
    <div class="stack">
      <section class="card settings-card">
        <div class="profile-line">
          <div class="avatar">${esc(initial)}</div>
          <div>
            <strong>${esc(name)}</strong>
            <span>${esc(rank.name)} / Level ${progress.level} / ${fmt(totalXp(), 0)} XP</span>
          </div>
        </div>
        <div class="stat-grid">
          ${statHTML('Days logged', fmt(allDays().filter((day) => hasLog(day.date)).length, 0), '', 'private local history')}
          ${statHTML('Workouts', fmt(totalWorkouts(), 0), '', 'completed')}
          ${statHTML('Steps', fmt(totalSteps(), 0), '', 'lifetime logged')}
          ${statHTML('Achievements', fmt(Object.keys(state.achievements).length, 0), '', `of ${ACHIEVEMENTS.length}`)}
        </div>
        <div class="program-actions">
          <button class="btn btn-primary" type="button" data-action="edit-plan">Edit my plan</button>
          <button class="btn btn-ghost" type="button" data-action="how-it-works">How leveling works</button>
        </div>
      </section>

      <section class="card settings-card">
        <div class="section-head"><h3>My targets</h3></div>
        <div class="settings-list">
          ${settingsRow('Calories', 'Daily intake target', `<b>${fmt(state.profile.calorieTarget, 0)} kcal</b>`)}
          ${settingsRow('Protein', 'Muscle protection target', `<b>${fmt(state.profile.proteinTarget, 0)} g</b>`)}
          ${settingsRow('Steps', 'Daily walking target', `<b>${fmt(state.profile.stepTarget, 0)}</b>`)}
          ${settingsRow('Water', 'Daily hydration target', `<b>${fmt(state.profile.waterTarget, 1)} L</b>`)}
          ${settingsRow('Sleep', 'Nightly recovery target', `<b>${fmt(state.profile.sleepTarget, 1)} h</b>`)}
          ${settingsRow('Program', 'Current training phase', `<b>${esc(phase)}</b>`)}
          ${settingsRow('Goal', 'Long-term body weight', `<b>${fmt(state.profile.goalWeight, 1)} kg</b>`)}
          ${settingsRow('Prayer + worship', `${prayerLocationLabel()} / ${prayerMethodLabel()}`, '<button class="btn btn-small btn-ghost" type="button" data-action="deen-settings">Edit</button>')}
        </div>
      </section>

      ${cloudSyncCardHTML()}

      <section class="card settings-card">
        <div class="section-head"><h3>Data and backup</h3></div>
        <div class="settings-list">
          ${settingsRow('Export backup', 'Download all logs and photos as one JSON file', '<button class="btn btn-small btn-ghost" type="button" data-action="export">Export</button>')}
          ${settingsRow('Restore backup', 'Replace this device with an exported file', '<label class="btn btn-small btn-ghost">Restore<input id="importFile" type="file" accept="application/json,.json" hidden></label>')}
          ${settingsRow('Reset all data', 'Delete everything on this device', '<button class="btn btn-small btn-danger" type="button" data-action="reset">Reset</button>')}
        </div>
      </section>

      <section class="card settings-card">
        <div class="section-head"><h3>App</h3></div>
        <div class="settings-list">
          ${settingsRow('Install on phone', 'Add Forge to your home screen', `<button class="btn btn-small btn-ghost" type="button" data-action="install">${icon('phone')} Install</button>`)}
          ${settingsRow('Privacy', 'No account, no subscription. Cloud copy is optional and encrypted.', '<b>Local-first</b>')}
          ${settingsRow('Version', 'Forge personal leveling system', '<b>1.4</b>')}
        </div>
      </section>

      <p class="about">Forge is a private tracker, not medical advice. At 115 kg, keep your blood pressure, glucose and lipids checked with a clinician. Export a backup regularly so your history survives a phone reset.</p>
    </div>
  `;
}
