'use strict';

const PROGRAMS = {
  foundation: [
    {
      id: 'full-a',
      name: 'Full Body A',
      focus: 'Strength base',
      exercises: [
        { name: 'Leg Press', sets: 3, reps: '10-12' },
        { name: 'Chest Press', sets: 3, reps: '8-12' },
        { name: 'Lat Pulldown', sets: 3, reps: '8-12' },
        { name: 'Romanian Deadlift', sets: 3, reps: '8-10' },
        { name: 'Lateral Raise', sets: 2, reps: '12-15' },
        { name: 'Plank', sets: 3, reps: '30-45s' }
      ]
    },
    {
      id: 'full-b',
      name: 'Full Body B',
      focus: 'Balanced strength',
      exercises: [
        { name: 'Hack Squat or Split Squat', sets: 3, reps: '8-12' },
        { name: 'Seated Row', sets: 3, reps: '8-12' },
        { name: 'Overhead Press', sets: 3, reps: '8-12' },
        { name: 'Leg Curl', sets: 3, reps: '10-15' },
        { name: 'Biceps Curl', sets: 2, reps: '10-15' },
        { name: 'Triceps Pushdown', sets: 2, reps: '10-15' },
        { name: 'Dead Bug', sets: 3, reps: '10' }
      ]
    },
    {
      id: 'full-c',
      name: 'Full Body C',
      focus: 'Volume + work capacity',
      exercises: [
        { name: 'Leg Press', sets: 3, reps: '12-15' },
        { name: 'Incline Dumbbell Press', sets: 3, reps: '8-12' },
        { name: 'Assisted Pull-Up or Pulldown', sets: 3, reps: '8-12' },
        { name: 'Hip Thrust', sets: 3, reps: '10-12' },
        { name: 'Calf Raise', sets: 3, reps: '12-15' },
        { name: 'Farmer Carry', sets: 3, reps: '30m' }
      ]
    }
  ],
  split: [
    {
      id: 'lower-a',
      name: 'Lower A',
      focus: 'Squat + hinge',
      exercises: [
        { name: 'Leg Press', sets: 3, reps: '8-12' },
        { name: 'Romanian Deadlift', sets: 3, reps: '8-10' },
        { name: 'Leg Curl', sets: 3, reps: '10-15' },
        { name: 'Calf Raise', sets: 3, reps: '12-15' },
        { name: 'Plank', sets: 3, reps: '30-45s' }
      ]
    },
    {
      id: 'upper-a',
      name: 'Upper A',
      focus: 'Push + pull',
      exercises: [
        { name: 'Bench Press', sets: 3, reps: '6-10' },
        { name: 'Chest-Supported Row', sets: 3, reps: '8-12' },
        { name: 'Lateral Raise', sets: 3, reps: '12-15' },
        { name: 'Triceps Pushdown', sets: 2, reps: '10-15' },
        { name: 'Biceps Curl', sets: 2, reps: '10-15' }
      ]
    },
    {
      id: 'lower-b',
      name: 'Lower B',
      focus: 'Glutes + legs',
      exercises: [
        { name: 'Hack Squat or Split Squat', sets: 3, reps: '8-12' },
        { name: 'Hip Thrust', sets: 3, reps: '10-12' },
        { name: 'Leg Extension', sets: 3, reps: '12-15' },
        { name: 'Calf Raise', sets: 3, reps: '12-15' },
        { name: 'Dead Bug', sets: 3, reps: '10' }
      ]
    },
    {
      id: 'upper-b',
      name: 'Upper B',
      focus: 'Vertical + rear delts',
      exercises: [
        { name: 'Lat Pulldown or Assisted Pull-Up', sets: 3, reps: '8-12' },
        { name: 'Overhead Press', sets: 3, reps: '6-10' },
        { name: 'Seated Row', sets: 3, reps: '10-12' },
        { name: 'Rear Delt Fly', sets: 3, reps: '12-15' },
        { name: 'Biceps Curl', sets: 2, reps: '10-15' },
        { name: 'Triceps Pushdown', sets: 2, reps: '10-15' }
      ]
    }
  ]
};

function getProgram() {
  return PROGRAMS[state.profile.trainingPhase] || PROGRAMS.foundation;
}

function getNextProgram() {
  const program = getProgram();
  return program[totalWorkouts() % program.length];
}

function workoutDoneSets(workout) {
  if (!workout || !Array.isArray(workout.exercises)) return 0;
  return workout.exercises.reduce(
    (sum, exercise) => sum + (exercise.sets || []).filter((set) => set.done).length,
    0
  );
}

function workoutTotalSets(workout) {
  if (!workout || !Array.isArray(workout.exercises)) return 0;
  return workout.exercises.reduce((sum, exercise) => sum + (exercise.sets || []).length, 0);
}

function lastPerformance(exerciseName) {
  const days = allDays();
  for (let dayIndex = days.length - 1; dayIndex >= 0; dayIndex -= 1) {
    const workout = days[dayIndex].workout;
    if (!workout || !Array.isArray(workout.exercises)) continue;
    const exercise = workout.exercises.find((entry) => entry.name === exerciseName);
    if (!exercise || !Array.isArray(exercise.sets)) continue;
    const doneSets = exercise.sets.filter((set) => set.done && Number(set.weight) > 0);
    if (doneSets.length) {
      const lastSet = doneSets[doneSets.length - 1];
      return { weight: Number(lastSet.weight), reps: Number(lastSet.reps) || null };
    }
  }
  return null;
}

