'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('call_logs', {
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
      caller_phone: { type: Sequelize.STRING, allowNull: true },
      call_sid: { type: Sequelize.STRING, allowNull: true, unique: true },
      call_duration: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 },
      transcript: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
      intent: {
        type: Sequelize.ENUM('appointment', 'question', 'message', 'transferred'),
        allowNull: true,
      },
      resolved: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
    });

    await queryInterface.addIndex('call_logs', ['business_id']);
    await queryInterface.addIndex('call_logs', ['call_sid']);
    await queryInterface.addIndex('call_logs', ['created_at']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('call_logs');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_call_logs_intent";');
  },
};
