require('dotenv').config();

/**
 * Central app configuration. Reads from environment variables (.env).
 * Everything the app needs at runtime lives here so we never reach into
 * process.env scattered across the codebase.
 */
const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3000,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:4200',
  publicBaseUrl: process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`,

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    name: process.env.DB_NAME || 'ai_receptionist',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'dev_secret_change_me',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    authToken: process.env.TWILIO_AUTH_TOKEN,
    phoneNumber: process.env.TWILIO_PHONE_NUMBER,
    // When true, a new Twilio number is bought + webhook-wired automatically on
    // signup. Off by default so trial accounts (1-number limit) and billing are
    // never surprised. Set TWILIO_AUTO_PROVISION=true to enable.
    autoProvision: String(process.env.TWILIO_AUTO_PROVISION).toLowerCase() === 'true',
    // Preferred area code for auto-provisioned numbers (e.g. 313 = Detroit).
    provisionAreaCode: process.env.TWILIO_PROVISION_AREA_CODE || '313',
    // For the browser softphone (Voice JS SDK): API key + TwiML app.
    apiKeySid: process.env.TWILIO_API_KEY_SID,
    apiKeySecret: process.env.TWILIO_API_KEY_SECRET,
    twimlAppSid: process.env.TWILIO_TWIML_APP_SID,
  },

  groq: {
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || 'llama3-70b-8192',
  },
};

module.exports = config;
