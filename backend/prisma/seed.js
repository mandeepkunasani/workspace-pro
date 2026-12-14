/* eslint-disable no-console */
// Idempotent seed: plans, demo admin, demo users and a sample workspace.
// Optional: SEED_SAMPLE_BILLING=true adds clearly-marked sample payment history (ids prefixed "pay_seed_")
// so the admin revenue charts have data before any real Razorpay test payment is made.
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const prisma = require('../src/config/prisma');
const PLANS = require('../src/config/plans');
const { slugify } = require('../src/utils/helpers');
const { nextInvoiceNumber } = require('../src/services/invoice.service');

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@workspacepro.dev';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'Demo@12345';
const SAMPLE_BILLING = ['1', 'true', 'yes'].includes(String(process.env.SEED_SAMPLE_BILLING).toLowerCase());

const daysAgo = (d) => new Date(Date.now() - d * 864e5);
const daysFromNow = (d) => new Date(Date.now() + d * 864e5);

async function upsertUser({ email, name, role = 'USER', password, createdAt }) {
  const passwordHash = await bcrypt.hash(password, 12);
  return prisma.user.upsert({
    where: { email },
    update: { role },
    create: { email, name, role, passwordHash, emailVerified: true, createdAt, lastLoginAt: daysAgo(Math.floor(Math.random() * 5)) },
  });
}

