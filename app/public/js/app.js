'use strict';

const DEFAULT_WORKOUT_EXERCISES = [
  'Military Press',
  'Lateral Raises',
  'Dumbbell Bench Press',
  'Chest Flys',
  'Pull Ups',
  'Lat Pull Downs',
  'Cable Rows',
  'Tricep Extensions',
  'Bicep Curls',
  'Leg Press'
];

// ── State ─────────────────────────────────────────────────────────────────────
const state = {
  exercises: [],
  foods: [],
  currentWorkout: createCurrentWorkout(),
  expandedWorkout: null,
  deleteTargetId: null,
  exerciseFilter: 'All',
  exerciseSearch: ''
};

// ── API ───────────────────────────────────────────────────────────────────────
const api = {
  async get(path) {
    const res = await fetch(`/api${path}`);
    if (!res.ok) throw new Error((await res.json()).error || 'Request failed');
    return res.json();
  },
  async post(path, body) {
    const res = await fetch(`/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error((await res.json()).error || 'Request failed');
    return res.json();
  },
  async del(path) {
    const res = await fetch(`/api${path}`, { method: 'DELETE' });
    if (!res.ok) throw new Error((await res.json()).error || 'Request failed');
    return res.json();
  }
};

// ── Utils ─────────────────────────────────────────────────────────────────────
function today() {
  return new Date().toISOString().slice(0, 10);
}

function createCurrentWorkout(loadDefaults = true) {
  return {
    date: today(),
    notes: '',
    exercises: [],
    defaultsLoaded: !loadDefaults
  };
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateShort(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return { day: d.getDate(), month: d.toLocaleString('en-GB', { month: 'short' }).toUpperCase() };
}

function formatWeight(w) {
  if (w == null) return '—';
  return `${(w * 2.20462).toFixed(1)} lbs`;
}

function formatTotalWeight(weight) {
  return `${Math.round(Number(weight) || 0).toLocaleString()} lbs lifted`;
}

function categoryClass(cat) {
  return 'cat-' + (cat || 'custom').toLowerCase().replace(/\s+/g, '-');
}

function escHtml(str) {
  return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.className = 'toast'; }, 3000);
}

function setActiveNav(view) {
  document.querySelectorAll('.nav-link, .bottom-nav-link').forEach(a => {
    a.classList.toggle('active', a.dataset.view === view);
  });
}

// ── Router ────────────────────────────────────────────────────────────────────
async function navigate(view) {
  const main = document.getElementById('main-content');
  main.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';
  setActiveNav(view);

  try {
    switch (view) {
      case 'workout':   await renderLogWorkout(); break;
      case 'history':   await renderHistory(); break;
      case 'exercises': await renderExercises(); break;
      case 'health':    await renderHealth(); break;
      default:          await renderDashboard(); break;
    }
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><h3>Something went wrong</h3><p>${escHtml(err.message)}</p></div>`;
  }
}

function handleHashChange() {
  const view = window.location.hash.replace('#', '') || 'dashboard';
  navigate(view);
}

// ── Health & nutrition ───────────────────────────────────────────────────────
async function renderHealth(selectedDate = today()) {
  if (state.foods.length === 0) state.foods = await api.get('/foods');
  const day = await api.get(`/nutrition/day?date=${encodeURIComponent(selectedDate)}`);
  const main = document.getElementById('main-content');
  const mealTypes = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
  const foodGroups = Object.groupBy
    ? Object.groupBy(state.foods, food => food.category)
    : state.foods.reduce((groups, food) => {
        (groups[food.category] ||= []).push(food);
        return groups;
      }, {});
  const foodOptions = Object.entries(foodGroups).map(([category, foods]) => `
    <optgroup label="${escHtml(category)}">
      ${foods.map(food => `<option value="${food.id}">${escHtml(food.name)} — ${escHtml(food.serving_description)}</option>`).join('')}
    </optgroup>`).join('');
  const total = nutrient => Math.round(Number(day.totals[nutrient]) || 0).toLocaleString();
  const proteinRemaining = Math.max(0, day.recommendation.proteinMinGrams - Math.round(day.totals.protein));
  const fiberRemaining = Math.max(0, day.recommendation.fiberMinGrams - Math.round(day.totals.fiber));
  const mealLog = mealTypes.map(mealType => {
    const entries = day.entries.filter(entry => entry.meal_type === mealType);
    if (entries.length === 0) return '';
    return `<section class="meal-group">
      <h3>${mealType}</h3>
      <div class="meal-entries">${entries.map(entry => `
        <div class="meal-entry">
          <div class="meal-entry-main">
            <strong>${escHtml(entry.food_name)}</strong>
            <span>${Number(entry.servings).toFixed(1).replace('.0', '')} × ${escHtml(entry.serving_description)}</span>
          </div>
          <div class="meal-entry-macros">
            <strong>${Math.round(entry.calories)} cal</strong>
            <span>P ${Math.round(entry.protein)}g · C ${Math.round(entry.carbs)}g · F ${Math.round(entry.fat)}g</span>
          </div>
          <button class="btn btn-ghost btn-icon delete-meal-entry" data-id="${entry.id}" title="Remove ${escHtml(entry.food_name)}" aria-label="Remove ${escHtml(entry.food_name)}">×</button>
        </div>`).join('')}</div>
    </section>`;
  }).join('') || `<div class="empty-state nutrition-empty"><h3>No meals logged</h3><p>Add your first food for ${formatDate(selectedDate)}.</p></div>`;

  main.innerHTML = `<div class="fade-in health-view">
    <div class="page-header health-header">
      <div><div class="page-title">Health & Nutrition</div><div class="page-subtitle">Daily meals, calories, and macros</div></div>
      <div class="health-date"><label class="form-label" for="nutritionDate">Log date</label><input type="date" id="nutritionDate" value="${selectedDate}" max="${today()}"></div>
    </div>

    <div class="nutrition-totals" aria-label="Daily nutrition totals">
      <div class="nutrition-total calories"><strong>${total('calories')}</strong><span>Calories</span></div>
      <div class="nutrition-total"><strong>${total('protein')}g</strong><span>Protein</span></div>
      <div class="nutrition-total"><strong>${total('carbs')}g</strong><span>Carbs</span></div>
      <div class="nutrition-total"><strong>${total('fat')}g</strong><span>Fat</span></div>
      <div class="nutrition-total"><strong>${total('fiber')}g</strong><span>Fiber</span></div>
    </div>

    <section class="nutrition-guidance">
      <div><span class="guidance-label">Your goal</span><strong>215 lbs · lose about 2 lbs/week</strong></div>
      <p>Aim for <strong>${day.recommendation.proteinMinGrams}–${day.recommendation.proteinMaxGrams}g protein</strong> and at least <strong>${day.recommendation.fiberMinGrams}g fiber</strong> daily. Build meals around lean protein, vegetables, high-fiber carbs, fruit, and measured portions of healthy fats.</p>
      <p><strong>For this day:</strong> ${proteinRemaining > 0 ? `${proteinRemaining}g protein remaining — consider chicken breast, Greek yogurt, tuna, eggs, or whey.` : 'Protein minimum reached.'} ${fiberRemaining > 0 ? `${fiberRemaining}g fiber remaining — consider beans, broccoli, oatmeal, berries, or an apple.` : 'Fiber minimum reached.'}</p>
      <p class="guidance-caution">Losing 2 lbs/week generally requires about a ${day.recommendation.dailyDeficitCalories.toLocaleString()} calorie daily deficit and can be aggressive. Your exact calorie target requires age, height, sex, activity, and medical context; establish it with a clinician or registered dietitian.</p>
    </section>

    <section class="meal-add-section">
      <h2>Log food</h2>
      <form id="mealEntryForm" class="meal-entry-form">
        <div class="form-group"><label class="form-label" for="mealType">Meal</label><select id="mealType">${mealTypes.map(type => `<option>${type}</option>`).join('')}</select></div>
        <div class="form-group food-select-group"><label class="form-label" for="foodId">Food & serving</label><select id="foodId">${foodOptions}</select></div>
        <div class="form-group servings-group"><label class="form-label" for="servings">Servings</label><input type="number" id="servings" value="1" min="0.1" max="20" step="0.1" inputmode="decimal" required></div>
        <button class="btn btn-success" type="submit">Add to log</button>
      </form>
    </section>

    <div class="section-title">Meal log</div>
    <div id="mealLog">${mealLog}</div>
  </div>`;

  document.getElementById('nutritionDate').addEventListener('change', event => renderHealth(event.target.value));
  document.getElementById('mealEntryForm').addEventListener('submit', async event => {
    event.preventDefault();
    const submitButton = event.currentTarget.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      await api.post('/meal-entries', {
        date: selectedDate,
        mealType: document.getElementById('mealType').value,
        foodId: Number(document.getElementById('foodId').value),
        servings: Number(document.getElementById('servings').value)
      });
      showToast('Food added', 'success');
      await renderHealth(selectedDate);
    } catch (err) {
      showToast(err.message || 'Failed to add food', 'error');
      submitButton.disabled = false;
    }
  });
  document.getElementById('mealLog').addEventListener('click', async event => {
    const button = event.target.closest('.delete-meal-entry');
    if (!button) return;
    button.disabled = true;
    try {
      await api.del(`/meal-entries/${button.dataset.id}`);
      showToast('Food removed', 'success');
      await renderHealth(selectedDate);
    } catch (err) {
      showToast(err.message || 'Failed to remove food', 'error');
      button.disabled = false;
    }
  });
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
async function renderDashboard() {
  const [stats, { workouts }, nutrition] = await Promise.all([
    api.get('/dashboard/stats'),
    api.get('/workouts?limit=5'),
    api.get(`/nutrition/day?date=${today()}`)
  ]);

  const main = document.getElementById('main-content');
  const nutritionTotal = nutrient => Math.round(Number(nutrition.totals[nutrient]) || 0).toLocaleString();
  const proteinRemaining = Math.max(0, nutrition.recommendation.proteinMinGrams - Math.round(nutrition.totals.protein));
  const fiberRemaining = Math.max(0, nutrition.recommendation.fiberMinGrams - Math.round(nutrition.totals.fiber));

  const recentHtml = workouts.length === 0
    ? `<div class="empty-state">
        <div class="empty-state-icon">📭</div>
        <h3>No workouts yet</h3>
        <p>Start logging your first session!</p>
      </div>`
    : workouts.map(w => {
        const { day, month } = formatDateShort(w.date);
        return `
          <div class="workout-item" data-id="${w.id}">
            <div class="workout-date-badge">
              <div class="day">${day}</div>
              <div class="month">${month}</div>
            </div>
            <div class="workout-meta">
              <div class="workout-title">${w.exercise_count} exercise${w.exercise_count !== 1 ? 's' : ''}</div>
              <div class="workout-subtitle">${w.total_sets} set${w.total_sets !== 1 ? 's' : ''} &bull; ${formatTotalWeight(w.total_weight_lbs)} &bull; ${formatDate(w.date)}</div>
            </div>
            <button class="btn btn-ghost btn-sm view-workout-btn" data-id="${w.id}">View</button>
          </div>
          <div class="workout-detail" id="detail-${w.id}"></div>`;
      }).join('');

  main.innerHTML = `
    <div class="fade-in">
      <div class="cta-card">
        <h2>Ready to train? 💪</h2>
        <p>Track your sets, see your progress, and crush your personal bests.</p>
        <a href="#workout" class="btn btn-primary btn-lg">Start Workout</a>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-value">${stats.thisWeek}</div>
          <div class="stat-label">This Week</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${stats.thisMonth}</div>
          <div class="stat-label">This Month</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${stats.total}</div>
          <div class="stat-label">All Time</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${stats.totalSets}</div>
          <div class="stat-label">Total Sets</div>
        </div>
        <div class="stat-card">
          <div class="stat-value stat-value-weight">${formatTotalWeight(stats.weekWeightLbs).replace(' lifted', '')}</div>
          <div class="stat-label">Weight This Week</div>
        </div>
        <div class="stat-card">
          <div class="stat-value stat-value-weight">${formatTotalWeight(stats.totalWeightLbs).replace(' lifted', '')}</div>
          <div class="stat-label">Weight All Time</div>
        </div>
      </div>

      <section class="dashboard-health" aria-labelledby="dashboardHealthTitle">
        <div class="dashboard-section-header">
          <div><h2 id="dashboardHealthTitle">Today's Nutrition</h2><p>${nutrition.entries.length} food item${nutrition.entries.length !== 1 ? 's' : ''} logged</p></div>
          <a href="#health" class="btn btn-secondary btn-sm">Open Health Log</a>
        </div>
        <div class="dashboard-macros">
          <div><strong>${nutritionTotal('calories')}</strong><span>Calories</span></div>
          <div><strong>${nutritionTotal('protein')}g</strong><span>Protein</span></div>
          <div><strong>${nutritionTotal('carbs')}g</strong><span>Carbs</span></div>
          <div><strong>${nutritionTotal('fat')}g</strong><span>Fat</span></div>
          <div><strong>${nutritionTotal('fiber')}g</strong><span>Fiber</span></div>
        </div>
        <p class="dashboard-health-guidance">${proteinRemaining > 0 ? `${proteinRemaining}g protein remaining` : 'Protein goal met'} · ${fiberRemaining > 0 ? `${fiberRemaining}g fiber remaining` : 'Fiber goal met'}</p>
      </section>

      <div class="section-title">Recent Workouts</div>
      <div class="workout-list" id="recentList">${recentHtml}</div>
    </div>`;

  // Click to expand workout detail
  document.getElementById('recentList').addEventListener('click', async e => {
    const btn = e.target.closest('.view-workout-btn');
    const item = e.target.closest('.workout-item');
    if (!btn && !item) return;
    const id = (btn || item).dataset.id;
    await toggleWorkoutDetail(id);
  });
}

// ── History ───────────────────────────────────────────────────────────────────
async function renderHistory() {
  const { workouts } = await api.get('/workouts?limit=100');
  const main = document.getElementById('main-content');

  const listHtml = workouts.length === 0
    ? `<div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <h3>No workouts logged yet</h3>
        <p>Start tracking your training to see your history here.</p>
        <a href="#workout" class="btn btn-primary" style="margin-top:1rem">Log First Workout</a>
      </div>`
    : workouts.map(w => {
        const { day, month } = formatDateShort(w.date);
        return `
          <div class="workout-item" data-id="${w.id}">
            <div class="workout-date-badge">
              <div class="day">${day}</div>
              <div class="month">${month}</div>
            </div>
            <div class="workout-meta">
              <div class="workout-title">${w.exercise_count} exercise${w.exercise_count !== 1 ? 's' : ''}</div>
              <div class="workout-subtitle">${w.total_sets} set${w.total_sets !== 1 ? 's' : ''} &bull; ${formatTotalWeight(w.total_weight_lbs)} &bull; ${formatDate(w.date)}</div>
            </div>
            <div class="workout-actions">
              <button class="btn btn-ghost btn-sm view-workout-btn" data-id="${w.id}">View</button>
              <button class="btn btn-ghost btn-icon delete-workout-btn" data-id="${w.id}" title="Delete workout">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
              </button>
            </div>
          </div>
          <div class="workout-detail" id="detail-${w.id}"></div>`;
      }).join('');

  main.innerHTML = `
    <div class="fade-in">
      <div class="page-header">
        <div>
          <div class="page-title">Workout History</div>
          <div class="page-subtitle">${workouts.length} workout${workouts.length !== 1 ? 's' : ''} recorded</div>
        </div>
        <a href="#workout" class="btn btn-primary">+ New Workout</a>
      </div>
      <div class="workout-list" id="historyList">${listHtml}</div>
    </div>`;

  document.getElementById('historyList').addEventListener('click', async e => {
    const delBtn = e.target.closest('.delete-workout-btn');
    if (delBtn) { openDeleteConfirm(delBtn.dataset.id); return; }
    const btn = e.target.closest('.view-workout-btn');
    const item = e.target.closest('.workout-item');
    if (!btn && !item) return;
    const id = (btn || item).dataset.id;
    await toggleWorkoutDetail(id);
  });
}

// ── Workout detail toggle ──────────────────────────────────────────────────────
async function toggleWorkoutDetail(id) {
  const detail = document.getElementById(`detail-${id}`);
  if (!detail) return;

  if (detail.classList.contains('open')) {
    detail.classList.remove('open');
    return;
  }

  // Close others
  document.querySelectorAll('.workout-detail.open').forEach(el => el.classList.remove('open'));

  // Load if empty
  if (!detail.innerHTML.trim()) {
    detail.innerHTML = '<div class="loading-spinner" style="padding:1rem"><div class="spinner"></div></div>';
    detail.classList.add('open');
    try {
      const workout = await api.get(`/workouts/${id}`);
      detail.innerHTML = renderWorkoutDetail(workout);
    } catch {
      detail.innerHTML = '<p style="color:var(--danger);padding:.5rem">Failed to load</p>';
    }
  } else {
    detail.classList.add('open');
  }
}

function renderWorkoutDetail(workout) {
  if (!workout.exercises || workout.exercises.length === 0) {
    return '<p style="color:var(--text-muted)">No exercise data</p>';
  }

  const totalWeightLbs = workout.exercises.reduce((workoutTotal, exercise) =>
    workoutTotal + exercise.sets.reduce((exerciseTotal, set) =>
      exerciseTotal + ((Number(set.weight) || 0) * (Number(set.reps) || 0) * 2.20462), 0), 0);

  const exHtml = workout.exercises.map(ex => {
    const setsHtml = ex.sets.map(s => `
      <tr>
        <td>Set ${s.setNumber}</td>
        <td>${formatWeight(s.weight)}</td>
        <td>${s.reps != null ? s.reps + ' reps' : '—'}</td>
      </tr>`).join('');

    return `
      <div class="workout-detail-exercise">
        <div class="workout-detail-exercise-name">
          ${escHtml(ex.exerciseName)}
          <span class="category-pill ${categoryClass(ex.category)}" style="margin-left:.5rem">${escHtml(ex.category)}</span>
        </div>
        <table class="set-table">
          <thead><tr><th>Set</th><th>Weight</th><th>Reps</th></tr></thead>
          <tbody>${setsHtml}</tbody>
        </table>
      </div>`;
  }).join('<hr class="divider">');

  const notes = workout.notes ? `<p style="font-size:.85rem;color:var(--text-secondary);margin-top:.75rem">📝 ${escHtml(workout.notes)}</p>` : '';
  return `<div class="workout-total">Total lifted: <strong>${formatTotalWeight(totalWeightLbs).replace(' lifted', '')}</strong></div>` + exHtml + notes;
}

// ── Log Workout ───────────────────────────────────────────────────────────────
async function renderLogWorkout() {
  if (state.exercises.length === 0) {
    state.exercises = await api.get('/exercises');
  }
  await prepopulateDefaultExercises();

  const main = document.getElementById('main-content');

  main.innerHTML = `
    <div class="fade-in">
      <div class="page-header">
        <div>
          <div class="page-title">Log Workout</div>
          <div class="page-subtitle">Add exercises, track your sets</div>
        </div>
      </div>

      <div class="workout-form">
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="workoutDate">Date</label>
            <input type="date" id="workoutDate" value="${state.currentWorkout.date}" max="${today()}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="workoutNotes">Notes (optional)</label>
            <input type="text" id="workoutNotes" placeholder="e.g. Felt strong today" value="${escHtml(state.currentWorkout.notes)}" maxlength="300" />
          </div>
        </div>

        <div id="exerciseCards" class="exercise-cards"></div>

        <button class="btn btn-secondary" id="addExerciseBtn" style="align-self:flex-start">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Add Exercise
        </button>

        <div id="workoutEmptyHint" class="${state.currentWorkout.exercises.length > 0 ? 'hidden' : ''}" 
             style="text-align:center;padding:2rem;color:var(--text-muted);font-size:.875rem">
          No exercises added yet. Click <strong>Add Exercise</strong> to start.
        </div>
      </div>

      <div class="save-bar">
        <button class="btn btn-secondary" id="clearWorkoutBtn">Clear</button>
        <button class="btn btn-success btn-lg" id="saveWorkoutBtn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
          Save Workout
        </button>
      </div>
    </div>`;

  renderAllExerciseCards();

  document.getElementById('workoutDate').addEventListener('change', e => {
    state.currentWorkout.date = e.target.value;
  });
  document.getElementById('workoutNotes').addEventListener('input', e => {
    state.currentWorkout.notes = e.target.value;
  });
  document.getElementById('addExerciseBtn').addEventListener('click', openExercisePicker);
  document.getElementById('saveWorkoutBtn').addEventListener('click', saveWorkout);
  document.getElementById('clearWorkoutBtn').addEventListener('click', () => {
    if (state.currentWorkout.exercises.length === 0 || confirm('Clear all exercises from this workout?')) {
      state.currentWorkout = createCurrentWorkout(false);
      renderLogWorkout();
    }
  });
}

async function prepopulateDefaultExercises() {
  if (state.currentWorkout.defaultsLoaded) return;
  state.currentWorkout.defaultsLoaded = true;

  const exercisesByName = new Map(state.exercises.map(exercise => [exercise.name, exercise]));
  const defaults = await Promise.all(DEFAULT_WORKOUT_EXERCISES.map(async name => {
    const exercise = exercisesByName.get(name);
    if (!exercise) return null;

    let lastSession = null;
    try { lastSession = await api.get(`/exercises/${exercise.id}/last-session`); } catch {}

    return {
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      category: exercise.category,
      muscleGroup: exercise.muscle_group,
      lastSession,
      sets: [{ reps: '', weight: '' }]
    };
  }));

  state.currentWorkout.exercises = defaults.filter(Boolean);
}

function renderAllExerciseCards() {
  const container = document.getElementById('exerciseCards');
  if (!container) return;
  const hint = document.getElementById('workoutEmptyHint');
  if (hint) hint.style.display = state.currentWorkout.exercises.length > 0 ? 'none' : 'block';

  container.innerHTML = state.currentWorkout.exercises
    .map((ex, idx) => buildExerciseCardHtml(ex, idx))
    .join('');

  // Bind events on all cards
  state.currentWorkout.exercises.forEach((ex, idx) => {
    bindExerciseCardEvents(ex, idx);
  });
}

function buildExerciseCardHtml(ex, idx) {
  const lastHtml = buildLastSessionHtml(ex.lastSession);

  const setsHtml = ex.sets.map((s, si) => buildSetRowHtml(idx, si, s)).join('');
  const selectedIds = new Set(state.currentWorkout.exercises.map(item => item.exerciseId));
  const exerciseOptions = state.exercises.map(exercise => {
    const selected = exercise.id === ex.exerciseId ? ' selected' : '';
    const disabled = selectedIds.has(exercise.id) && exercise.id !== ex.exerciseId ? ' disabled' : '';
    return `<option value="${exercise.id}"${selected}${disabled}>${escHtml(exercise.name)} (${escHtml(exercise.category)})</option>`;
  }).join('');

  return `
    <div class="exercise-card" id="exercise-card-${idx}">
      <div class="exercise-card-header">
        <div class="exercise-card-heading">
          <select class="exercise-select" data-idx="${idx}" aria-label="Change ${escHtml(ex.exerciseName)} exercise">
            ${exerciseOptions}
          </select>
          <span class="category-pill ${categoryClass(ex.category)}" style="margin-top:.3rem;display:inline-flex">${escHtml(ex.category)}</span>
        </div>
        <button class="btn btn-ghost btn-icon remove-exercise-btn" data-idx="${idx}" title="Remove exercise">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="exercise-card-body">
        ${lastHtml}
        <div class="set-headers">
          <div></div><div>Weight (lbs)</div><div>Reps</div><div></div>
        </div>
        <div class="sets-container" id="sets-${idx}">${setsHtml}</div>
        <div class="add-set-row">
          <button class="btn btn-ghost btn-sm add-set-btn" data-idx="${idx}">+ Add Set</button>
        </div>
      </div>
    </div>`;
}

function buildSetRowHtml(exIdx, setIdx, set) {
  return `
    <div class="set-row" id="set-row-${exIdx}-${setIdx}">
      <div class="set-num">${setIdx + 1}</div>
      <div class="set-input-group">
        <input type="number" class="weight-input" data-ex="${exIdx}" data-set="${setIdx}"
               value="${set.weight ?? ''}" placeholder="0" min="0" max="9999" step="0.5"
               inputmode="decimal" />
        <span class="set-input-suffix">lbs</span>
      </div>
      <div class="set-input-group">
        <input type="number" class="reps-input" data-ex="${exIdx}" data-set="${setIdx}"
               value="${set.reps ?? ''}" placeholder="0" min="0" max="999" step="1"
               inputmode="numeric" />
        <span class="set-input-suffix">reps</span>
      </div>
      <button class="remove-set-btn" data-ex="${exIdx}" data-set="${setIdx}" title="Remove set">×</button>
    </div>`;
}

function buildLastSessionHtml(lastSession) {
  if (!lastSession || !lastSession.sets || lastSession.sets.length === 0) {
    return `<div class="last-session">
      <div class="last-session-title">📊 Last Session</div>
      <span class="no-previous">No previous data — this is your first time!</span>
    </div>`;
  }

  const setsHtml = lastSession.sets.map(s => {
    const reps   = s.reps != null ? `<strong>${s.reps}</strong> reps` : '';
    const weight = s.weight != null ? ` @ <strong>${formatWeight(s.weight)}</strong>` : '';
    return `<span class="last-session-set">Set ${s.set_number}: ${reps}${weight}</span>`;
  }).join('');

  return `<div class="last-session">
    <div class="last-session-title">📊 Last Session — ${formatDate(lastSession.date)}</div>
    <div class="last-session-sets">${setsHtml}</div>
  </div>`;
}

function bindExerciseCardEvents(ex, idx) {
  const card = document.getElementById(`exercise-card-${idx}`);
  if (!card) return;

  card.querySelector('.exercise-select').addEventListener('change', async event => {
    const exerciseId = parseInt(event.target.value, 10);
    const replacement = state.exercises.find(exercise => exercise.id === exerciseId);
    if (!replacement || replacement.id === ex.exerciseId) return;
    if (state.currentWorkout.exercises.some((exercise, exerciseIndex) => exerciseIndex !== idx && exercise.exerciseId === exerciseId)) {
      showToast('Exercise already added', 'error');
      event.target.value = ex.exerciseId;
      return;
    }

    event.target.disabled = true;
    let lastSession = null;
    try { lastSession = await api.get(`/exercises/${exerciseId}/last-session`); } catch {}

    Object.assign(ex, {
      exerciseId: replacement.id,
      exerciseName: replacement.name,
      category: replacement.category,
      muscleGroup: replacement.muscle_group,
      lastSession
    });
    renderAllExerciseCards();
  });

  // Remove exercise
  card.querySelector('.remove-exercise-btn').addEventListener('click', () => {
    state.currentWorkout.exercises.splice(idx, 1);
    renderAllExerciseCards();
  });

  // Add set
  card.querySelector('.add-set-btn').addEventListener('click', () => {
    // Copy last set values as default
    const last = ex.sets[ex.sets.length - 1];
    ex.sets.push({ reps: last?.reps ?? '', weight: last?.weight ?? '' });
    const container = document.getElementById(`sets-${idx}`);
    const newIdx = ex.sets.length - 1;
    const div = document.createElement('div');
    div.innerHTML = buildSetRowHtml(idx, newIdx, ex.sets[newIdx]);
    container.appendChild(div.firstElementChild);
    bindSetRowEvents(card, ex, idx);
    // Renumber
    renumberSets(idx);
  });

  bindSetRowEvents(card, ex, idx);
}

function bindSetRowEvents(card, ex, idx) {
  card.querySelectorAll('.reps-input').forEach(input => {
    input.addEventListener('input', e => {
      const si = parseInt(e.target.dataset.set, 10);
      if (ex.sets[si]) ex.sets[si].reps = e.target.value === '' ? '' : parseInt(e.target.value, 10);
    });
  });
  card.querySelectorAll('.weight-input').forEach(input => {
    input.addEventListener('input', e => {
      const si = parseInt(e.target.dataset.set, 10);
      if (ex.sets[si]) ex.sets[si].weight = e.target.value === '' ? '' : parseFloat(e.target.value);
    });
  });
  card.querySelectorAll('.remove-set-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      const si = parseInt(e.target.dataset.set, 10);
      if (ex.sets.length <= 1) { showToast('At least one set required', 'error'); return; }
      ex.sets.splice(si, 1);
      const container = document.getElementById(`sets-${idx}`);
      container.innerHTML = ex.sets.map((s, i) => buildSetRowHtml(idx, i, s)).join('');
      bindSetRowEvents(card, ex, idx);
      renumberSets(idx);
    });
  });
}

