'use strict';

const bcrypt = require('bcryptjs');

// Fixed UUIDs so reseeding is idempotent.
const BUSINESS_ID = '33333333-3333-3333-3333-333333333333';
const PROFILE_ID = '44444444-4444-4444-4444-444444444444';
const TZ = 'America/Detroit';

const WORKING_HOURS = {
  monday: { open: true, start: '8:00 AM', end: '6:00 PM' },
  tuesday: { open: true, start: '8:00 AM', end: '6:00 PM' },
  wednesday: { open: true, start: '8:00 AM', end: '6:00 PM' },
  thursday: { open: true, start: '8:00 AM', end: '6:00 PM' },
  friday: { open: true, start: '8:00 AM', end: '4:00 PM' },
  saturday: { open: false },
  sunday: { open: false },
};

const SERVICES = [
  { name: 'Routine Cleaning', price: 90, duration_mins: 45, description: 'Standard dental cleaning & checkup' },
  { name: 'Teeth Whitening', price: 220, duration_mins: 60, description: 'In-office whitening treatment' },
  { name: 'Cavity Filling', price: 150, duration_mins: 40, description: 'Composite filling' },
  { name: 'Emergency Visit', price: 120, duration_mins: 30, description: 'Same-day urgent care' },
];

const FAQS = [
  { question: 'Do you accept new patients?', answer: 'Yes! We are always welcoming new patients.' },
  { question: 'Do you take dental insurance?', answer: 'We accept most major PPO dental plans.' },
  { question: 'Where are you located?', answer: '88 Lakeshore Drive, Ann Arbor, Michigan.' },
  { question: 'Do you offer emergency appointments?', answer: 'Yes, we keep same-day slots open for emergencies.' },
];

/**
 * Date helpers — produce values that land on the right calendar day in the
 * business timezone, so the dashboard's timezone-aware "today"/weekly queries
 * actually pick them up.
 */
function detroitDateStr(daysOffset) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  // en-CA gives ISO YYYY-MM-DD; pin to the business timezone.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

// A timestamp at ~midday UTC `daysAgo` days in the past — stays on the same
// calendar day once converted to Detroit (UTC-4/-5).
function tsDaysAgo(daysAgo, hourUtc = 15, min = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(hourUtc, min, 0, 0);
  return d;
}

