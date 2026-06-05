const { DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');
const { PLANS, DEFAULT_TIMEZONE } = require('../utils/constants');

module.exports = (sequelize) => {
  const Business = sequelize.define(
    'Business',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      owner_name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      business_name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: { isEmail: true },
      },
      password: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      phone_number: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      twilio_number: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
      },
      address: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      timezone: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: DEFAULT_TIMEZONE,
      },
      plan: {
        type: DataTypes.ENUM(...PLANS),
        allowNull: false,
        defaultValue: 'trial',
      },
      trial_calls_used: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    },
    {
      tableName: 'businesses',
      hooks: {
        // Hash the password whenever it is set on create/update.
        beforeSave: async (business) => {
          if (business.changed('password')) {
            const salt = await bcrypt.genSalt(10);
            business.password = await bcrypt.hash(business.password, salt);
          }
        },
      },
      defaultScope: {
        // Never leak the password hash by default.
        attributes: { exclude: ['password'] },
      },
      scopes: {
        // Use Business.scope('withPassword') when you need to verify a login.
        withPassword: { attributes: {} },
      },
    }
  );

  // Instance helper for login verification.
  Business.prototype.validatePassword = function validatePassword(plain) {
    return bcrypt.compare(plain, this.password);
  };

  Business.associate = (models) => {
    Business.hasOne(models.BusinessProfile, { foreignKey: 'business_id', as: 'profile', onDelete: 'CASCADE' });
    Business.hasMany(models.Appointment, { foreignKey: 'business_id', as: 'appointments', onDelete: 'CASCADE' });
    Business.hasMany(models.CallLog, { foreignKey: 'business_id', as: 'callLogs', onDelete: 'CASCADE' });
    Business.hasMany(models.Message, { foreignKey: 'business_id', as: 'messages', onDelete: 'CASCADE' });
  };

  return Business;
};
