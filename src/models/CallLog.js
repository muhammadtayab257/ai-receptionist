const { DataTypes } = require('sequelize');
const { CALL_INTENT } = require('../utils/constants');

module.exports = (sequelize) => {
  const CallLog = sequelize.define(
    'CallLog',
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
      caller_phone: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      call_sid: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
      },
      call_duration: {
        type: DataTypes.INTEGER, // seconds
        allowNull: true,
        defaultValue: 0,
      },
      // [{ role: 'assistant'|'user', content: '...' }]
      transcript: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      intent: {
        type: DataTypes.ENUM(...CALL_INTENT),
        allowNull: true,
      },
      resolved: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: 'call_logs',
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  CallLog.associate = (models) => {
    CallLog.belongsTo(models.Business, { foreignKey: 'business_id', as: 'business' });
  };

  return CallLog;
};
