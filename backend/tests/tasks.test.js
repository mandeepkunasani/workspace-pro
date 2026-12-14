const { api, prisma, resetDb, createUser, createWorkspace, givePlan } = require('./helpers');

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

let owner, member, viewer, outsider, ws, project;
beforeEach(async () => {
  await resetDb();
  [owner, member, viewer, outsider] = await Promise.all([createUser({ name: 'Owner' }), createUser({ name: 'Member' }), createUser(), createUser()]);
  await givePlan(owner.user, 'PRO');
  ws = await createWorkspace(owner, [[member, 'MEMBER'], [viewer, 'VIEWER']]);
  project = (await api().post(`/api/workspaces/${ws.id}/projects`).set(owner.auth).send({ name: 'Board', deadline: '2027-01-31' })).body.project;
});
afterAll(() => prisma.$disconnect());

const newTask = (body, who = owner) => api().post(`/api/projects/${project.id}/tasks`).set(who.auth).send(body);

test('creates tasks with priority, due date, description and assignment notification', async () => {
  const res = await newTask({ title: 'Design', description: 'Hero', priority: 'HIGH', dueDate: '2027-01-10', assigneeId: member.user.id });
  expect(res.status).toBe(201);
  expect(res.body.task).toMatchObject({ title: 'Design', priority: 'HIGH', status: 'TODO', assignee: { id: member.user.id } });
  const n = await prisma.notification.findFirst({ where: { userId: member.user.id, type: 'task.assigned' } });
  expect(n.title).toContain('Design');
});

test('cannot assign tasks to non-members', async () => {
  expect((await newTask({ title: 'X', assigneeId: outsider.user.id })).status).toBe(400);
});

test('drag-and-drop move reorders within and across columns and tracks completion', async () => {
  const ids = [];
  for (const t of ['A', 'B', 'C']) ids.push((await newTask({ title: t })).body.task.id);
  // Move C to the top of TODO
  await api().post(`/api/tasks/${ids[2]}/move`).set(member.auth).send({ status: 'TODO', index: 0 });
  let list = (await api().get(`/api/projects/${project.id}/tasks`).set(viewer.auth)).body.items;
  expect(list.filter((t) => t.status === 'TODO').map((t) => t.title)).toEqual(['C', 'A', 'B']);

  // Move A to COMPLETED
  const moved = await api().post(`/api/tasks/${ids[0]}/move`).set(member.auth).send({ status: 'COMPLETED', index: 0 });
  expect(moved.body.task.status).toBe('COMPLETED');
  expect(moved.body.task.completedAt).toBeTruthy();
  const p = (await api().get(`/api/projects/${project.id}`).set(viewer.auth)).body.project;
  expect(p.progress).toBe(33);
  expect(p.taskCounts).toMatchObject({ TODO: 2, COMPLETED: 1, total: 3 });

  // Viewer cannot move
  expect((await api().post(`/api/tasks/${ids[1]}/move`).set(viewer.auth).send({ status: 'IN_PROGRESS', index: 0 })).status).toBe(403);
});

test('repeated moves into the same gap stay ordered (position rebalancing)', async () => {
  const a = (await newTask({ title: 'A' })).body.task.id;
  const b = (await newTask({ title: 'B' })).body.task.id;
  const extra = [];
  for (let i = 0; i < 60; i++) {
    const t = (await newTask({ title: `X${i}`, status: 'IN_PROGRESS' })).body.task.id;
    await api().post(`/api/tasks/${t}/move`).set(owner.auth).send({ status: 'TODO', index: 1 });
    extra.push(t);
  }
  const todo = (await api().get(`/api/projects/${project.id}/tasks`).set(owner.auth)).body.items.filter((t) => t.status === 'TODO');
  expect(todo[0].id).toBe(a);
  expect(todo.at(-1).id).toBe(b);
  expect(new Set(todo.map((t) => t.position)).size).toBe(todo.length);
});

