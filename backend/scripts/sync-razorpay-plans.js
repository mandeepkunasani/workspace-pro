/* eslint-disable no-console */
// Creates Razorpay plans for every paid plan/cycle that doesn't have one yet and stores the IDs.
// Run once after seeding (and again after changing a price in the admin panel):  npm run razorpay:sync
require('dotenv').config({ quiet: true });
const prisma = require('../src/config/prisma');
const { syncRazorpayPlans } = require('../src/services/billing.service');

syncRazorpayPlans()
  .then((created) => {
    if (!created.length) console.log('All paid plans already have Razorpay plan IDs.');
    created.forEach((c) => console.log(`Created ${c.plan} ${c.cycle}: ${c.razorpayPlanId}`));
  })
  .catch((e) => { console.error('Sync failed:', e.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
