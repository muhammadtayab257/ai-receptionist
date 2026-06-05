'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // gen_random_uuid() lives in pgcrypto on older Postgres; safe to ensure it.
    await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto";');

    await queryInterface.createTable('businesses', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
        primaryKey: true,
        allowNull: false,
      },
      owner_name: { type: Sequelize.STRING, allowNull: false },
      business_name: { type: Sequelize.STRING, allowNull: false },
      email: { type: Sequelize.STRING, allowNull: false, unique: true },
      password: { type: Sequelize.STRING, allowNull: false },
      phone_number: { type: Sequelize.STRING, allowNull: true },
      twilio_number: { type: Sequelize.STRING, allowNull: true, unique: true },
      address: { type: Sequelize.TEXT, allowNull: true },
      timezone: { type: Sequelize.STRING, allowNull: false, defaultValue: 'America/Detroit' },
      plan: {
        type: Sequelize.ENUM('trial', 'starter', 'growth', 'pro'),
        allowNull: false,
        defaultValue: 'trial',
      },
      trial_calls_used: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
    });

    await queryInterface.addIndex('businesses', ['email']);
    await queryInterface.addIndex('businesses', ['twilio_number']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('businesses');
    // Drop the enum type created alongside the table.
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_businesses_plan";');
  },
};
