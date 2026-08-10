'use strict';

const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');

// ── Validators ────────────────────────────────────────────────────────────────
function toInt(v, min = 1, max = 99999) {
  const n = parseInt(v, 10);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}
function toFloat(v, min = 0, max = 9999) {
  const n = parseFloat(v);
  return isFinite(n) && n >= min && n <= max ? n : null;
}
function isValidDate(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
}
function sanitizeText(v, max = 200) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

// ── Nutrition ────────────────────────────────────────────────────────────────
router.get('/foods', (req, res) => {
  try {
    const foods = getDb().prepare('SELECT * FROM foods ORDER BY category, name').all();
    res.json(foods);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch foods' });
  }
});

router.get('/nutrition/day', (req, res) => {
  try {
    const date = req.query.date;
    if (!isValidDate(date)) return res.status(400).json({ error: 'Invalid date (YYYY-MM-DD required)' });

    const db = getDb();
    const entries = db.prepare(`
      SELECT me.id, me.date, me.meal_type, me.servings, me.created_at,
             f.id AS food_id, f.name AS food_name, f.serving_description,
             f.calories * me.servings AS calories,
             f.protein * me.servings AS protein,
             f.carbs * me.servings AS carbs,
             f.fat * me.servings AS fat,
             f.fiber * me.servings AS fiber
      FROM meal_entries me
      INNER JOIN foods f ON f.id = me.food_id
      WHERE me.date = ?
      ORDER BY CASE me.meal_type
        WHEN 'Breakfast' THEN 1 WHEN 'Lunch' THEN 2 WHEN 'Dinner' THEN 3 ELSE 4 END,
        me.created_at, me.id
    `).all(date);

    const totals = entries.reduce((sum, entry) => {
      for (const nutrient of ['calories', 'protein', 'carbs', 'fat', 'fiber']) {
        sum[nutrient] += Number(entry[nutrient]) || 0;
      }
      return sum;
    }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });

    res.json({
      date,
      entries,
      totals,
      recommendation: {
        currentWeightLbs: 215,
        weeklyLossGoalLbs: 2,
        dailyDeficitCalories: 1000,
        proteinMinGrams: 172,
        proteinMaxGrams: 215,
        fiberMinGrams: 30
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch meal log' });
  }
});

router.post('/meal-entries', (req, res) => {
  try {
    const { date, mealType, foodId } = req.body;
    const servings = toFloat(req.body.servings, 0.1, 20);
    const allowedMealTypes = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snack']);
    if (!isValidDate(date)) return res.status(400).json({ error: 'Invalid date (YYYY-MM-DD required)' });
    if (!allowedMealTypes.has(mealType)) return res.status(400).json({ error: 'Invalid meal type' });
    if (!toInt(foodId)) return res.status(400).json({ error: 'Invalid food' });
    if (servings === null) return res.status(400).json({ error: 'Servings must be between 0.1 and 20' });

    const db = getDb();
    if (!db.prepare('SELECT id FROM foods WHERE id = ?').get(foodId)) {
      return res.status(404).json({ error: 'Food not found' });
    }

    const result = db.prepare(
      'INSERT INTO meal_entries (date, meal_type, food_id, servings) VALUES (?, ?, ?, ?)'
    ).run(date, mealType, foodId, servings);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to log food' });
  }
});

router.delete('/meal-entries/:id', (req, res) => {
  try {
    const entryId = toInt(req.params.id);
    if (!entryId) return res.status(400).json({ error: 'Invalid meal entry ID' });
    const result = getDb().prepare('DELETE FROM meal_entries WHERE id = ?').run(entryId);
    if (result.changes === 0) return res.status(404).json({ error: 'Meal entry not found' });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete meal entry' });
  }
});

// ── Exercises ─────────────────────────────────────────────────────────────────
router.get('/exercises', (req, res) => {
  try {
    const db = getDb();
    const category = sanitizeText(req.query.category || '');
    const exercises = category
      ? db.prepare('SELECT * FROM exercises WHERE category = ? ORDER BY name').all(category)
      : db.prepare('SELECT * FROM exercises ORDER BY category, name').all();
    res.json(exercises);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch exercises' });
  }
});

router.post('/exercises', (req, res) => {
  try {
    const db = getDb();
    const name = sanitizeText(req.body.name || '');
    const category = sanitizeText(req.body.category || '');
    const muscle_group = sanitizeText(req.body.muscle_group || '');

    if (name.length < 2) return res.status(400).json({ error: 'Exercise name must be at least 2 characters' });
    if (category.length < 2) return res.status(400).json({ error: 'Category is required' });

    const result = db.prepare(
      'INSERT INTO exercises (name, category, muscle_group) VALUES (?, ?, ?)'
    ).run(name, category, muscle_group);

    const exercise = db.prepare('SELECT * FROM exercises WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(exercise);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Exercise already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to create exercise' });
  }
});

// ── Last session for an exercise ──────────────────────────────────────────────
router.get('/exercises/:id/last-session', (req, res) => {
  try {
    const db = getDb();
    const exerciseId = toInt(req.params.id);
    if (!exerciseId) return res.status(400).json({ error: 'Invalid exercise ID' });

    const lastWorkout = db.prepare(`
      SELECT w.id, w.date
      FROM workouts w
      INNER JOIN workout_sets ws ON w.id = ws.workout_id
      WHERE ws.exercise_id = ?
      ORDER BY w.date DESC, w.id DESC
      LIMIT 1
    `).get(exerciseId);

    if (!lastWorkout) return res.json(null);

    const sets = db.prepare(`
      SELECT set_number, reps, weight, unit
      FROM workout_sets
      WHERE workout_id = ? AND exercise_id = ?
      ORDER BY set_number
    `).all(lastWorkout.id, exerciseId);

    res.json({ workoutId: lastWorkout.id, date: lastWorkout.date, sets });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch last session' });
  }
});

// ── Workouts ──────────────────────────────────────────────────────────────────
router.get('/workouts', (req, res) => {
  try {
    const db = getDb();
    const limit  = toInt(req.query.limit,  1, 200) || 50;
    const offset = toInt(req.query.offset, 0, 99999) || 0;

    const workouts = db.prepare(`
      SELECT w.id, w.date, w.notes, w.created_at,
             COUNT(DISTINCT ws.exercise_id) AS exercise_count,
              COUNT(ws.id) AS total_sets,
              COALESCE(SUM(ws.weight * ws.reps * 2.20462), 0) AS total_weight_lbs
      FROM workouts w
      LEFT JOIN workout_sets ws ON w.id = ws.workout_id
      GROUP BY w.id
      ORDER BY w.date DESC, w.id DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset);

    const { total } = db.prepare('SELECT COUNT(*) AS total FROM workouts').get();
    res.json({ workouts, total, limit, offset });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch workouts' });
  }
});

router.get('/workouts/:id', (req, res) => {
  try {
    const db = getDb();
    const workoutId = toInt(req.params.id);
    if (!workoutId) return res.status(400).json({ error: 'Invalid workout ID' });

    const workout = db.prepare('SELECT * FROM workouts WHERE id = ?').get(workoutId);
    if (!workout) return res.status(404).json({ error: 'Workout not found' });

    const sets = db.prepare(`
      SELECT ws.*, e.name AS exercise_name, e.category, e.muscle_group
      FROM workout_sets ws
      INNER JOIN exercises e ON ws.exercise_id = e.id
      WHERE ws.workout_id = ?
      ORDER BY ws.exercise_id, ws.set_number
    `).all(workoutId);

    const exerciseMap = {};
    for (const s of sets) {
      if (!exerciseMap[s.exercise_id]) {
        exerciseMap[s.exercise_id] = {
          exerciseId: s.exercise_id,
          exerciseName: s.exercise_name,
          category: s.category,
          muscleGroup: s.muscle_group,
          sets: []
        };
      }
      exerciseMap[s.exercise_id].sets.push({
        setNumber: s.set_number, reps: s.reps, weight: s.weight, unit: s.unit
      });
    }

    res.json({ ...workout, exercises: Object.values(exerciseMap) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch workout' });
  }
});

router.post('/workouts', (req, res) => {
  try {
    const db = getDb();
    const { date, notes, exercises } = req.body;

    if (!isValidDate(date)) return res.status(400).json({ error: 'Invalid date (YYYY-MM-DD required)' });
    if (!Array.isArray(exercises) || exercises.length === 0) {
      return res.status(400).json({ error: 'At least one exercise is required' });
    }

    for (const ex of exercises) {
      if (!toInt(ex.exerciseId)) return res.status(400).json({ error: 'Invalid exercise ID' });
      if (!Array.isArray(ex.sets) || ex.sets.length === 0) {
        return res.status(400).json({ error: 'Each exercise must have at least one set' });
      }
      for (const s of ex.sets) {
        if (s.reps != null && s.reps !== '' && toInt(s.reps, 0) === null) {
          return res.status(400).json({ error: 'Invalid reps value' });
        }
        if (s.weight != null && s.weight !== '' && toFloat(s.weight) === null) {
          return res.status(400).json({ error: 'Invalid weight value' });
        }
      }
    }

    const save = db.transaction(() => {
      const { lastInsertRowid: workoutId } = db.prepare(
        'INSERT INTO workouts (date, notes) VALUES (?, ?)'
      ).run(date, sanitizeText(notes || '', 500));

      const insertSet = db.prepare(
        'INSERT INTO workout_sets (workout_id, exercise_id, set_number, reps, weight, unit) VALUES (?, ?, ?, ?, ?, ?)'
      );

      for (const ex of exercises) {
        ex.sets.forEach((s, i) => {
          insertSet.run(
            workoutId,
            parseInt(ex.exerciseId, 10),
            i + 1,
            s.reps != null && s.reps !== '' ? parseInt(s.reps, 10) : null,
            s.weight != null && s.weight !== '' ? parseFloat(s.weight) : null,
            s.unit || 'kg'
          );
        });
      }
      return workoutId;
    });

    const workoutId = save();
    const workout = db.prepare('SELECT * FROM workouts WHERE id = ?').get(workoutId);
    res.status(201).json(workout);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save workout' });
  }
});

router.delete('/workouts/:id', (req, res) => {
  try {
    const db = getDb();
    const workoutId = toInt(req.params.id);
    if (!workoutId) return res.status(400).json({ error: 'Invalid workout ID' });

    const workout = db.prepare('SELECT id FROM workouts WHERE id = ?').get(workoutId);
    if (!workout) return res.status(404).json({ error: 'Workout not found' });

    db.prepare('DELETE FROM workouts WHERE id = ?').run(workoutId);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete workout' });
  }
});

// ── Dashboard stats ────────────────────────────────────────────────────────────
router.get('/dashboard/stats', (req, res) => {
  try {
    const db = getDb();
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const weekStartStr  = weekStart.toISOString().slice(0, 10);
    const monthStartStr = monthStart.toISOString().slice(0, 10);

    const thisWeek  = db.prepare('SELECT COUNT(*) AS c FROM workouts WHERE date >= ?').get(weekStartStr).c;
    const thisMonth = db.prepare('SELECT COUNT(*) AS c FROM workouts WHERE date >= ?').get(monthStartStr).c;
    const total     = db.prepare('SELECT COUNT(*) AS c FROM workouts').get().c;
    const totalSets = db.prepare('SELECT COUNT(*) AS c FROM workout_sets').get().c;
    const weekWeightLbs = db.prepare(`
      SELECT COALESCE(SUM(ws.weight * ws.reps * 2.20462), 0) AS total
      FROM workout_sets ws
      INNER JOIN workouts w ON w.id = ws.workout_id
      WHERE w.date >= ?
    `).get(weekStartStr).total;
    const totalWeightLbs = db.prepare(
      'SELECT COALESCE(SUM(weight * reps * 2.20462), 0) AS total FROM workout_sets'
    ).get().total;

    res.json({ thisWeek, thisMonth, total, totalSets, weekWeightLbs, totalWeightLbs });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

module.exports = router;
