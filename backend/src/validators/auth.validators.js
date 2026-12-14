const { z, singleLine, email, password, trimmed } = require('./common');

module.exports = {
  signup: z.object({ name: singleLine(2, 80), email, password }),
  login: z.object({ email, password: z.string().min(1, 'Password is required').max(128) }),
  google: z.object({ credential: z.string().min(10).max(4096) }),
  token: z.object({ token: z.string().min(10).max(200) }),
  forgot: z.object({ email }),
  reset: z.object({ token: z.string().min(10).max(200), password }),
  changePassword: z.object({ currentPassword: z.string().max(128).optional(), newPassword: password }),
  profile: z.object({
    name: singleLine(2, 80).optional(),
    bio: trimmed(0, 280).optional().nullable(),
    avatarUrl: z.url({ protocol: /^https$/ }).max(500).optional().nullable().or(z.literal('').transform(() => null)),
  }),
};
