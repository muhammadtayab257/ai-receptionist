const { DataTypes } = require('sequelize');
const { APPOINTMENT_STATUS } = require('../utils/constants');

module.exports = (sequelize) => {
  const Appointment = sequelize.define(
    'Appointment',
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
      caller_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      caller_phone: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      service: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      appointment_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      appointment_time: {
        type: DataTypes.TIME,
        allowNull: false,
      },
      notes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM(...APPOINTMENT_STATUS),
        allowNull: false,
        defaultValue: 'booked',
      },
    },
    {
      tableName: 'appointments',
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  Appointment.associate = (models) => {
    Appointment.belongsTo(models.Business, { foreignKey: 'business_id', as: 'business' });
  };

  return Appointment;
};
