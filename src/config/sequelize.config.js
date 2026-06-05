require('dotenv').config();

/**
 * Configuration consumed by sequelize-cli (migrations & seeders).
 * The running app uses src/config/database.js instead, but both read
 * the same .env so the schemas stay in sync.
 */
const base = {
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'ai_receptionist',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT, 10) || 5432,
  dialect: 'postgres',
  logging: false,
};

module.exports = {
  development: { ...base },
  test: { ...base, database: `${base.database}_test` },
  production: { ...base, logging: false },
};
