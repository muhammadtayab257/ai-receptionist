const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const BusinessProfile = sequelize.define(
    'BusinessProfile',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      business_id: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      // { monday: { open: true, start: "9:00 AM", end: "5:00 PM" }, ... }
      working_hours: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {},
      },
      // [{ name, price, duration_mins, description }]
      services: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      // [{ question, answer }]
      faqs: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      welcome_message: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      owner_notification_phone: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    },
    {
      tableName: 'business_profiles',
      // Only updated_at is in the schema; created_at not required here.
      createdAt: false,
      updatedAt: 'updated_at',
    }
  );

  BusinessProfile.associate = (models) => {
    BusinessProfile.belongsTo(models.Business, { foreignKey: 'business_id', as: 'business' });
  };

  return BusinessProfile;
};
