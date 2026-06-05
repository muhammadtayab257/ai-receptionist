const sequelize = require('../config/database');

// Register every model on the shared sequelize instance.
const Business = require('./Business')(sequelize);
const BusinessProfile = require('./BusinessProfile')(sequelize);
const Appointment = require('./Appointment')(sequelize);
const CallLog = require('./CallLog')(sequelize);
const Message = require('./Message')(sequelize);

const models = { Business, BusinessProfile, Appointment, CallLog, Message };

// Wire up associations once all models exist.
Object.values(models).forEach((model) => {
  if (typeof model.associate === 'function') {
    model.associate(models);
  }
});

module.exports = { sequelize, ...models };
