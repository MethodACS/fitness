'use strict';

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'fitness.db');

let db;

function initDatabase() {
  const dbDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      muscle_group TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS workouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS workout_sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workout_id INTEGER NOT NULL,
      exercise_id INTEGER NOT NULL,
      set_number INTEGER NOT NULL,
      reps INTEGER,
      weight REAL,
      unit TEXT DEFAULT 'kg',
      FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE,
      FOREIGN KEY (exercise_id) REFERENCES exercises(id)
    );

    CREATE INDEX IF NOT EXISTS idx_ws_workout ON workout_sets(workout_id);
    CREATE INDEX IF NOT EXISTS idx_ws_exercise ON workout_sets(exercise_id);
    CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(date);
  `);

  const count = db.prepare('SELECT COUNT(*) as c FROM exercises').get();
  if (count.c === 0) {
    seedExercises();
  }

  console.log(`Database ready at ${DB_PATH}`);
  return db;
}

function seedExercises() {
  const exercises = [
    // Chest
    { name: 'Bench Press',           category: 'Chest',     muscle_group: 'Pectorals, Triceps, Shoulders' },
    { name: 'Incline Bench Press',   category: 'Chest',     muscle_group: 'Upper Pectorals, Shoulders' },
    { name: 'Decline Bench Press',   category: 'Chest',     muscle_group: 'Lower Pectorals' },
    { name: 'Dumbbell Flyes',        category: 'Chest',     muscle_group: 'Pectorals' },
    { name: 'Push-ups',              category: 'Chest',     muscle_group: 'Pectorals, Triceps' },
    { name: 'Dips',                  category: 'Chest',     muscle_group: 'Pectorals, Triceps' },
    { name: 'Cable Crossover',       category: 'Chest',     muscle_group: 'Pectorals' },
    // Back
    { name: 'Deadlift',              category: 'Back',      muscle_group: 'Lower Back, Glutes, Hamstrings' },
    { name: 'Barbell Row',           category: 'Back',      muscle_group: 'Lats, Rhomboids, Biceps' },
    { name: 'Cable Rows',            category: 'Back',      muscle_group: 'Lats, Rhomboids, Biceps' },
    { name: 'Seated Cable Row',      category: 'Back',      muscle_group: 'Mid Back, Lats' },
    { name: 'Lat Pulldown',          category: 'Back',      muscle_group: 'Lats, Biceps' },
    { name: 'Pull-ups',              category: 'Back',      muscle_group: 'Lats, Biceps' },
    { name: 'Chin-ups',              category: 'Back',      muscle_group: 'Lats, Biceps' },
    { name: 'T-Bar Row',             category: 'Back',      muscle_group: 'Lats, Rhomboids' },
    { name: 'Single Arm Dumbbell Row', category: 'Back',   muscle_group: 'Lats, Rhomboids' },
    // Legs
    { name: 'Squat',                 category: 'Legs',      muscle_group: 'Quadriceps, Glutes, Hamstrings' },
    { name: 'Front Squat',           category: 'Legs',      muscle_group: 'Quadriceps, Core' },
    { name: 'Leg Press',             category: 'Legs',      muscle_group: 'Quadriceps, Glutes' },
    { name: 'Romanian Deadlift',     category: 'Legs',      muscle_group: 'Hamstrings, Glutes' },
    { name: 'Leg Curl',              category: 'Legs',      muscle_group: 'Hamstrings' },
    { name: 'Leg Extension',         category: 'Legs',      muscle_group: 'Quadriceps' },
    { name: 'Lunges',                category: 'Legs',      muscle_group: 'Quadriceps, Glutes' },
    { name: 'Bulgarian Split Squat', category: 'Legs',      muscle_group: 'Quadriceps, Glutes' },
    { name: 'Calf Raises',           category: 'Legs',      muscle_group: 'Calves' },
    { name: 'Hip Thrust',            category: 'Legs',      muscle_group: 'Glutes' },
    // Shoulders
    { name: 'Overhead Press',        category: 'Shoulders', muscle_group: 'Deltoids, Triceps' },
    { name: 'Dumbbell Shoulder Press', category: 'Shoulders', muscle_group: 'Deltoids' },
    { name: 'Lateral Raises',        category: 'Shoulders', muscle_group: 'Lateral Deltoids' },
    { name: 'Front Raises',          category: 'Shoulders', muscle_group: 'Front Deltoids' },
    { name: 'Face Pulls',            category: 'Shoulders', muscle_group: 'Rear Deltoids, Rotator Cuff' },
    { name: 'Arnold Press',          category: 'Shoulders', muscle_group: 'Deltoids' },
    { name: 'Upright Row',           category: 'Shoulders', muscle_group: 'Deltoids, Traps' },
    // Arms
    { name: 'Barbell Curl',          category: 'Arms',      muscle_group: 'Biceps' },
    { name: 'Dumbbell Curl',         category: 'Arms',      muscle_group: 'Biceps' },
    { name: 'Hammer Curl',           category: 'Arms',      muscle_group: 'Biceps, Brachialis' },
    { name: 'Preacher Curl',         category: 'Arms',      muscle_group: 'Biceps' },
    { name: 'Tricep Pushdown',       category: 'Arms',      muscle_group: 'Triceps' },
    { name: 'Skull Crushers',        category: 'Arms',      muscle_group: 'Triceps' },
    { name: 'Overhead Tricep Extension', category: 'Arms', muscle_group: 'Triceps' },
    { name: 'Close-Grip Bench Press', category: 'Arms',    muscle_group: 'Triceps, Chest' },
    // Core
    { name: 'Plank',                 category: 'Core',      muscle_group: 'Core, Abs' },
    { name: 'Crunches',              category: 'Core',      muscle_group: 'Abs' },
    { name: 'Russian Twists',        category: 'Core',      muscle_group: 'Obliques' },
    { name: 'Leg Raises',            category: 'Core',      muscle_group: 'Lower Abs' },
    { name: 'Ab Wheel Rollout',      category: 'Core',      muscle_group: 'Core' },
    { name: 'Cable Crunch',          category: 'Core',      muscle_group: 'Abs' },
    // Cardio
    { name: 'Treadmill',             category: 'Cardio',    muscle_group: 'Full Body' },
    { name: 'Cycling',               category: 'Cardio',    muscle_group: 'Lower Body' },
    { name: 'Rowing Machine',        category: 'Cardio',    muscle_group: 'Full Body' },
    { name: 'Stair Climber',         category: 'Cardio',    muscle_group: 'Lower Body' },
  ];

  const insert = db.prepare('INSERT INTO exercises (name, category, muscle_group) VALUES (?, ?, ?)');
  const insertAll = db.transaction((list) => {
    for (const ex of list) insert.run(ex.name, ex.category, ex.muscle_group);
  });
  insertAll(exercises);
  console.log(`Seeded ${exercises.length} exercises`);
}

function getDb() {
  return db;
}

module.exports = { initDatabase, getDb };
