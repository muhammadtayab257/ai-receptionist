const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const config = require('./config/config');
const { sequelize } = require('./models');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const callRoutes = require('./routes/calls');
const businessRoutes = require('./routes/business');
const appointmentRoutes = require('./routes/appointments');
const callLogRoutes = require('./routes/callLogs');
const messageRoutes = require('./routes/messages');
const dashboardRoutes = require('./routes/dashboard');
const voiceRoutes = require('./routes/voice');

const app = express();

// --- Security & logging ---------------------------------------------------
// helmet's default CSP would block the softphone page's inline script + the
// Twilio SDK; relax it just enough (this is a dev/demo tool).
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: config.frontendUrl, credentials: true }));
if (config.env === 'development') app.use(morgan('dev'));

// --- Body parsing ----------------------------------------------------------
app.use(express.json());
// Twilio webhooks arrive as URL-encoded form posts.
app.use(express.urlencoded({ extended: false }));

// --- Health check ----------------------------------------------------------
app.get('/health', (req, res) => {
  res.json({ success: true, message: 'AI Receptionist API is running', env: config.env });
});

// --- Routes ----------------------------------------------------------------
// General rate limit on the JSON API. Twilio webhooks are mounted separately
// so call traffic is never throttled.
app.use('/api/auth', apiLimiter, authRoutes);
app.use('/api/calls', callRoutes); // Twilio webhooks — not rate limited
app.use('/api/business', apiLimiter, businessRoutes);
app.use('/api/appointments', apiLimiter, appointmentRoutes);
app.use('/api/call-logs', apiLimiter, callLogRoutes);
app.use('/api/messages', apiLimiter, messageRoutes);
app.use('/api/dashboard', apiLimiter, dashboardRoutes);
app.use('/api/voice', voiceRoutes); // browser softphone token

// --- Browser softphone (a standalone test page to call Aria from the browser).
// Serve the Twilio Voice SDK from our own node_modules, and the page itself.
app.use(
  '/softphone/sdk',
  express.static(path.join(__dirname, '..', 'node_modules', '@twilio', 'voice-sdk', 'dist'))
);
app.get('/softphone', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'softphone.html'));
});

// --- Errors ----------------------------------------------------------------
app.use(notFound);
app.use(errorHandler);

// --- Boot ------------------------------------------------------------------
async function start() {
  try {
    await sequelize.authenticate();
    console.log('[db] PostgreSQL connection OK');

    app.listen(config.port, () => {
      console.log(`[server] AI Receptionist API listening on http://localhost:${config.port}`);
      console.log(`[server] Environment: ${config.env}`);
      console.log(`[server] Twilio webhook base: ${config.publicBaseUrl}`);
    });
  } catch (err) {
    console.error('[server] Failed to start:', err.message);
    console.error('[server] Is PostgreSQL running and is your .env correct?');
    process.exit(1);
  }
}

start();

module.exports = app;