function renumberSets(idx) {
  const container = document.getElementById(`sets-${idx}`);
  if (!container) return;
  container.querySelectorAll('.set-num').forEach((el, i) => { el.textContent = i + 1; });
}

// ── Exercise picker ────────────────────────────────────────────────────────────
function openExercisePicker() {
  const modal = document.getElementById('exercisePickerModal');
  modal.classList.add('open');
  renderPickerList();

  const searchEl = document.getElementById('exerciseSearch');
  searchEl.value = '';
  state.exerciseSearch = '';
  state.exerciseFilter = 'All';
  renderPickerList();
  setTimeout(() => searchEl.focus(), 100);
}

function closePicker() {
  document.getElementById('exercisePickerModal').classList.remove('open');
}

function renderPickerList() {
  const categories = ['All', ...new Set(state.exercises.map(e => e.category))];
  const addedIds = new Set(state.currentWorkout.exercises.map(e => e.exerciseId));

  // Category filters
  const filterContainer = document.getElementById('categoryFilters');
  filterContainer.innerHTML = categories.map(c =>
    `<button class="cat-filter ${c === state.exerciseFilter ? 'active' : ''}" data-cat="${escHtml(c)}">${escHtml(c)}</button>`
  ).join('');

  // Exercise list
  const search = state.exerciseSearch.toLowerCase();
  const filtered = state.exercises.filter(ex => {
    const matchCat = state.exerciseFilter === 'All' || ex.category === state.exerciseFilter;
    const matchSearch = !search || ex.name.toLowerCase().includes(search) || (ex.muscle_group || '').toLowerCase().includes(search);
    return matchCat && matchSearch;
  });

  const listEl = document.getElementById('exercisePickerList');
  listEl.innerHTML = filtered.length === 0
    ? '<p style="padding:.75rem;color:var(--text-muted);text-align:center">No exercises found</p>'
    : filtered.map(ex => `
        <div class="exercise-picker-item ${addedIds.has(ex.id) ? 'already-added' : ''}" data-id="${ex.id}">
          <div class="picker-item-info">
            <div class="picker-item-name">${escHtml(ex.name)}</div>
            <div class="picker-item-muscle">${escHtml(ex.muscle_group || '')}</div>
          </div>
          <span class="category-pill ${categoryClass(ex.category)}">${escHtml(ex.category)}</span>
        </div>`).join('');
}

