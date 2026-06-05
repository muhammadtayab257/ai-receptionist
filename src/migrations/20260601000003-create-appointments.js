'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('appointments', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
        primaryKey: true,
        allowNull: false,
      },
      business_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'businesses', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      caller_name: { type: Sequelize.STRING, allowNull: true },
      caller_phone: { type: Sequelize.STRING, allowNull: true },
      service: { type: Sequelize.STRING, allowNull: true },
      appointment_date: { type: Sequelize.DATEONLY, allowNull: false },
      appointment_time: { type: Sequelize.TIME, allowNull: false },
      notes: { type: Sequelize.TEXT, allowNull: true },
      status: {
        type: Sequelize.ENUM('booked', 'cancelled', 'completed'),
        allowNull: false,
        defaultValue: 'booked',
      },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
    });

    await queryInterface.addIndex('appointments', ['business_id']);
    await queryInterface.addIndex('appointments', ['appointment_date']);
    // Used by the no-double-booking check (Day 2).
    await queryInterface.addIndex('appointments', ['business_id', 'appointment_date', 'appointment_time']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('appointments');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_appointments_status";');
  },
};
