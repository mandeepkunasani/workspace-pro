const { z } = require('zod');

const id = z.uuid({ message: 'Invalid id' });
const trimmed = (min, max) => z.string().trim().min(min).max(max);
const singleLine = (min, max) => trimmed(min, max).refine((s) => !/[\r\n]/.test(s), 'Must be a single line');
const email = z.email({ message: 'Enter a valid email address' }).trim().toLowerCase().max(254);
const password = z.string().min(8, 'Password must be at least 8 characters').max(128)
  .regex(/[a-z]/, 'Password needs a lowercase letter').regex(/[A-Z]/, 'Password needs an uppercase letter').regex(/[0-9]/, 'Password needs a number');
const optionalDate = z.union([z.iso.datetime({ offset: true }), z.iso.date(), z.null()]).optional()
  .transform((v) => (v === undefined ? undefined : v === null ? null : new Date(v)));
const params = (shape) => z.object(shape);

module.exports = { z, id, trimmed, singleLine, email, password, optionalDate, params };
