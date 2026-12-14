const { api, prisma, resetDb, createUser, createWorkspace, givePlan } = require('./helpers');

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('workspace permissions', () => {
  let owner, admin, member, viewer, outsider, ws;
  beforeEach(async () => {
    [owner, admin, member, viewer, outsider] = await Promise.all([createUser(), createUser(), createUser(), createUser(), createUser()]);
    await givePlan(owner.user, 'PRO');
    ws = await createWorkspace(owner, [[admin, 'ADMIN'], [member, 'MEMBER'], [viewer, 'VIEWER']]);
  });

  test('non-members get 404 for every workspace endpoint (no ID probing)', async () => {
    for (const path of ['', '/members', '/projects', '/activity', '/analytics']) {
      expect((await api().get(`/api/workspaces/${ws.id}${path}`).set(outsider.auth)).status).toBe(404);
    }
    expect((await api().patch(`/api/workspaces/${ws.id}`).set(outsider.auth).send({ name: 'Hacked' })).status).toBe(404);
  });

  test('role hierarchy is enforced for workspace changes', async () => {
    expect((await api().get(`/api/workspaces/${ws.id}`).set(viewer.auth)).status).toBe(200);
    expect((await api().patch(`/api/workspaces/${ws.id}`).set(member.auth).send({ name: 'Nope' })).status).toBe(403);
    expect((await api().patch(`/api/workspaces/${ws.id}`).set(admin.auth).send({ name: 'Renamed' })).status).toBe(200);
    expect((await api().delete(`/api/workspaces/${ws.id}`).set(admin.auth)).status).toBe(403);
    expect((await api().delete(`/api/workspaces/${ws.id}`).set(owner.auth)).status).toBe(200);
    expect(await prisma.workspace.count()).toBe(0);
  });

  test('viewers are read-only; members can create projects and tasks; only admins delete projects', async () => {
    expect((await api().post(`/api/workspaces/${ws.id}/projects`).set(viewer.auth).send({ name: 'Viewer project' })).status).toBe(403);
    const p = await api().post(`/api/workspaces/${ws.id}/projects`).set(member.auth).send({ name: 'Member project' });
    expect(p.status).toBe(201);
    expect((await api().post(`/api/projects/${p.body.project.id}/tasks`).set(viewer.auth).send({ title: 'x' })).status).toBe(403);
    expect((await api().post(`/api/projects/${p.body.project.id}/tasks`).set(member.auth).send({ title: 'x' })).status).toBe(201);
    expect((await api().get(`/api/projects/${p.body.project.id}`).set(outsider.auth)).status).toBe(404);
    expect((await api().delete(`/api/projects/${p.body.project.id}`).set(member.auth)).status).toBe(403);
    expect((await api().delete(`/api/projects/${p.body.project.id}`).set(admin.auth)).status).toBe(200);
  });

  test('member management rules: only the owner manages admins; the owner is untouchable', async () => {
    const members = (await api().get(`/api/workspaces/${ws.id}/members`).set(owner.auth)).body.items;
    const id = (u) => members.find((m) => m.userId === u.user.id).id;

    expect((await api().patch(`/api/workspaces/${ws.id}/members/${id(member)}`).set(member.auth).send({ role: 'VIEWER' })).status).toBe(403);
    expect((await api().patch(`/api/workspaces/${ws.id}/members/${id(member)}`).set(admin.auth).send({ role: 'VIEWER' })).status).toBe(200);
    expect((await api().patch(`/api/workspaces/${ws.id}/members/${id(member)}`).set(admin.auth).send({ role: 'ADMIN' })).status).toBe(403);
    expect((await api().delete(`/api/workspaces/${ws.id}/members/${id(owner)}`).set(admin.auth)).status).toBe(403);
    expect((await api().patch(`/api/workspaces/${ws.id}/members/${id(admin)}`).set(owner.auth).send({ role: 'MEMBER' })).status).toBe(200);
    expect((await api().delete(`/api/workspaces/${ws.id}/members/${id(viewer)}`).set(owner.auth)).status).toBe(200);
    expect((await api().get(`/api/workspaces/${ws.id}`).set(viewer.auth)).status).toBe(404);
    // the removed member gets a notification
    expect(await prisma.notification.count({ where: { userId: viewer.user.id, type: 'member.removed' } })).toBe(1);
  });

  test('members can leave; the owner cannot', async () => {
    expect((await api().post(`/api/workspaces/${ws.id}/leave`).set(member.auth)).status).toBe(200);
    expect((await api().post(`/api/workspaces/${ws.id}/leave`).set(owner.auth)).status).toBe(400);
  });

  test('activity history records actions', async () => {
    await api().post(`/api/workspaces/${ws.id}/projects`).set(member.auth).send({ name: 'Logged' });
    const res = await api().get(`/api/workspaces/${ws.id}/activity`).set(viewer.auth);
    expect(res.body.items.map((a) => a.action)).toEqual(expect.arrayContaining(['project.created', 'workspace.created']));
  });
});

