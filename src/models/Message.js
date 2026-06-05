const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Message = sequelize.define(
    'Message',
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
      message_content: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      is_read: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: 'messages',
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  Message.associate = (models) => {
    Message.belongsTo(models.Business, { foreignKey: 'business_id', as: 'business' });
  };

  return Message;
};
