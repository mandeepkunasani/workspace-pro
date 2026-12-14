const { api, prisma, resetDb, createUser, createWorkspace, givePlan, PASSWORD } = require('./helpers');

let admin, alice, bob;
beforeEach(async () => {
  await resetDb();
  admin = await createUser({ role: 'ADMIN', name: 'Root' });
  alice = await createUser({ name: 'Alice Johnson', email: 'alice@corp.dev' });
  bob = await createUser({ name: 'Bob Stone', email: 'bob@corp.dev' });
});
afterAll(() => prisma.$disconnect());

test('every admin endpoint rejects non-admins server-side', async () => {
  const paths = ['/analytics', '/users', `/users/${bob.user.id}`, '/subscriptions', '/transactions', '/plans', '/workspaces', '/activity', '/reports?type=users'];
  for (const p of paths) {
    expect((await api().get(`/api/admin${p}`).set(alice.auth)).status).toBe(403);
    expect((await api().get(`/api/admin${p}`)).status).toBe(401);
  }
  expect((await api().post(`/api/admin/users/${bob.user.id}/block`).set(alice.auth)).status).toBe(403);
});

test('search and filter users', async () => {
  await givePlan(alice.user, 'PRO');
  const search = await api().get('/api/admin/users?search=alice').set(admin.auth);
  expect(search.body.items.map((u) => u.email)).toEqual(['alice@corp.dev']);
  expect(search.body.items[0].plan).toBe('PRO');
  const pro = await api().get('/api/admin/users?plan=PRO').set(admin.auth);
  expect(pro.body.total).toBe(1);
  const admins = await api().get('/api/admin/users?role=ADMIN').set(admin.auth);
  expect(admins.body.items[0].id).toBe(admin.user.id);
});

test('block cuts off access immediately; unblock restores it', async () => {
  expect((await api().post(`/api/admin/users/${bob.user.id}/block`).set(admin.auth)).status).toBe(200);
  expect((await api().get('/api/auth/me').set(bob.auth)).status).toBe(403);
  expect((await api().post('/api/auth/login').send({ email: 'bob@corp.dev', password: PASSWORD })).status).toBe(403);
  expect((await api().get('/api/admin/users?status=blocked').set(admin.auth)).body.total).toBe(1);
  await api().post(`/api/admin/users/${bob.user.id}/unblock`).set(admin.auth);
  expect((await api().post('/api/auth/login').send({ email: 'bob@corp.dev', password: PASSWORD })).status).toBe(200);
  expect((await api().post(`/api/admin/users/${admin.user.id}/block`).set(admin.auth)).status).toBe(400);
});

test('platform analytics are computed from the database', async () => {
  await givePlan(alice.user, 'PRO');
  await prisma.paymentTransaction.create({ data: { userId: alice.user.id, amount: 79900, status: 'CAPTURED', razorpayPaymentId: 'pay_A1' } });
  await prisma.paymentTransaction.create({ data: { userId: bob.user.id, amount: 50000, status: 'FAILED', razorpayPaymentId: 'pay_B1' } });
  const ws = await createWorkspace(alice);
  await api().post(`/api/workspaces/${ws.id}/projects`).set(alice.auth).send({ name: 'Platform project' });
  const res = await api().get('/api/admin/analytics').set(admin.auth);
  expect(res.body.stats).toMatchObject({ totalUsers: 3, activeSubscriptions: 1, mrr: 79900, totalRevenue: 79900, totalWorkspaces: 1, totalProjects: 1, activeWorkspaces: 1 });
  expect(res.body.revenue).toHaveLength(12);
  expect(res.body.revenue.at(-1).revenue).toBe(79900);
  expect(res.body.userGrowth.at(-1).totalUsers).toBe(3);
});

test('editing a plan price clears its Razorpay plan id (Razorpay plans are immutable)', async () => {
  const pro = await prisma.plan.findUnique({ where: { code: 'PRO' } });
  const res = await api().patch(`/api/admin/plans/${pro.id}`).set(admin.auth).send({ priceMonthly: 99900, maxMembers: 30 });
  expect(res.body.plan).toMatchObject({ priceMonthly: 99900, maxMembers: 30, razorpayPlanIdMonthly: null, razorpayPlanIdYearly: 'plan_PRO_Y' });
  const free = await prisma.plan.findUnique({ where: { code: 'FREE' } });
  expect((await api().patch(`/api/admin/plans/${free.id}`).set(admin.auth).send({ priceMonthly: 100 })).status).toBe(400);
});

test('transactions, subscriptions, workspace activity and CSV reports', async () => {
  await givePlan(alice.user, 'PRO');
  await prisma.paymentTransaction.create({ data: { userId: alice.user.id, amount: 79900, status: 'CAPTURED', razorpayPaymentId: 'pay_C1' } });
  const ws = await createWorkspace(alice);
  expect((await api().get('/api/admin/transactions?status=CAPTURED').set(admin.auth)).body).toMatchObject({ total: 1, capturedTotal: 79900 });
  expect((await api().get('/api/admin/subscriptions?plan=PRO').set(admin.auth)).body.total).toBe(1);
  expect((await api().get('/api/admin/workspaces').set(admin.auth)).body.items[0]).toMatchObject({ id: ws.id, lastActivityAt: expect.any(String) });
  expect((await api().get(`/api/admin/activity?workspaceId=${ws.id}`).set(admin.auth)).body.total).toBeGreaterThan(0);

  await prisma.user.update({ where: { id: bob.user.id }, data: { name: '=HYPERLINK("http://evil")' } });
  const csv = await api().get('/api/admin/reports?type=users').set(admin.auth);
  expect(csv.headers['content-type']).toContain('text/csv');
  expect(csv.text).toContain('alice@corp.dev');
  expect(csv.text).toContain(`"'=HYPERLINK(""http://evil"")"`); // formula injection neutralised
  const tx = await api().get('/api/admin/reports?type=transactions').set(admin.auth);
  expect(tx.text).toContain('799.00');
});
