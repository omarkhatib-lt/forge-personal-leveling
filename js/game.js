'use strict';

const ACHIEVEMENTS = [
  { id: 'first_log', code: '01', name: 'First Log', desc: 'Log your first day in Forge.', xp: 50, check: () => Object.keys(state.days).length > 0 },
  { id: 'first_workout', code: 'W1', name: 'First Workout', desc: 'Complete your first training session.', xp: 100, check: () => totalWorkouts() >= 1 },
  { id: 'weight_5', code: '5K', name: '5 kg Down', desc: 'Lose 5 kg from your starting weight.', xp: 150, check: () => currentLoss() >= 5 },
  { id: 'weight_10', code: '10', name: '10 kg Down', desc: 'Lose 10 kg from your starting weight.', xp: 300, check: () => currentLoss() >= 10 },
  { id: 'weight_20', code: '20', name: '20 kg Down', desc: 'Lose 20 kg from your starting weight.', xp: 600, check: () => currentLoss() >= 20 },
  { id: 'workouts_10', code: '10W', name: 'Ten Sessions', desc: 'Complete 10 workouts.', xp: 180, check: () => totalWorkouts() >= 10 },
  { id: 'workouts_25', code: '25W', name: 'Iron Habit', desc: 'Complete 25 workouts.', xp: 350, check: () => totalWorkouts() >= 25 },
  { id: 'workouts_50', code: '50W', name: 'Forged', desc: 'Complete 50 workouts.', xp: 700, check: () => totalWorkouts() >= 50 },
  { id: 'protein_7', code: 'P7', name: 'Protein Week', desc: 'Hit your protein target on 7 days.', xp: 180, check: () => totalProteinDays() >= 7 },
  { id: 'protein_30', code: 'P30', name: 'Protein Month', desc: 'Hit your protein target on 30 days.', xp: 450, check: () => totalProteinDays() >= 30 },
  { id: 'steps_100k', code: '100K', name: '100k Steps', desc: 'Walk 100,000 total steps.', xp: 200, check: () => totalSteps() >= 100000 },
  { id: 'steps_500k', code: '500K', name: '500k Steps', desc: 'Walk 500,000 total steps.', xp: 600, check: () => totalSteps() >= 500000 },
  { id: 'streak_7', code: 'S7', name: 'Seven-Day Flame', desc: 'Log 7 days in a row.', xp: 150, check: () => computeStreak() >= 7 },
  { id: 'streak_30', code: 'S30', name: 'Thirty-Day Flame', desc: 'Log 30 days in a row.', xp: 500, check: () => computeStreak() >= 30 },
  { id: 'pr_5', code: 'PR5', name: 'Record Hunter', desc: 'Set personal records on 5 exercises.', xp: 250, check: () => Object.keys(state.prs).length >= 5 },
  { id: 'boss_1', code: 'B1', name: 'Boss Slayer', desc: 'Defeat your first weekly boss.', xp: 200, check: () => bossCount() >= 1 },
  { id: 'boss_4', code: 'B4', name: 'Boss Breaker', desc: 'Defeat 4 weekly bosses.', xp: 500, check: () => bossCount() >= 4 },
  { id: 'level_10', code: 'L10', name: 'Level 10', desc: 'Reach level 10.', xp: 250, check: () => levelFromXp(totalXp()) >= 10 },
  { id: 'level_25', code: 'L25', name: 'Level 25', desc: 'Reach level 25.', xp: 500, check: () => levelFromXp(totalXp()) >= 25 },
  { id: 'level_50', code: 'L50', name: 'Level 50', desc: 'Reach level 50.', xp: 1000, check: () => levelFromXp(totalXp()) >= 50 }
];

function totalXp() {
  return state.xpEvents.reduce((sum, event) => sum + (Number(event.amount) || 0), 0);
}

function todayXp() {
  const today = todayKey();
  return state.xpEvents
    .filter((event) => event.date === today)
    .reduce((sum, event) => sum + (Number(event.amount) || 0), 0);
}

function xpForLevel(level) {
  return 100 + (level - 1) * 50;
}

function totalXpForLevel(level) {
  return 25 * (level - 1) * (level + 2);
}

function levelFromXp(xp) {
  let level = 1;
  while (totalXpForLevel(level + 1) <= xp) level += 1;
  return level;
}

function levelProgress(xp = totalXp()) {
  const level = levelFromXp(xp);
  const floor = totalXpForLevel(level);
  const next = totalXpForLevel(level + 1);
  return {
    level,
    floor,
    next,
    current: xp - floor,
    needed: next - floor,
    percent: Math.max(0, Math.min(100, ((xp - floor) / (next - floor)) * 100))
  };
}

function rankForLevel(level) {
  let rank = RANKS[0];
  for (const entry of RANKS) {
    if (level >= entry.min) rank = entry;
  }
  return rank;
}

function awardXp(id, amount, label, date = todayKey()) {
  if (!id || !amount) return false;
  if (state.xpEvents.some((event) => event.id === id)) return false;
  const beforeLevel = levelFromXp(totalXp());
  state.xpEvents.push({
    id,
    amount,
    label,
    date,
    at: Date.now()
  });
  const afterLevel = levelFromXp(totalXp());
  if (afterLevel > beforeLevel) pendingLevelUp = afterLevel;
  return true;
}

