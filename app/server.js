'use strict';

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { initDatabase } = require('./db/database');
const apiRouter = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;
const AUTH_COOKIE_NAME = 'fittrack_session';
const AUTH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

// Initialize database before starting server
initDatabase();

// Middleware
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

function credentialsMatch(suppliedValue, expectedValue) {
  const suppliedBuffer = Buffer.from(suppliedValue || '');
  const expectedBuffer = Buffer.from(expectedValue || '');
  return suppliedBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(suppliedBuffer, expectedBuffer);
}

function getAuthConfig() {
  const expectedUsername = process.env.BASIC_AUTH_USERNAME;
  const expectedPassword = process.env.BASIC_AUTH_PASSWORD;
  return expectedUsername && expectedPassword ? { expectedUsername, expectedPassword } : null;
}

function createSessionToken(username, password) {
  const expiresAt = Date.now() + (AUTH_COOKIE_MAX_AGE_SECONDS * 1000);
  const signature = crypto.createHmac('sha256', password).update(`${username}:${expiresAt}`).digest('hex');
  return `${expiresAt}.${signature}`;
}

function getCookie(req, name) {
  const cookieHeader = req.get('cookie') || '';
  for (const cookie of cookieHeader.split(';')) {
    const separatorIndex = cookie.indexOf('=');
    if (separatorIndex < 0 || cookie.slice(0, separatorIndex).trim() !== name) continue;
    try { return decodeURIComponent(cookie.slice(separatorIndex + 1).trim()); } catch { return ''; }
  }
  return '';
}

function hasValidSession(req, username, password) {
  const [expiresAt, suppliedSignature] = getCookie(req, AUTH_COOKIE_NAME).split('.');
  if (!/^\d+$/.test(expiresAt || '') || Number(expiresAt) <= Date.now()) return false;
  const expectedSignature = crypto.createHmac('sha256', password).update(`${username}:${expiresAt}`).digest('hex');
  return credentialsMatch(suppliedSignature, expectedSignature);
}

function setSessionCookie(res, username, password) {
  const token = createSessionToken(username, password);
  res.set('Set-Cookie', `${AUTH_COOKIE_NAME}=${token}; Max-Age=${AUTH_COOKIE_MAX_AGE_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Lax`);
}

function renderLoginPage(hasError = false) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0d1117"><title>Sign in - FitTrack</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.25rem;background:#0d1117;color:#e6edf3;font-family:ui-sans-serif,system-ui,sans-serif}.login{width:min(100%,380px);background:#161b22;border:1px solid #30363d;border-radius:8px;padding:2rem}.brand{font-size:1.35rem;font-weight:700;margin-bottom:.4rem}.subtitle{color:#8b949e;margin:0 0 1.5rem}label{display:block;color:#c9d1d9;font-size:.8rem;font-weight:600;margin:.9rem 0 .4rem;text-transform:uppercase}input{width:100%;min-height:46px;padding:.7rem .8rem;background:#0d1117;border:1px solid #30363d;border-radius:6px;color:#e6edf3;font:inherit}input:focus{outline:2px solid #58a6ff;outline-offset:1px}button{width:100%;min-height:46px;margin-top:1.25rem;border:0;border-radius:6px;background:#238636;color:#fff;font:inherit;font-weight:700;cursor:pointer}.error{padding:.7rem;background:rgba(248,81,73,.12);border:1px solid #f85149;border-radius:6px;color:#ff7b72;font-size:.9rem}.retention{color:#8b949e;font-size:.78rem;text-align:center;margin:1rem 0 0}
</style></head><body><main class="login"><div class="brand">FitTrack</div><p class="subtitle">Sign in to access your workouts.</p>
${hasError ? '<p class="error" role="alert">Incorrect username or password.</p>' : ''}
<form method="post" action="/login"><label for="username">Username</label><input id="username" name="username" autocomplete="username" required autofocus><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required><button type="submit">Sign in</button></form><p class="retention">You will stay signed in for 30 days.</p></main></body></html>`;
}

app.get('/login', (req, res) => {
  const authConfig = getAuthConfig();
  if (!authConfig) return res.status(503).send('Service unavailable');
  if (hasValidSession(req, authConfig.expectedUsername, authConfig.expectedPassword)) return res.redirect('/');
  res.set('Cache-Control', 'no-store').send(renderLoginPage());
});

app.post('/login', (req, res) => {
  const authConfig = getAuthConfig();
  if (!authConfig) return res.status(503).send('Service unavailable');
  if (!credentialsMatch(req.body.username, authConfig.expectedUsername) || !credentialsMatch(req.body.password, authConfig.expectedPassword)) {
    return res.status(401).set('Cache-Control', 'no-store').send(renderLoginPage(true));
  }
  setSessionCookie(res, authConfig.expectedUsername, authConfig.expectedPassword);
  res.redirect('/');
});

app.use((req, res, next) => {
  const authConfig = getAuthConfig();

  if (!authConfig) {
    console.error('BASIC_AUTH_USERNAME and BASIC_AUTH_PASSWORD must be configured');
    return res.status(503).send('Service unavailable');
  }

  if (hasValidSession(req, authConfig.expectedUsername, authConfig.expectedPassword)) return next();

  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Authentication required' });
  res.redirect('/login');
});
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
