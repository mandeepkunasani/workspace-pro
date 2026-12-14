const { api, prisma, resetDb, createUser, outbox, PASSWORD } = require('./helpers');
const auth = require('../src/services/auth.service');

const tokenFromOutbox = (subject) => new URL(outbox.filter((m) => m.subject.includes(subject)).at(-1).cta.url).searchParams.get('token');
const refreshCookie = (res) => res.headers['set-cookie'].find((c) => c.startsWith('wsp_rt=')).split(';')[0];

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('signup & login', () => {
  test('signup hashes the password, sets an httpOnly refresh cookie and sends a verification email', async () => {
    const res = await api().post('/api/auth/signup').send({ name: 'Asha', email: 'Asha@Example.com', password: 'Str0ngPass' });
    expect(res.status).toBe(201);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.email).toBe('asha@example.com');
    expect(res.body.user.emailVerified).toBe(false);
    expect(res.body.user.passwordHash).toBeUndefined();
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('wsp_rt='));
    expect(cookie).toMatch(/HttpOnly/);
    const db = await prisma.user.findUnique({ where: { email: 'asha@example.com' } });
    expect(db.passwordHash).not.toContain('Str0ngPass');
    expect(db.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(outbox.some((m) => m.subject === 'Verify your email address')).toBe(true);
  });

  test('rejects weak passwords and duplicate emails', async () => {
    expect((await api().post('/api/auth/signup').send({ name: 'A B', email: 'a@b.co', password: 'weak' })).status).toBe(400);
    await api().post('/api/auth/signup').send({ name: 'A B', email: 'dup@b.co', password: 'Str0ngPass' });
    const dup = await api().post('/api/auth/signup').send({ name: 'A B', email: 'DUP@b.co', password: 'Str0ngPass' });
    expect(dup.status).toBe(409);
  });

  test('login succeeds with correct credentials and fails generically otherwise', async () => {
    const { user } = await createUser({ email: 'login@test.dev' });
    expect((await api().post('/api/auth/login').send({ email: 'login@test.dev', password: PASSWORD })).status).toBe(200);
    const wrong = await api().post('/api/auth/login').send({ email: 'login@test.dev', password: 'nope' });
    const unknown = await api().post('/api/auth/login').send({ email: 'ghost@test.dev', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
    expect(user.id).toBeTruthy();
  });

  test('protected routes require a valid access token', async () => {
    expect((await api().get('/api/auth/me')).status).toBe(401);
    expect((await api().get('/api/auth/me').set('Authorization', 'Bearer garbage')).status).toBe(401);
    const { auth: h } = await createUser();
    expect((await api().get('/api/auth/me').set(h)).status).toBe(200);
  });

  test('blocked users cannot log in or use existing tokens', async () => {
    const u = await createUser({ email: 'blocked@test.dev' });
    await prisma.user.update({ where: { id: u.user.id }, data: { isBlocked: true } });
    expect((await api().post('/api/auth/login').send({ email: 'blocked@test.dev', password: PASSWORD })).status).toBe(403);
    expect((await api().get('/api/auth/me').set(u.auth)).status).toBe(403);
  });
});

describe('email verification & password reset', () => {
  test('verification link marks the email verified and cannot be reused', async () => {
    await api().post('/api/auth/signup').send({ name: 'Ver', email: 'ver@test.dev', password: 'Str0ngPass' });
    const token = tokenFromOutbox('Verify');
    const res = await api().post('/api/auth/verify-email').send({ token });
    expect(res.status).toBe(200);
    expect(res.body.user.emailVerified).toBe(true);
    expect((await api().post('/api/auth/verify-email').send({ token })).status).toBe(400);
  });

  test('forgot password does not reveal whether an account exists', async () => {
    const a = await api().post('/api/auth/forgot-password').send({ email: 'nobody@test.dev' });
    expect(a.status).toBe(200);
    expect(outbox).toHaveLength(0);
  });

  test('reset password changes the password and signs out every session', async () => {
    await createUser({ email: 'reset@test.dev' });
    const login = await api().post('/api/auth/login').send({ email: 'reset@test.dev', password: PASSWORD });
    const cookie = refreshCookie(login);
    await api().post('/api/auth/forgot-password').send({ email: 'reset@test.dev' });
    const token = tokenFromOutbox('Reset');
    expect((await api().post('/api/auth/reset-password').send({ token, password: 'N3wPassword' })).status).toBe(200);
    expect((await api().post('/api/auth/refresh').set('Cookie', cookie)).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email: 'reset@test.dev', password: PASSWORD })).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email: 'reset@test.dev', password: 'N3wPassword' })).status).toBe(200);
    expect((await api().post('/api/auth/reset-password').send({ token, password: 'An0therPass' })).status).toBe(400);
  });
});

