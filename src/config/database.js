const { Sequelize } = require('sequelize');
const config = require('./config');

/**
 * Single shared Sequelize instance used by all models.
 */
const sequelize = new Sequelize(config.db.name, config.db.user, config.db.password, {
  host: config.db.host,
  port: config.db.port,
  dialect: 'postgres',
  logging: config.env === 'development' ? (msg) => console.log(`[sql] ${msg}`) : false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  define: {
    underscored: true, // created_at instead of createdAt, matches the schema
    timestamps: true,
  },
});

module.exports = sequelize;
