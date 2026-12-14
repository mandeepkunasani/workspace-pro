const http = require('http');
const { io: ioc } = require('socket.io-client');
const { app, prisma, resetDb, createUser, createWorkspace, givePlan, api } = require('./helpers');
const initSockets = require('../src/sockets');
const realtime = require('../src/services/realtime');

let server, url, owner, member, outsider, ws;
const connect = (token) => new Promise((resolve, reject) => {
  const s = ioc(url, { auth: { token }, transports: ['websocket'], reconnection: false });
  s.on('connect', () => resolve(s));
  s.on('connect_error', (e) => { s.close(); reject(e); });
});
const once = (s, ev) => new Promise((r) => s.once(ev, r));
const emitAck = (s, ev, payload) => new Promise((r) => s.emit(ev, payload, r));

beforeAll(async () => {
  server = http.createServer(app);
  initSockets(server);
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}`;
});
afterAll(async () => {
  realtime.getIO().close();
  await new Promise((r) => server.close(r));
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDb();
  [owner, member, outsider] = await Promise.all([createUser({ name: 'Owner' }), createUser({ name: 'Member' }), createUser()]);
  await givePlan(owner.user, 'PRO');
  ws = await createWorkspace(owner, [[member, 'MEMBER']]);
});

test('connections without a valid token are refused', async () => {
  await expect(connect('not-a-token')).rejects.toThrow('UNAUTHORIZED');
  await expect(connect(undefined)).rejects.toThrow('UNAUTHORIZED');
});

test('only members can join a workspace room and send chat', async () => {
  const s = await connect(outsider.token);
  expect(await emitAck(s, 'workspace:join', ws.id)).toMatchObject({ ok: false });
  expect(await emitAck(s, 'chat:send', { workspaceId: ws.id, body: 'sneaky' })).toMatchObject({ ok: false });
  expect(await prisma.chatMessage.count()).toBe(0);
  s.close();
});

test('chat messages are persisted and broadcast to workspace members', async () => {
  const a = await connect(owner.token);
  const b = await connect(member.token);
  expect(await emitAck(a, 'workspace:join', ws.id)).toEqual({ ok: true });
  expect(await emitAck(b, 'workspace:join', ws.id)).toEqual({ ok: true });
  const received = once(b, 'chat:message');
  const ack = await emitAck(a, 'chat:send', { workspaceId: ws.id, body: 'Hello team' });
  expect(ack.ok).toBe(true);
  expect((await received).body).toBe('Hello team');
  expect(await prisma.chatMessage.count({ where: { workspaceId: ws.id } })).toBe(1);
  a.close(); b.close();
});

test('task assignment pushes a real-time notification and a task event', async () => {
  const b = await connect(member.token);
  await emitAck(b, 'workspace:join', ws.id);
  const project = (await api().post(`/api/workspaces/${ws.id}/projects`).set(owner.auth).send({ name: 'RT' })).body.project;
  const notif = once(b, 'notification:new');
  const taskEvent = once(b, 'task:created');
  await api().post(`/api/projects/${project.id}/tasks`).set(owner.auth).send({ title: 'Live task', assigneeId: member.user.id });
  expect((await notif).type).toBe('task.assigned');
  expect((await taskEvent).title).toBe('Live task');
  b.close();
});

test('removed members are evicted from the workspace room', async () => {
  const b = await connect(member.token);
  await emitAck(b, 'workspace:join', ws.id);
  const removed = once(b, 'workspace:removed');
  const memberRow = await prisma.workspaceMember.findFirst({ where: { workspaceId: ws.id, userId: member.user.id } });
  await api().delete(`/api/workspaces/${ws.id}/members/${memberRow.id}`).set(owner.auth);
  await removed;
  let leaked = false;
  b.on('chat:message', () => { leaked = true; });
  await api().post(`/api/workspaces/${ws.id}/chat`).set(owner.auth).send({ body: 'secret' });
  await new Promise((r) => setTimeout(r, 200));
  expect(leaked).toBe(false);
  b.close();
});