describe('refresh tokens', () => {
  test('refresh rotates the token; a replayed old token revokes every session', async () => {
    await createUser({ email: 'rot@test.dev' });
    const login = await api().post('/api/auth/login').send({ email: 'rot@test.dev', password: PASSWORD });
    const first = refreshCookie(login);
    const r1 = await api().post('/api/auth/refresh').set('Cookie', first);
    expect(r1.status).toBe(200);
    const second = refreshCookie(r1);
    expect(second).not.toBe(first);

    // Simulate a replay well after the rotation grace window
    await prisma.session.updateMany({ where: { revokedAt: { not: null } }, data: { revokedAt: new Date(Date.now() - 60_000) } });
    expect((await api().post('/api/auth/refresh').set('Cookie', first)).status).toBe(401);
    expect((await api().post('/api/auth/refresh').set('Cookie', second)).status).toBe(401);
  });

  test('logout revokes the refresh token', async () => {
    await createUser({ email: 'out@test.dev' });
    const login = await api().post('/api/auth/login').send({ email: 'out@test.dev', password: PASSWORD });
    const cookie = refreshCookie(login);
    expect((await api().post('/api/auth/logout').set('Cookie', cookie)).status).toBe(200);
    expect((await api().post('/api/auth/refresh').set('Cookie', cookie)).status).toBe(401);
  });
});

describe('Google OAuth', () => {
  const fakeVerifier = (payload) => async () => ({ getPayload: () => payload });

  test('creates a verified account from a Google identity and links existing accounts by email', async () => {
    const r = await auth.googleLogin('cred', {}, fakeVerifier({ sub: 'g-123', email: 'g@test.dev', email_verified: true, name: 'Goo Gle' }));
    expect(r.user.googleId).toBe('g-123');
    expect(r.user.emailVerified).toBe(true);
    expect(r.user.passwordHash).toBeNull();

    const { user } = await createUser({ email: 'existing@test.dev', emailVerified: false });
    const linked = await auth.googleLogin('cred', {}, fakeVerifier({ sub: 'g-999', email: 'existing@test.dev', email_verified: true }));
    expect(linked.user.id).toBe(user.id);
    expect(linked.user.emailVerified).toBe(true);
  });

  test('rejects invalid or unverified Google tokens', async () => {
    await expect(auth.googleLogin('bad', {}, async () => { throw new Error('bad token'); })).rejects.toMatchObject({ status: 401 });
    await expect(auth.googleLogin('c', {}, fakeVerifier({ sub: 'x', email: 'x@test.dev', email_verified: false }))).rejects.toMatchObject({ status: 401 });
  });
});

describe('profile', () => {
  test('updates profile and changes password with the current password', async () => {
    const u = await createUser();
    const p = await api().patch('/api/users/me').set(u.auth).send({ name: 'New Name', bio: 'Hello' });
    expect(p.body.user.name).toBe('New Name');
    expect((await api().post('/api/users/me/password').set(u.auth).send({ currentPassword: 'wrong', newPassword: 'Br4ndNewPass' })).status).toBe(400);
    expect((await api().post('/api/users/me/password').set(u.auth).send({ currentPassword: PASSWORD, newPassword: 'Br4ndNewPass' })).status).toBe(200);
  });
});