function createWorkout(program) {
  return {
    programId: program.id,
    name: program.name,
    focus: program.focus,
    startedAt: new Date().toISOString(),
    completed: false,
    completedAt: null,
    exercises: program.exercises.map((exercise) => {
      const previous = lastPerformance(exercise.name);
      return {
        name: exercise.name,
        targetSets: exercise.sets,
        targetReps: exercise.reps,
        sets: Array.from({ length: exercise.sets }, () => ({
          weight: previous ? previous.weight : '',
          reps: previous && previous.reps ? previous.reps : '',
          done: false
        }))
      };
    })
  };
}

function startWorkout(programId) {
  const program = getProgram().find((entry) => entry.id === programId);
  if (!program) return;
  const day = ensureDay(todayKey());
  if (day.workout && !day.workout.completed) {
    if (day.workout.programId === program.id) {
      openWorkoutModal();
      return;
    }
    if (!window.confirm('Replace the workout already in progress today?')) return;
  }
  if (day.workout && day.workout.completed) {
    notify('Workout already completed today. Recover and come back tomorrow.');
    openWorkoutModal();
    return;
  }
  day.workout = createWorkout(program);
  day.updatedAt = Date.now();
  saveState();
  renderAll();
  openWorkoutModal();
}

function restartWorkout() {
  const day = state.days[todayKey()];
  if (!day || !day.workout) return;
  const program = getProgram().find((entry) => entry.id === day.workout.programId);
  if (!program) return;
  if (!window.confirm('Start this workout again with fresh sets?')) return;
  day.workout = createWorkout(program);
  day.updatedAt = Date.now();
  saveState();
  renderAll();
  openWorkoutModal();
}

function updatePr(exerciseName, weight, reps) {
  const estimated = Number(weight) * (1 + Number(reps) / 30);
  if (!Number.isFinite(estimated) || estimated <= 0) return null;
  const previous = state.prs[exerciseName];
  if (!previous) {
    state.prs[exerciseName] = {
      weight: Number(weight),
      reps: Number(reps),
      e1rm: estimated,
      date: todayKey()
    };
    return { baseline: true };
  }
  if (estimated > Number(previous.e1rm || 0) + 0.01) {
    const old = { ...previous };
    state.prs[exerciseName] = {
      weight: Number(weight),
      reps: Number(reps),
      e1rm: estimated,
      date: todayKey()
    };
    awardXp(`pr:${todayKey()}:${exerciseName}`, 50, `PR: ${exerciseName}`);
    return { pr: true, old };
  }
  return null;
}

function captureWorkoutInputs() {
  const day = state.days[todayKey()];
  if (!day || !day.workout) return;
  document.querySelectorAll('#modal-body [data-set-input]').forEach((input) => {
    const exerciseIndex = Number(input.dataset.ex);
    const setIndex = Number(input.dataset.set);
    const field = input.dataset.field;
    const exercise = day.workout.exercises[exerciseIndex];
    if (!exercise || !exercise.sets[setIndex]) return;
    exercise.sets[setIndex][field] = input.value === '' ? '' : Number(input.value);
  });
}

function toggleSet(exerciseIndex, setIndex) {
  captureWorkoutInputs();
  const day = state.days[todayKey()];
  if (!day || !day.workout) return;
  const exercise = day.workout.exercises[exerciseIndex];
  if (!exercise || !exercise.sets[setIndex]) return;
  const set = exercise.sets[setIndex];
  set.done = !set.done;
  if (set.done) {
    awardXp(`set:${todayKey()}:${exercise.name}:${setIndex}`, 2, 'Set logged');
    if (Number(set.weight) > 0 && Number(set.reps) > 0) {
      const result = updatePr(exercise.name, Number(set.weight), Number(set.reps));
      if (result && result.pr) {
        notify(`New PR: ${exercise.name} ${fmt(set.weight, 1)}kg x ${fmt(set.reps, 0)} +50 XP`, 'gold');
      } else if (result && result.baseline) {
        notify(`Baseline set: ${exercise.name} ${fmt(set.weight, 1)}kg x ${fmt(set.reps, 0)}`);
      }
    }
  }
  day.updatedAt = Date.now();
  saveState();
  openWorkoutModal(true);
}

function addSet(exerciseIndex) {
  captureWorkoutInputs();
  const day = state.days[todayKey()];
  if (!day || !day.workout) return;
  const exercise = day.workout.exercises[exerciseIndex];
  if (!exercise) return;
  const previous = exercise.sets[exercise.sets.length - 1] || { weight: '', reps: '' };
  exercise.sets.push({ weight: previous.weight || '', reps: previous.reps || '', done: false });
  day.updatedAt = Date.now();
  saveState();
  openWorkoutModal(true);
}

function finishWorkout() {
  captureWorkoutInputs();
  const day = state.days[todayKey()];
  if (!day || !day.workout) return;
  const doneSets = workoutDoneSets(day.workout);
  if (!doneSets && !window.confirm('No sets are marked done. Finish this workout anyway?')) return;
  day.workout.completed = true;
  day.workout.completedAt = new Date().toISOString();
  day.updatedAt = Date.now();
  closeModal();
  switchView('train');
  commit('Workout complete. Strength logged.');
}

function startRest(seconds) {
  clearTimeout(restTimeout);
  notify(`Rest started: ${seconds}s`);
  restTimeout = setTimeout(() => {
    notify('Rest over. Next set.', 'gold');
  }, Number(seconds) * 1000);
}
