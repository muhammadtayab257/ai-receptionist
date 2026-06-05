'use strict';

const bcrypt = require('bcryptjs');

// Fixed UUIDs so reseeding is idempotent and the profile FK is easy to wire.
const BUSINESS_ID = '11111111-1111-1111-1111-111111111111';
const PROFILE_ID = '22222222-2222-2222-2222-222222222222';

const WORKING_HOURS = {
  monday: { open: true, start: '9:00 AM', end: '5:00 PM' },
  tuesday: { open: true, start: '9:00 AM', end: '5:00 PM' },
  wednesday: { open: true, start: '9:00 AM', end: '5:00 PM' },
  thursday: { open: true, start: '9:00 AM', end: '5:00 PM' },
  friday: { open: true, start: '9:00 AM', end: '5:00 PM' },
  saturday: { open: true, start: '10:00 AM', end: '2:00 PM' },
  sunday: { open: false },
};

const SERVICES = [
  { name: 'General Consultation', price: 50, duration_mins: 30, description: 'Standard consultation' },
  { name: 'Follow Up Visit', price: 30, duration_mins: 20, description: 'Follow-up appointment' },
  { name: 'Blood Test', price: 25, duration_mins: 15, description: 'Routine blood work' },
];

const FAQS = [
  { question: 'Do you accept insurance?', answer: 'Yes, we accept most insurances.' },
  { question: 'Do you accept walk-ins?', answer: 'Yes, during working hours.' },
  { question: 'Where are you located?', answer: '123 Main Street, Detroit, Michigan.' },
  { question: 'Is there parking?', answer: 'Yes, free parking is available.' },
];

module.exports = {
  async up(queryInterface) {
    const passwordHash = await bcrypt.hash('demo123', 10);
    const now = new Date();

    await queryInterface.bulkInsert('businesses', [
      {
        id: BUSINESS_ID,
        owner_name: 'Demo Owner',
        business_name: 'Michigan Demo Clinic',
        email: 'demo@clinic.com',
        password: passwordHash,
        phone_number: '+13135550100',
        // TODO: replace with your real Twilio number (E.164) to route live calls.
        twilio_number: '+13135550199',
        address: '123 Main Street, Detroit, Michigan',
        timezone: 'America/Detroit',
        plan: 'trial',
        trial_calls_used: 0,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ]);

    await queryInterface.bulkInsert('business_profiles', [
      {
        id: PROFILE_ID,
        business_id: BUSINESS_ID,
        working_hours: JSON.stringify(WORKING_HOURS),
        services: JSON.stringify(SERVICES),
        faqs: JSON.stringify(FAQS),
        welcome_message:
          'Thank you for calling Michigan Demo Clinic. This is the front desk — how can I help you today?',
        // TODO: replace with your real test phone to receive SMS notifications.
        owner_notification_phone: '+13135550100',
        updated_at: now,
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('business_profiles', { id: PROFILE_ID });
    await queryInterface.bulkDelete('businesses', { id: BUSINESS_ID });
  },
};