module.exports = {
  async up(queryInterface) {
    const passwordHash = await bcrypt.hash('demo123', 10);
    const now = new Date();

    await queryInterface.bulkInsert('businesses', [
      {
        id: BUSINESS_ID,
        owner_name: 'Dr. Sarah Bennett',
        business_name: 'Lakeside Dental Studio',
        email: 'demo2@clinic.com',
        password: passwordHash,
        phone_number: '+17345550148',
        twilio_number: '+17345550177',
        address: '88 Lakeshore Drive, Ann Arbor, Michigan',
        timezone: TZ,
        plan: 'growth',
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
          'Thanks for calling Lakeside Dental Studio! This is the front desk — how can I help you today?',
        owner_notification_phone: '+17345550148',
        updated_at: now,
      },
    ]);

    // ---- Call logs: spread across the last 7 days, several today ----
    await queryInterface.bulkInsert('call_logs', [
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_phone: '+17345550101',
        call_sid: 'CA_demo_dental_001',
        call_duration: 92,
        intent: 'appointment',
        resolved: true,
        transcript: JSON.stringify([
          { role: 'assistant', content: 'Thanks for calling Lakeside Dental Studio! How can I help you today?' },
          { role: 'user', content: 'Hi, I would like to book a cleaning for tomorrow.' },
          { role: 'assistant', content: 'Of course! Can I get your name please?' },
          { role: 'user', content: 'It is Mark Reynolds.' },
          { role: 'assistant', content: 'Great Mark — I have you booked for a Routine Cleaning tomorrow at 10:00 AM. Anything else?' },
          { role: 'user', content: 'No that is perfect, thank you!' },
        ]),
        created_at: tsDaysAgo(0, 14, 12),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_phone: '+17345550102',
        call_sid: 'CA_demo_dental_002',
        call_duration: 47,
        intent: 'question',
        resolved: true,
        transcript: JSON.stringify([
          { role: 'assistant', content: 'Thanks for calling Lakeside Dental Studio! How can I help you today?' },
          { role: 'user', content: 'Do you take Delta Dental insurance?' },
          { role: 'assistant', content: 'Yes, we accept most major PPO dental plans including Delta Dental.' },
          { role: 'user', content: 'Perfect, thanks!' },
        ]),
        created_at: tsDaysAgo(0, 16, 3),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_phone: '+17345550103',
        call_sid: 'CA_demo_dental_003',
        call_duration: 0,
        intent: null,
        resolved: false,
        transcript: JSON.stringify([
          { role: 'assistant', content: 'Thanks for calling Lakeside Dental Studio! How can I help you today?' },
        ]),
        created_at: tsDaysAgo(0, 17, 40),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_phone: '+17345550104',
        call_sid: 'CA_demo_dental_004',
        call_duration: 118,
        intent: 'message',
        resolved: true,
        transcript: JSON.stringify([
          { role: 'assistant', content: 'Thanks for calling Lakeside Dental Studio! How can I help you today?' },
          { role: 'user', content: 'Can you have Dr. Bennett call me back about my crown?' },
          { role: 'assistant', content: 'Absolutely, I will pass that along. What is the best number to reach you?' },
          { role: 'user', content: 'This number is fine.' },
          { role: 'assistant', content: 'Got it — I have left a message for Dr. Bennett to call you back. Have a great day!' },
        ]),
        created_at: tsDaysAgo(1, 15, 20),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_phone: '+17345550105',
        call_sid: 'CA_demo_dental_005',
        call_duration: 73,
        intent: 'appointment',
        resolved: true,
        transcript: JSON.stringify([
          { role: 'assistant', content: 'Thanks for calling Lakeside Dental Studio! How can I help you today?' },
          { role: 'user', content: 'I need a whitening appointment this week.' },
          { role: 'assistant', content: 'I can book you for Teeth Whitening. Does Friday at 1:00 PM work?' },
          { role: 'user', content: 'Yes that works.' },
          { role: 'assistant', content: 'You are all set! See you Friday.' },
        ]),
        created_at: tsDaysAgo(2, 18, 5),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_phone: '+17345550106',
        call_sid: 'CA_demo_dental_006',
        call_duration: 35,
        intent: 'question',
        resolved: true,
        transcript: JSON.stringify([
          { role: 'assistant', content: 'Thanks for calling Lakeside Dental Studio! How can I help you today?' },
          { role: 'user', content: 'What are your hours on Friday?' },
          { role: 'assistant', content: 'On Fridays we are open from 8:00 AM to 4:00 PM.' },
        ]),
        created_at: tsDaysAgo(3, 16, 30),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_phone: '+17345550107',
        call_sid: 'CA_demo_dental_007',
        call_duration: 0,
        intent: null,
        resolved: false,
        transcript: JSON.stringify([]),
        created_at: tsDaysAgo(4, 19, 10),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_phone: '+17345550108',
        call_sid: 'CA_demo_dental_008',
        call_duration: 64,
        intent: 'appointment',
        resolved: true,
        transcript: JSON.stringify([
          { role: 'assistant', content: 'Thanks for calling Lakeside Dental Studio! How can I help you today?' },
          { role: 'user', content: 'My tooth is killing me, can I come in today?' },
          { role: 'assistant', content: 'I am sorry to hear that. I have an Emergency Visit slot open at 3:30 PM today. Shall I book it?' },
          { role: 'user', content: 'Yes please!' },
          { role: 'assistant', content: 'Done — see you at 3:30 PM. Hang in there!' },
        ]),
        created_at: tsDaysAgo(5, 14, 45),
      },
    ]);

    // ---- Appointments: today, upcoming, plus past completed/cancelled ----
    await queryInterface.bulkInsert('appointments', [
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Mark Reynolds',
        caller_phone: '+17345550101',
        service: 'Routine Cleaning',
        appointment_date: detroitDateStr(0),
        appointment_time: '10:00:00',
        notes: 'New patient, requested morning slot.',
        status: 'booked',
        created_at: tsDaysAgo(0, 14, 13),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Emily Carter',
        caller_phone: '+17345550108',
        service: 'Emergency Visit',
        appointment_date: detroitDateStr(0),
        appointment_time: '15:30:00',
        notes: 'Severe tooth pain — urgent.',
        status: 'booked',
        created_at: tsDaysAgo(5, 14, 46),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Jason Lee',
        caller_phone: '+17345550105',
        service: 'Teeth Whitening',
        appointment_date: detroitDateStr(2),
        appointment_time: '13:00:00',
        notes: null,
        status: 'booked',
        created_at: tsDaysAgo(2, 18, 6),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Priya Nair',
        caller_phone: '+17345550110',
        service: 'Cavity Filling',
        appointment_date: detroitDateStr(3),
        appointment_time: '11:30:00',
        notes: 'Lower left molar.',
        status: 'booked',
        created_at: tsDaysAgo(1, 13, 0),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Robert King',
        caller_phone: '+17345550111',
        service: 'Routine Cleaning',
        appointment_date: detroitDateStr(-3),
        appointment_time: '09:00:00',
        notes: null,
        status: 'completed',
        created_at: tsDaysAgo(6, 12, 0),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Anna Whitfield',
        caller_phone: '+17345550112',
        service: 'Teeth Whitening',
        appointment_date: detroitDateStr(-2),
        appointment_time: '14:00:00',
        notes: 'Called to cancel — rescheduling later.',
        status: 'cancelled',
        created_at: tsDaysAgo(5, 11, 0),
      },
    ]);

    // ---- Messages: a few unread, a couple read ----
    await queryInterface.bulkInsert('messages', [
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'David Brooks',
        caller_phone: '+17345550104',
        message_content: 'Please have Dr. Bennett call me back about my crown — it feels loose.',
        is_read: false,
        created_at: tsDaysAgo(1, 15, 22),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Lisa Monroe',
        caller_phone: '+17345550120',
        message_content: 'Wanted to confirm my appointment is still on for next Tuesday.',
        is_read: false,
        created_at: tsDaysAgo(0, 16, 50),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Tom Hargrove',
        caller_phone: '+17345550121',
        message_content: 'Do you have any openings for a cleaning this Saturday?',
        is_read: false,
        created_at: tsDaysAgo(0, 18, 15),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Grace Liu',
        caller_phone: '+17345550122',
        message_content: 'Thank you for fitting me in yesterday, the team was wonderful!',
        is_read: true,
        created_at: tsDaysAgo(2, 13, 30),
      },
      {
        id: queryInterface.sequelize.literal('gen_random_uuid()'),
        business_id: BUSINESS_ID,
        caller_name: 'Michael Stone',
        caller_phone: '+17345550123',
        message_content: 'Can you email me an itemized receipt for my last visit?',
        is_read: true,
        created_at: tsDaysAgo(4, 10, 5),
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('messages', { business_id: BUSINESS_ID });
    await queryInterface.bulkDelete('appointments', { business_id: BUSINESS_ID });
    await queryInterface.bulkDelete('call_logs', { business_id: BUSINESS_ID });
    await queryInterface.bulkDelete('business_profiles', { id: PROFILE_ID });
    await queryInterface.bulkDelete('businesses', { id: BUSINESS_ID });
  },
};