function getQuests(date = todayKey()) {
  const day = state.days[date] || {};
  const profile = state.profile;
  const logged = ['weight', 'calories', 'protein', 'steps', 'water', 'sleep'].filter(
    (key) => day[key] !== null && day[key] !== undefined && day[key] !== ''
  ).length;
  return [
    {
      id: 'weight',
      label: 'Log your weight',
      hint: 'Daily weigh-in',
      xp: 20,
      done: day.weight !== null && day.weight !== undefined
    },
    {
      id: 'protein',
      label: `Hit ${fmt(profile.proteinTarget, 0)}g protein`,
      hint: 'Protect muscle',
      xp: 30,
      done: (Number(day.protein) || 0) >= Number(profile.proteinTarget)
    },
    {
      id: 'calories',
      label: `Stay near ${fmt(profile.calorieTarget, 0)} kcal`,
      hint: 'Moderate deficit',
      xp: 30,
      done: day.calories !== null && day.calories !== undefined &&
        Math.abs(Number(day.calories) - Number(profile.calorieTarget)) <= 250
    },
    {
      id: 'steps',
      label: `Walk ${fmt(profile.stepTarget, 0)} steps`,
      hint: 'Low-impact fat loss',
      xp: 30,
      done: (Number(day.steps) || 0) >= Number(profile.stepTarget)
    },
    {
      id: 'water',
      label: `Drink ${fmt(profile.waterTarget, 1)}L water`,
      hint: 'Hydration',
      xp: 10,
      done: (Number(day.water) || 0) >= Number(profile.waterTarget)
    },
    {
      id: 'sleep',
      label: `Sleep ${fmt(profile.sleepTarget, 1)}h`,
      hint: 'Recovery',
      xp: 15,
      done: (Number(day.sleep) || 0) >= Number(profile.sleepTarget)
    },
    {
      id: 'checkin',
      label: 'Complete daily check-in',
      hint: '4+ metrics logged',
      xp: 15,
      done: logged >= 4
    },
    {
      id: 'workout',
      label: 'Complete a workout',
      hint: 'Strength session',
      xp: 80,
      done: Boolean(day.workout && day.workout.completed)
    }
  ];
}

function syncDay(date = todayKey()) {
  const day = state.days[date];
  if (!day) return;
  getQuests(date).forEach((quest) => {
    if (quest.done) awardXp(`q:${date}:${quest.id}`, quest.xp, quest.label, date);
  });
  checkBoss(date);
  checkAchievements();
}

function bossNameForWeek(weekStart) {
  const weeks = Math.floor(parseDateKey(weekStart).getTime() / 604800000);
  return BOSS_NAMES[Math.abs(weeks) % BOSS_NAMES.length];
}

function getBoss(date = todayKey()) {
  const weekStart = startOfWeekKey(date);
  const days = weekDays(weekStart).map((key) => state.days[key] || {});
  const profile = state.profile;
  const objectives = [
    {
      id: 'workouts',
      label: '3 workouts',
      target: 3,
      value: days.filter((day) => day.workout && day.workout.completed).length
    },
    {
      id: 'protein',
      label: '5 protein days',
      target: 5,
      value: days.filter((day) => (Number(day.protein) || 0) >= Number(profile.proteinTarget)).length
    },
    {
      id: 'steps',
      label: '5 step days',
      target: 5,
      value: days.filter((day) => (Number(day.steps) || 0) >= Number(profile.stepTarget)).length
    },
    {
      id: 'weigh',
      label: '4 weigh-ins',
      target: 4,
      value: days.filter((day) => day.weight !== null && day.weight !== undefined).length
    },
    {
      id: 'calories',
      label: '4 calorie days',
      target: 4,
      value: days.filter((day) => day.calories !== null && day.calories !== undefined &&
        Math.abs(Number(day.calories) - Number(profile.calorieTarget)) <= 250).length
    }
  ];
  const progress = objectives.reduce(
    (sum, objective) => sum + Math.min(1, objective.value / objective.target),
    0
  ) / objectives.length;
  const stored = state.weeklyBosses[weekStart];
  const complete = Boolean(stored && stored.completed) || progress >= 1;
  return {
    weekStart,
    name: bossNameForWeek(weekStart),
    objectives,
    hp: Math.max(0, Math.round(100 - progress * 100)),
    complete
  };
}

function checkBoss(date = todayKey()) {
  const boss = getBoss(date);
  if (boss.complete && !(state.weeklyBosses[boss.weekStart] && state.weeklyBosses[boss.weekStart].completed)) {
    state.weeklyBosses[boss.weekStart] = {
      completed: true,
      date: todayKey(),
      name: boss.name
    };
    awardXp(`boss:${boss.weekStart}`, 200, `Weekly boss: ${boss.name}`);
    notify('Weekly boss defeated +200 XP', 'gold');
  }
}

function checkAchievements() {
  ACHIEVEMENTS.forEach((achievement) => {
    if (state.achievements[achievement.id]) return;
    if (!achievement.check()) return;
    state.achievements[achievement.id] = todayKey();
    awardXp(`ach:${achievement.id}`, achievement.xp, achievement.name);
    notify(`${achievement.name} unlocked +${achievement.xp} XP`, 'gold');
  });
}

function commit(message, options = {}) {
  syncDay();
  saveState();
  if (options.render !== false) renderAll();
  if (message) notify(message);
  if (pendingLevelUp) {
    const level = pendingLevelUp;
    pendingLevelUp = null;
    notify(`LEVEL UP - Level ${level}`, 'gold');
  }
}
