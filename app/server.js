'use strict';

const express = require('express');
const path = require('path');
const { initDatabase } = require('./db/database');
const apiRouter = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize database before starting server
initDatabase();

// Middleware
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// API routes
app.use('/api', apiRouter);

// SPA fallback – must be after API routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Fitness Tracker running on port ${PORT}`);
});