test('comments notify the assignee; authors or admins can delete them', async () => {
  const task = (await newTask({ title: 'Discuss', assigneeId: member.user.id })).body.task;
  const c = await api().post(`/api/tasks/${task.id}/comments`).set(owner.auth).send({ body: 'Looks good' });
  expect(c.status).toBe(201);
  expect(await prisma.notification.count({ where: { userId: member.user.id, type: 'comment.created' } })).toBe(1);
  expect((await api().post(`/api/tasks/${task.id}/comments`).set(viewer.auth).send({ body: 'hi' })).status).toBe(403);
  expect((await api().delete(`/api/tasks/${task.id}/comments/${c.body.comment.id}`).set(member.auth)).status).toBe(403);
  expect((await api().delete(`/api/tasks/${task.id}/comments/${c.body.comment.id}`).set(owner.auth)).status).toBe(200);
  const full = (await api().get(`/api/tasks/${task.id}`).set(viewer.auth)).body.task;
  expect(full.comments).toHaveLength(0);
});

describe('attachments', () => {
  test('uploads a valid file, downloads it for members only, and deletes it', async () => {
    const task = (await newTask({ title: 'Files' })).body.task;
    const up = await api().post(`/api/tasks/${task.id}/attachments`).set(member.auth).attach('file', PNG, { filename: 'pixel.png', contentType: 'image/png' });
    expect(up.status).toBe(201);
    expect(up.body.attachment).toMatchObject({ fileName: 'pixel.png', size: PNG.length });

    const dl = await api().get(`/api/attachments/${up.body.attachment.id}/download`).set(viewer.auth).buffer(true);
    expect(dl.status).toBe(200);
    expect(dl.headers['content-disposition']).toContain('attachment');
    expect((await api().get(`/api/attachments/${up.body.attachment.id}/download`).set(outsider.auth)).status).toBe(404);
    expect((await api().delete(`/api/attachments/${up.body.attachment.id}`).set(member.auth)).status).toBe(200);
  });

  test('rejects disallowed types and spoofed content', async () => {
    const task = (await newTask({ title: 'Files' })).body.task;
    const exe = await api().post(`/api/tasks/${task.id}/attachments`).set(owner.auth).attach('file', Buffer.from('MZ...'), { filename: 'evil.exe', contentType: 'application/octet-stream' });
    expect(exe.status).toBe(400);
    const html = await api().post(`/api/tasks/${task.id}/attachments`).set(owner.auth).attach('file', Buffer.from('<script>'), { filename: 'x.html', contentType: 'text/html' });
    expect(html.status).toBe(400);
    const fake = await api().post(`/api/tasks/${task.id}/attachments`).set(owner.auth).attach('file', Buffer.from('not really a png'), { filename: 'fake.png', contentType: 'image/png' });
    expect(fake.status).toBe(400);
    expect(fake.body.error.message).toMatch(/does not match/);
    expect(await prisma.attachment.count()).toBe(0);
  });

  test('enforces the storage limit of the workspace owner plan', async () => {
    await prisma.subscription.deleteMany({ where: { userId: owner.user.id } });
    await prisma.plan.update({ where: { code: 'FREE' }, data: { storageMb: 10 } });
    const task = (await newTask({ title: 'Files' })).body.task;
    await prisma.attachment.create({ data: { taskId: task.id, uploadedById: owner.user.id, fileName: 'big.bin', mimeType: 'application/zip', size: 10 * 1024 * 1024, storageKey: 'seed-big' } });
    const up = await api().post(`/api/tasks/${task.id}/attachments`).set(owner.auth).attach('file', PNG, { filename: 'pixel.png', contentType: 'image/png' });
    expect(up.status).toBe(402);
  });
});

test('my tasks lists open tasks assigned to me across workspaces', async () => {
  await newTask({ title: 'Mine', assigneeId: member.user.id });
  await newTask({ title: 'Not mine' });
  const res = await api().get('/api/tasks/mine').set(member.auth);
  expect(res.body.items.map((t) => t.title)).toEqual(['Mine']);
});