async function addExerciseFromPicker(exerciseId) {
  const exercise = state.exercises.find(e => e.id === exerciseId);
  if (!exercise) return;
  if (state.currentWorkout.exercises.some(e => e.exerciseId === exerciseId)) {
    showToast('Exercise already added', 'error');
    return;
  }

  let lastSession = null;
  try { lastSession = await api.get(`/exercises/${exerciseId}/last-session`); } catch {}

  state.currentWorkout.exercises.push({
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    category: exercise.category,
    muscleGroup: exercise.muscle_group,
    lastSession,
    sets: [{ reps: '', weight: '' }]
  });

  closePicker();
  renderAllExerciseCards();

  // Scroll to new card
  const cards = document.querySelectorAll('.exercise-card');
  if (cards.length) cards[cards.length - 1].scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── Save workout ──────────────────────────────────────────────────────────────
async function saveWorkout() {
  const exercises = state.currentWorkout.exercises;

  if (exercises.length === 0) {
    showToast('Add at least one exercise', 'error');
    return;
  }

  // Validate: at least one set per exercise has data
  for (const ex of exercises) {
    const hasData = ex.sets.some(s => s.reps !== '' || s.weight !== '');
    if (!hasData) {
      showToast(`Enter data for ${ex.exerciseName}`, 'error');
      return;
    }
  }

  // Store weights in kg to preserve compatibility with existing workout data.
  const payload = {
    date: state.currentWorkout.date,
    notes: state.currentWorkout.notes,
    exercises: exercises.map(ex => ({
      exerciseId: ex.exerciseId,
      sets: ex.sets.map(s => ({
        reps: s.reps !== '' ? s.reps : null,
        weight: s.weight !== '' ? +(s.weight / 2.20462).toFixed(2) : null,
        unit: 'kg'
      }))
    }))
  };

  const btn = document.getElementById('saveWorkoutBtn');
  btn.disabled = true;
  btn.textContent = 'Saving…';

  try {
    await api.post('/workouts', payload);
    showToast('Workout saved! 🎉', 'success');
    state.currentWorkout = createCurrentWorkout();
    window.location.hash = '#history';
  } catch (err) {
    showToast(err.message || 'Failed to save', 'error');
    btn.disabled = false;
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/></svg> Save Workout`;
  }
}

// ── Exercises view ────────────────────────────────────────────────────────────
async function renderExercises() {
  if (state.exercises.length === 0) {
    state.exercises = await api.get('/exercises');
  }

  const grouped = {};
  for (const ex of state.exercises) {
    if (!grouped[ex.category]) grouped[ex.category] = [];
    grouped[ex.category].push(ex);
  }

  const main = document.getElementById('main-content');

  const groupHtml = Object.entries(grouped).map(([cat, exs]) => `
    <div class="exercise-group">
      <div class="exercise-group-header">
        <span class="category-pill ${categoryClass(cat)}">${escHtml(cat)}</span>
        <span style="margin-left:.5rem">${exs.length} exercises</span>
      </div>
      <div class="exercise-grid">
        ${exs.map(ex => `
          <div class="exercise-row">
            <div class="exercise-row-info">
              <div class="exercise-row-name">${escHtml(ex.name)}</div>
              <div class="exercise-row-muscle">${escHtml(ex.muscle_group || '')}</div>
            </div>
          </div>`).join('')}
      </div>
    </div>`).join('');

  main.innerHTML = `
    <div class="fade-in">
      <div class="page-header">
        <div>
          <div class="page-title">Exercise Library</div>
          <div class="page-subtitle">${state.exercises.length} exercises available</div>
        </div>
        <button class="btn btn-primary" id="showAddExForm">+ Add Custom</button>
      </div>

      <div id="addExForm" style="display:none" class="add-exercise-form card" style="margin-bottom:1.5rem">
        <h4>Add Custom Exercise</h4>
        <div class="form-row" style="margin-bottom:.75rem">
          <div class="form-group">
            <label class="form-label">Exercise Name</label>
            <input type="text" id="newExName" placeholder="e.g. Bulgarian Split Squat" maxlength="100" />
          </div>
          <div class="form-group">
            <label class="form-label">Category</label>
            <select id="newExCategory">
              <option value="Chest">Chest</option>
              <option value="Back">Back</option>
              <option value="Legs">Legs</option>
              <option value="Shoulders">Shoulders</option>
              <option value="Arms">Arms</option>
              <option value="Core">Core</option>
              <option value="Cardio">Cardio</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Muscles Worked</label>
            <input type="text" id="newExMuscle" placeholder="e.g. Quadriceps, Glutes" maxlength="150" />
          </div>
        </div>
        <div style="display:flex;gap:.5rem">
          <button class="btn btn-primary btn-sm" id="submitNewEx">Add Exercise</button>
          <button class="btn btn-ghost btn-sm" id="cancelAddEx">Cancel</button>
        </div>
      </div>

      ${groupHtml}
    </div>`;

  document.getElementById('showAddExForm').addEventListener('click', () => {
    document.getElementById('addExForm').style.display = 'block';
    document.getElementById('newExName').focus();
  });
  document.getElementById('cancelAddEx').addEventListener('click', () => {
    document.getElementById('addExForm').style.display = 'none';
  });
  document.getElementById('submitNewEx').addEventListener('click', async () => {
    const name = document.getElementById('newExName').value.trim();
    const category = document.getElementById('newExCategory').value;
    const muscle_group = document.getElementById('newExMuscle').value.trim();
    if (name.length < 2) { showToast('Name must be at least 2 characters', 'error'); return; }
    try {
      await api.post('/exercises', { name, category, muscle_group });
      state.exercises = [];
      showToast('Exercise added!', 'success');
      await renderExercises();
    } catch (err) {
      showToast(err.message || 'Failed to add exercise', 'error');
    }
  });
}

// ── Delete confirm ────────────────────────────────────────────────────────────
function openDeleteConfirm(id) {
  state.deleteTargetId = id;
  document.getElementById('confirmModal').classList.add('open');
}

function closeDeleteConfirm() {
  state.deleteTargetId = null;
  document.getElementById('confirmModal').classList.remove('open');
}

async function doDelete() {
  if (!state.deleteTargetId) return;
  try {
    await api.del(`/workouts/${state.deleteTargetId}`);
    showToast('Workout deleted', 'success');
    closeDeleteConfirm();
    await renderHistory();
  } catch (err) {
    showToast(err.message || 'Failed to delete', 'error');
    closeDeleteConfirm();
  }
}

// ── Global event listeners ────────────────────────────────────────────────────
function setupGlobalEvents() {
  // Exercise picker modal
  document.getElementById('closeExercisePicker').addEventListener('click', closePicker);
  document.getElementById('exercisePickerModal').addEventListener('click', e => {
    if (e.target === document.getElementById('exercisePickerModal')) closePicker();
  });

  document.getElementById('exerciseSearch').addEventListener('input', e => {
    state.exerciseSearch = e.target.value;
    renderPickerList();
  });

  document.getElementById('categoryFilters').addEventListener('click', e => {
    const btn = e.target.closest('.cat-filter');
    if (btn) { state.exerciseFilter = btn.dataset.cat; renderPickerList(); }
  });

  document.getElementById('exercisePickerList').addEventListener('click', e => {
    const item = e.target.closest('.exercise-picker-item');
    if (item && !item.classList.contains('already-added')) {
      addExerciseFromPicker(parseInt(item.dataset.id, 10));
    }
  });

  // Delete confirm modal
  document.getElementById('cancelDelete').addEventListener('click', closeDeleteConfirm);
  document.getElementById('confirmDelete').addEventListener('click', doDelete);
  document.getElementById('confirmModal').addEventListener('click', e => {
    if (e.target === document.getElementById('confirmModal')) closeDeleteConfirm();
  });

  // Hash routing
  window.addEventListener('hashchange', handleHashChange);
}

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  setupGlobalEvents();
  const view = window.location.hash.replace('#', '') || 'dashboard';
  setActiveNav(view);
  await navigate(view);
}

document.addEventListener('DOMContentLoaded', init);
