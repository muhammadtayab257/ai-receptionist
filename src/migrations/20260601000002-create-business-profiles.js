'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('business_profiles', {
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
      working_hours: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
      services: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
      faqs: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
      welcome_message: { type: Sequelize.TEXT, allowNull: true },
      owner_notification_phone: { type: Sequelize.STRING, allowNull: true },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
    });

    await queryInterface.addIndex('business_profiles', ['business_id']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('business_profiles');
  },
};
