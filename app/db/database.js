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

    CREATE TABLE IF NOT EXISTS foods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      serving_description TEXT NOT NULL,
      calories REAL NOT NULL,
      protein REAL NOT NULL DEFAULT 0,
      carbs REAL NOT NULL DEFAULT 0,
      fat REAL NOT NULL DEFAULT 0,
      fiber REAL NOT NULL DEFAULT 0,
      category TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS meal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      food_id INTEGER NOT NULL,
      servings REAL NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (food_id) REFERENCES foods(id)
    );

    CREATE INDEX IF NOT EXISTS idx_ws_workout ON workout_sets(workout_id);
    CREATE INDEX IF NOT EXISTS idx_ws_exercise ON workout_sets(exercise_id);
    CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(date);
    CREATE INDEX IF NOT EXISTS idx_meal_entries_date ON meal_entries(date);
  `);

  seedExercises();
  seedFoods();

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
    { name: 'Dumbbell Bench Press',  category: 'Chest',     muscle_group: 'Pectorals, Triceps, Shoulders' },
    { name: 'Cable Flys',            category: 'Chest',     muscle_group: 'Pectorals' },
    { name: 'Chest Flys',            category: 'Chest',     muscle_group: 'Pectorals' },
    { name: 'Push-ups',              category: 'Chest',     muscle_group: 'Pectorals, Triceps' },
    { name: 'Dips',                  category: 'Chest',     muscle_group: 'Pectorals, Triceps' },
    { name: 'Cable Crossover',       category: 'Chest',     muscle_group: 'Pectorals' },
    // Back
    { name: 'Deadlift',              category: 'Back',      muscle_group: 'Lower Back, Glutes, Hamstrings' },
    { name: 'Barbell Row',           category: 'Back',      muscle_group: 'Lats, Rhomboids, Biceps' },
    { name: 'Cable Rows',            category: 'Back',      muscle_group: 'Lats, Rhomboids, Biceps' },
    { name: 'Seated Cable Row',      category: 'Back',      muscle_group: 'Mid Back, Lats' },
    { name: 'Lat Pulldown',          category: 'Back',      muscle_group: 'Lats, Biceps' },
    { name: 'Lat Pull Downs',        category: 'Back',      muscle_group: 'Lats, Biceps' },
    { name: 'Pull-ups',              category: 'Back',      muscle_group: 'Lats, Biceps' },
    { name: 'Pull Ups',              category: 'Back',      muscle_group: 'Lats, Biceps' },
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
    { name: 'Military Press',        category: 'Shoulders', muscle_group: 'Deltoids, Triceps' },
    { name: 'Dumbbell Shoulder Press', category: 'Shoulders', muscle_group: 'Deltoids' },
    { name: 'Lateral Raises',        category: 'Shoulders', muscle_group: 'Lateral Deltoids' },
    { name: 'Front Raises',          category: 'Shoulders', muscle_group: 'Front Deltoids' },
    { name: 'Face Pulls',            category: 'Shoulders', muscle_group: 'Rear Deltoids, Rotator Cuff' },
    { name: 'Arnold Press',          category: 'Shoulders', muscle_group: 'Deltoids' },
    { name: 'Upright Row',           category: 'Shoulders', muscle_group: 'Deltoids, Traps' },
    // Arms
    { name: 'Barbell Curl',          category: 'Arms',      muscle_group: 'Biceps' },
    { name: 'Bicep Curls',           category: 'Arms',      muscle_group: 'Biceps' },
    { name: 'Dumbbell Curl',         category: 'Arms',      muscle_group: 'Biceps' },
    { name: 'Hammer Curl',           category: 'Arms',      muscle_group: 'Biceps, Brachialis' },
    { name: 'Preacher Curl',         category: 'Arms',      muscle_group: 'Biceps' },
    { name: 'Tricep Pushdown',       category: 'Arms',      muscle_group: 'Triceps' },
    { name: 'Skull Crushers',        category: 'Arms',      muscle_group: 'Triceps' },
    { name: 'Overhead Tricep Extension', category: 'Arms', muscle_group: 'Triceps' },
    { name: 'Tricep Extensions',     category: 'Arms',      muscle_group: 'Triceps' },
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

  const insert = db.prepare('INSERT OR IGNORE INTO exercises (name, category, muscle_group) VALUES (?, ?, ?)');
  const insertAll = db.transaction((list) => {
    for (const ex of list) insert.run(ex.name, ex.category, ex.muscle_group);
  });
  insertAll(exercises);
  console.log(`Ensured ${exercises.length} default exercises`);
}

function seedFoods() {
  const foods = [
    { name: 'Egg', serving: '1 large egg', calories: 72, protein: 6.3, carbs: 0.4, fat: 4.8, fiber: 0, category: 'Protein' },
    { name: 'Egg Whites', serving: '3 large egg whites', calories: 51, protein: 10.8, carbs: 0.7, fat: 0.2, fiber: 0, category: 'Protein' },
    { name: 'Chicken Breast', serving: '4 oz cooked', calories: 187, protein: 35, carbs: 0, fat: 4, fiber: 0, category: 'Protein' },
    { name: 'Ground Turkey', serving: '4 oz cooked, 93% lean', calories: 200, protein: 28, carbs: 0, fat: 9, fiber: 0, category: 'Protein' },
    { name: 'Lean Ground Beef', serving: '4 oz cooked, 90% lean', calories: 230, protein: 28, carbs: 0, fat: 13, fiber: 0, category: 'Protein' },
    { name: 'Salmon', serving: '4 oz cooked', calories: 233, protein: 25, carbs: 0, fat: 14, fiber: 0, category: 'Protein' },
    { name: 'Tuna', serving: '1 can in water, drained', calories: 120, protein: 26, carbs: 0, fat: 1, fiber: 0, category: 'Protein' },
    { name: 'Greek Yogurt', serving: '1 cup nonfat plain', calories: 130, protein: 23, carbs: 9, fat: 0, fiber: 0, category: 'Dairy' },
    { name: 'Cottage Cheese', serving: '1 cup low-fat', calories: 180, protein: 24, carbs: 10, fat: 5, fiber: 0, category: 'Dairy' },
    { name: 'Tillamook Medium Cheddar Cheese Slice', serving: '1 slice (21g)', calories: 90, protein: 5, carbs: 0, fat: 7, fiber: 0, category: 'Dairy' },
    { name: 'Whey Protein', serving: '1 scoop', calories: 120, protein: 24, carbs: 3, fat: 2, fiber: 0, category: 'Protein' },
    { name: 'Brown Rice', serving: '1 cup cooked', calories: 216, protein: 5, carbs: 45, fat: 1.8, fiber: 3.5, category: 'Grains' },
    { name: 'White Rice', serving: '1 cup cooked', calories: 205, protein: 4.3, carbs: 45, fat: 0.4, fiber: 0.6, category: 'Grains' },
    { name: 'Oatmeal', serving: '1 cup cooked', calories: 166, protein: 5.9, carbs: 28, fat: 3.6, fiber: 4, category: 'Grains' },
    { name: 'Whole Wheat Bread', serving: '2 slices', calories: 160, protein: 8, carbs: 28, fat: 2, fiber: 4, category: 'Grains' },
    { name: 'Sourdough Bread', serving: '1 medium slice (50g)', calories: 130, protein: 5, carbs: 25, fat: 1, fiber: 1, category: 'Grains' },
    { name: 'Mission Carb Balance Flour Tortilla', serving: '1 tortilla (43g)', calories: 70, protein: 5, carbs: 19, fat: 2.5, fiber: 15, category: 'Grains' },
    { name: 'Sweet Potato', serving: '1 medium baked', calories: 112, protein: 2, carbs: 26, fat: 0.1, fiber: 4, category: 'Carbs' },
    { name: 'Black Beans', serving: '1 cup cooked', calories: 227, protein: 15, carbs: 41, fat: 0.9, fiber: 15, category: 'Legumes' },
    { name: 'Broccoli', serving: '1 cup cooked', calories: 55, protein: 3.7, carbs: 11, fat: 0.6, fiber: 5.1, category: 'Vegetables' },
    { name: 'Mixed Vegetables', serving: '1 cup cooked', calories: 100, protein: 4, carbs: 20, fat: 1, fiber: 6, category: 'Vegetables' },
    { name: 'Spinach', serving: '2 cups raw', calories: 14, protein: 1.7, carbs: 2.2, fat: 0.2, fiber: 1.4, category: 'Vegetables' },
    { name: 'Green Beans', serving: '1 cup cooked', calories: 44, protein: 2.4, carbs: 10, fat: 0.4, fiber: 4, category: 'Vegetables' },
    { name: 'Apple', serving: '1 medium', calories: 95, protein: 0.5, carbs: 25, fat: 0.3, fiber: 4.4, category: 'Fruit' },
    { name: 'Banana', serving: '1 medium', calories: 105, protein: 1.3, carbs: 27, fat: 0.4, fiber: 3.1, category: 'Fruit' },
    { name: 'Blueberries', serving: '1 cup', calories: 84, protein: 1.1, carbs: 21, fat: 0.5, fiber: 3.6, category: 'Fruit' },
    { name: 'Avocado', serving: '1/2 medium', calories: 120, protein: 1.5, carbs: 6, fat: 11, fiber: 5, category: 'Fats' },
    { name: 'Peanut Butter', serving: '2 tbsp', calories: 190, protein: 7, carbs: 7, fat: 16, fiber: 2, category: 'Fats' },
    { name: 'Butter', serving: '1 tbsp (14g)', calories: 102, protein: 0.1, carbs: 0, fat: 11.5, fiber: 0, category: 'Fats' },
    { name: 'Almonds', serving: '1 oz', calories: 164, protein: 6, carbs: 6, fat: 14, fiber: 3.5, category: 'Fats' },
    { name: 'Olive Oil', serving: '1 tbsp', calories: 119, protein: 0, carbs: 0, fat: 13.5, fiber: 0, category: 'Fats' }
  ];

  const insert = db.prepare(`
    INSERT OR IGNORE INTO foods
      (name, serving_description, calories, protein, carbs, fat, fiber, category)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAll = db.transaction((list) => {
    for (const food of list) {
      insert.run(food.name, food.serving, food.calories, food.protein, food.carbs, food.fat, food.fiber, food.category);
    }
  });
  insertAll(foods);
  console.log(`Ensured ${foods.length} default foods`);
}

function getDb() {
  return db;
}

module.exports = { initDatabase, getDb };