describe('invitations', () => {
  test('invite → notification → accept by token adds the member', async () => {
    const owner = await createUser();
    const invitee = await createUser({ email: 'invitee@test.dev' });
    const ws = await createWorkspace(owner);
    const res = await api().post(`/api/workspaces/${ws.id}/invitations`).set(owner.auth).send({ email: 'Invitee@test.dev', role: 'MEMBER' });
    expect(res.status).toBe(201);
    expect(res.body.invitation.tokenHash).toBeUndefined();
    expect(await prisma.notification.count({ where: { userId: invitee.user.id, type: 'invitation.received' } })).toBe(1);

    const mine = await api().get('/api/invitations').set(invitee.auth);
    expect(mine.body.items).toHaveLength(1);

    const stranger = await createUser();
    expect((await api().post(`/api/invitations/token/${res.body.token}/accept`).set(stranger.auth)).status).toBe(404);

    expect((await api().post(`/api/invitations/token/${res.body.token}/accept`).set(invitee.auth)).status).toBe(200);
    const m = await prisma.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId: ws.id, userId: invitee.user.id } } });
    expect(m.role).toBe('MEMBER');
    expect((await api().post(`/api/invitations/token/${res.body.token}/accept`).set(invitee.auth)).status).toBe(400);
    expect(await prisma.notification.count({ where: { userId: owner.user.id, type: 'invitation.accepted' } })).toBe(1);
  });

  test('reject, duplicate-member and permission checks', async () => {
    const owner = await createUser();
    const admin = await createUser();
    const member = await createUser();
    const invitee = await createUser({ email: 'rej@test.dev' });
    await givePlan(owner.user, 'PRO'); // Free plan seats (3) would already be full
    const ws = await createWorkspace(owner, [[admin, 'ADMIN'], [member, 'MEMBER']]);
    expect((await api().post(`/api/workspaces/${ws.id}/invitations`).set(member.auth).send({ email: 'x@test.dev' })).status).toBe(403);
    expect((await api().post(`/api/workspaces/${ws.id}/invitations`).set(admin.auth).send({ email: 'y@test.dev', role: 'ADMIN' })).status).toBe(403);
    expect((await api().post(`/api/workspaces/${ws.id}/invitations`).set(owner.auth).send({ email: member.user.email })).status).toBe(409);

    const inv = await api().post(`/api/workspaces/${ws.id}/invitations`).set(admin.auth).send({ email: 'rej@test.dev' });
    expect((await api().post(`/api/invitations/${inv.body.invitation.id}/reject`).set(invitee.auth)).status).toBe(200);
    expect(await prisma.workspaceMember.count({ where: { workspaceId: ws.id, userId: invitee.user.id } })).toBe(0);
  });

  test('unverified users cannot accept invitations', async () => {
    const owner = await createUser();
    const invitee = await createUser({ email: 'unv@test.dev', emailVerified: false });
    const ws = await createWorkspace(owner);
    const inv = await api().post(`/api/workspaces/${ws.id}/invitations`).set(owner.auth).send({ email: 'unv@test.dev' });
    expect((await api().post(`/api/invitations/${inv.body.invitation.id}/accept`).set(invitee.auth)).status).toBe(403);
  });
});

describe('plan limits', () => {
  test('Free plan: one workspace, three projects, three seats', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const second = await api().post('/api/workspaces').set(owner.auth).send({ name: 'Second' });
    expect(second.status).toBe(402);
    expect(second.body.error.code).toBe('PLAN_LIMIT');

    for (let i = 0; i < 3; i++) expect((await api().post(`/api/workspaces/${ws.id}/projects`).set(owner.auth).send({ name: `P${i}` })).status).toBe(201);
    expect((await api().post(`/api/workspaces/${ws.id}/projects`).set(owner.auth).send({ name: 'P4' })).status).toBe(402);

    expect((await api().post(`/api/workspaces/${ws.id}/invitations`).set(owner.auth).send({ email: 'a1@test.dev' })).status).toBe(201);
    expect((await api().post(`/api/workspaces/${ws.id}/invitations`).set(owner.auth).send({ email: 'a2@test.dev' })).status).toBe(201);
    expect((await api().post(`/api/workspaces/${ws.id}/invitations`).set(owner.auth).send({ email: 'a3@test.dev' })).status).toBe(402);
  });

  test('upgrading lifts the limits; a halted subscription falls back to Free', async () => {
    const owner = await createUser();
    await createWorkspace(owner);
    const sub = await givePlan(owner.user, 'PRO');
    expect((await api().post('/api/workspaces').set(owner.auth).send({ name: 'Second' })).status).toBe(201);
    await prisma.subscription.update({ where: { id: sub.id }, data: { status: 'HALTED' } });
    expect((await api().post('/api/workspaces').set(owner.auth).send({ name: 'Third' })).status).toBe(402);
  });

  test('basic vs advanced analytics depends on the owner plan; chat is a paid feature', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const basic = await api().get(`/api/workspaces/${ws.id}/analytics`).set(owner.auth);
    expect(basic.body.advanced).toBeNull();
    expect((await api().post(`/api/workspaces/${ws.id}/chat`).set(owner.auth).send({ body: 'hi' })).status).toBe(402);
    await givePlan(owner.user, 'PRO');
    const adv = await api().get(`/api/workspaces/${ws.id}/analytics`).set(owner.auth);
    expect(adv.body.advanced.throughput.length).toBeGreaterThanOrEqual(30);
    expect((await api().post(`/api/workspaces/${ws.id}/chat`).set(owner.auth).send({ body: 'hi' })).status).toBe(201);
  });
});