async function main() {
  console.log('Seeding plans…');
  for (const p of PLANS) {
    await prisma.plan.upsert({
      where: { code: p.code },
      update: {}, // keep admin edits on re-seed
      create: p,
    });
  }
  const plans = Object.fromEntries((await prisma.plan.findMany()).map((p) => [p.code, p]));

  console.log('Seeding users…');
  const admin = await upsertUser({ email: ADMIN_EMAIL, name: 'Platform Admin', role: 'ADMIN', password: ADMIN_PASSWORD, createdAt: daysAgo(330) });
  const people = [
    ['priya@workspacepro.dev', 'Priya Sharma', 300], ['arjun@workspacepro.dev', 'Arjun Mehta', 240],
    ['kavya@workspacepro.dev', 'Kavya Reddy', 190], ['rahul@workspacepro.dev', 'Rahul Verma', 150],
    ['sneha@workspacepro.dev', 'Sneha Iyer', 110], ['vikram@workspacepro.dev', 'Vikram Nair', 75],
    ['ananya@workspacepro.dev', 'Ananya Das', 40], ['rohan@workspacepro.dev', 'Rohan Gupta', 12],
  ];
  const users = [];
  for (const [email, name, age] of people) users.push(await upsertUser({ email, name, password: DEMO_PASSWORD, createdAt: daysAgo(age) }));
  const [priya, arjun, kavya, rahul, sneha, vikram] = users;

  if (await prisma.workspace.findFirst({ where: { ownerId: priya.id } })) {
    console.log('Demo workspace already exists — skipping demo content.');
    return summary();
  }

  console.log('Seeding demo subscription (Pro, seeded — not linked to Razorpay)…');
  const sub = await prisma.subscription.create({
    data: {
      userId: priya.id, planId: plans.PRO.id, billingCycle: 'MONTHLY', status: 'ACTIVE',
      currentPeriodStart: daysAgo(10), currentPeriodEnd: daysFromNow(20), createdAt: daysAgo(160),
    },
  });

  console.log('Seeding workspace, projects and tasks…');
  const ws = await prisma.workspace.create({
    data: {
      name: 'Acme Product Studio', slug: slugify('Acme Product Studio'), description: 'Product, design and engineering for the Acme launch.', ownerId: priya.id, createdAt: daysAgo(160),
      members: { create: [
        { userId: priya.id, role: 'OWNER', joinedAt: daysAgo(160) }, { userId: arjun.id, role: 'ADMIN', joinedAt: daysAgo(150) },
        { userId: kavya.id, role: 'MEMBER', joinedAt: daysAgo(120) }, { userId: rahul.id, role: 'MEMBER', joinedAt: daysAgo(90) },
        { userId: sneha.id, role: 'VIEWER', joinedAt: daysAgo(60) },
      ] },
    },
  });
  await prisma.workspace.create({
    data: { name: 'Marketing Hub', slug: slugify('Marketing Hub'), description: 'Campaigns and content calendar.', ownerId: priya.id, members: { create: [{ userId: priya.id, role: 'OWNER' }, { userId: vikram.id, role: 'MEMBER' }] } },
  });
  await prisma.invitation.create({
    data: { workspaceId: ws.id, email: 'ananya@workspacepro.dev', role: 'MEMBER', invitedById: priya.id, tokenHash: `seed-${Date.now()}`, expiresAt: daysFromNow(6) },
  });

  const projectDefs = [
    { name: 'Website Redesign', color: '#6366f1', description: 'New marketing site with a refreshed brand system.', deadline: daysFromNow(21) },
    { name: 'Mobile App v2', color: '#10b981', description: 'Offline mode, push notifications and the new onboarding flow.', deadline: daysFromNow(45) },
    { name: 'Q1 Launch Campaign', color: '#f59e0b', description: 'Go-to-market plan for the January launch.', deadline: daysFromNow(10) },
    { name: 'Customer Research', color: '#ec4899', description: 'Interviews and synthesis for the 2027 roadmap.', status: 'COMPLETED', deadline: daysAgo(5) },
  ];
  const taskTitles = {
    'Website Redesign': ['Audit current site analytics', 'Define information architecture', 'Design homepage hero', 'Build component library', 'Write pricing page copy', 'Implement responsive nav', 'Set up CMS integration', 'Accessibility review', 'Performance budget & Lighthouse pass', 'Launch checklist'],
    'Mobile App v2': ['Offline sync spike', 'Push notification service', 'Onboarding screens', 'Crash reporting setup', 'App store screenshots', 'Beta tester recruitment', 'Dark mode polish', 'Settings screen refactor'],
    'Q1 Launch Campaign': ['Positioning workshop', 'Launch video script', 'Press kit', 'Email nurture sequence', 'Partner outreach list', 'Paid social creatives'],
    'Customer Research': ['Recruit 12 interviewees', 'Interview guide', 'Run interviews', 'Affinity mapping', 'Research readout deck'],
  };
  const team = [priya, arjun, kavya, rahul];
  const priorities = ['LOW', 'MEDIUM', 'MEDIUM', 'HIGH', 'URGENT'];

  for (const [pi, def] of projectDefs.entries()) {
    const project = await prisma.project.create({ data: { ...def, workspaceId: ws.id, createdById: priya.id, createdAt: daysAgo(150 - pi * 20) } });
    await prisma.activityLog.create({ data: { workspaceId: ws.id, projectId: project.id, actorId: priya.id, action: 'project.created', entityType: 'project', entityId: project.id, metadata: { name: def.name }, createdAt: daysAgo(150 - pi * 20) } });
    const titles = taskTitles[def.name];
    for (const [i, title] of titles.entries()) {
      const done = def.status === 'COMPLETED' || i < Math.floor(titles.length * 0.45);
      const inProgress = !done && i < Math.floor(titles.length * 0.7);
      const status = done ? 'COMPLETED' : inProgress ? 'IN_PROGRESS' : 'TODO';
      const assignee = team[(i + pi) % team.length];
      const created = daysAgo(28 - (i % 20));
      const completedAt = done ? daysAgo(Math.max(0, 26 - i * 3 - pi)) : null;
      const task = await prisma.task.create({
        data: {
          projectId: project.id, title, status, priority: priorities[(i + pi) % priorities.length], position: (i + 1) * 1024,
          description: `${title} for ${def.name}. Acceptance criteria are tracked in the comments.`,
          dueDate: i % 3 === 0 ? daysFromNow(i - 3) : daysFromNow(i + 4), assigneeId: assignee.id, createdById: priya.id,
          completedAt, createdAt: created,
        },
      });
      await prisma.activityLog.create({ data: { workspaceId: ws.id, projectId: project.id, actorId: priya.id, action: 'task.created', entityType: 'task', entityId: task.id, metadata: { title }, createdAt: created } });
      if (completedAt) await prisma.activityLog.create({ data: { workspaceId: ws.id, projectId: project.id, actorId: assignee.id, action: 'task.completed', entityType: 'task', entityId: task.id, metadata: { title, from: 'IN_PROGRESS', to: 'COMPLETED' }, createdAt: completedAt } });
      if (i % 3 === 1) {
        await prisma.taskComment.create({ data: { taskId: task.id, authorId: team[(i + 1) % team.length].id, body: 'Picked this up — will share a draft by tomorrow.', createdAt: daysAgo(3) } });
      }
    }
  }

  const chatLines = [
    [priya, 'Morning team! Launch review is moved to Thursday 4pm.'], [arjun, 'Thanks — I\'ll update the release checklist.'],
    [kavya, 'Homepage hero v3 is in Figma, feedback welcome 🙌'], [rahul, 'Looks great. Can we try the darker gradient?'],
    [priya, 'Let\'s keep momentum — website redesign is at 50%.'],
  ];
  for (const [i, [u, body]] of chatLines.entries()) {
    await prisma.chatMessage.create({ data: { workspaceId: ws.id, authorId: u.id, body, createdAt: new Date(Date.now() - (chatLines.length - i) * 36e5) } });
  }
  await prisma.notification.createMany({ data: [
    { userId: priya.id, type: 'task.assigned', title: 'Arjun assigned you "Launch checklist"', body: 'Website Redesign', link: '/dashboard' },
    { userId: priya.id, type: 'invitation.accepted', title: 'Rahul Verma joined Acme Product Studio', link: `/workspaces/${ws.id}/members` },
  ] });

  if (SAMPLE_BILLING) {
    console.log('Seeding SAMPLE billing history (pay_seed_*)…');
    const extraSubs = [[arjun, 'ENTERPRISE', 'YEARLY', 140], [kavya, 'PRO', 'MONTHLY', 100], [rahul, 'PRO', 'YEARLY', 60], [vikram, 'PRO', 'MONTHLY', 30]];
    const allSubs = [[priya, sub, 'PRO', 'MONTHLY', 160]];
    for (const [u, code, cycle, age] of extraSubs) {
      const s = await prisma.subscription.create({ data: { userId: u.id, planId: plans[code].id, billingCycle: cycle, status: 'ACTIVE', currentPeriodStart: daysAgo(age % 30), currentPeriodEnd: daysFromNow(30 - (age % 30)), createdAt: daysAgo(age) } });
      allSubs.push([u, s, code, cycle, age]);
    }
    let n = 0;
    for (const [u, s, code, cycle, age] of allSubs) {
      const plan = plans[code];
      const amount = cycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly;
      const step = cycle === 'YEARLY' ? 365 : 30;
      for (let d = age; d >= 0; d -= step) {
        n += 1;
        const tx = await prisma.paymentTransaction.create({
          data: { userId: u.id, subscriptionId: s.id, razorpayPaymentId: `pay_seed_${String(n).padStart(6, '0')}`, amount, status: 'CAPTURED', method: ['card', 'upi', 'netbanking'][n % 3], createdAt: daysAgo(d) },
        });
        await prisma.invoice.create({ data: { number: nextInvoiceNumber(), userId: u.id, subscriptionId: s.id, transactionId: tx.id, planName: plan.name, billingCycle: cycle, amount, issuedAt: daysAgo(d), periodStart: daysAgo(d), periodEnd: daysAgo(d - step) } });
      }
    }
    await prisma.paymentTransaction.create({ data: { userId: vikram.id, razorpayPaymentId: 'pay_seed_failed01', amount: plans.PRO.priceMonthly, status: 'FAILED', method: 'card', failureReason: 'Card declined by issuing bank', createdAt: daysAgo(2) } });
  }
  return summary();

  function summary() {
    console.log('\n✔ Seed complete');
    console.log('  Admin login:  %s / %s', ADMIN_EMAIL, ADMIN_PASSWORD);
    console.log('  Demo login:   priya@workspacepro.dev / %s  (Pro plan, workspace owner)', DEMO_PASSWORD);
    console.log('  Other demo users (same password): arjun@, kavya@, rahul@, sneha@, vikram@, ananya@, rohan@workspacepro.dev');
    void admin;
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
