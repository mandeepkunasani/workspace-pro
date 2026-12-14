const crypto = require('crypto');

const slugify = (text) =>
  `${String(text).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 40) || 'workspace'}-${crypto.randomBytes(3).toString('hex')}`;

const paginate = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize, 10) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

const pageResult = (items, total, { page, pageSize }) => ({
  items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

const publicUser = (u) => u && ({
  id: u.id, email: u.email, name: u.name, avatarUrl: u.avatarUrl, bio: u.bio, role: u.role,
  emailVerified: u.emailVerified, isBlocked: u.isBlocked, hasPassword: Boolean(u.passwordHash),
  googleLinked: Boolean(u.googleId), createdAt: u.createdAt, lastLoginAt: u.lastLoginAt,
});

const userSelect = { id: true, name: true, email: true, avatarUrl: true };

const addMonths = (date, n) => { const d = new Date(date); d.setMonth(d.getMonth() + n); return d; };

// Neutralise spreadsheet formula injection first, then apply CSV quoting
const csvSafe = (v) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (headers, rows) => [headers.join(','), ...rows.map((r) => r.map(csvSafe).join(','))].join('\n');

module.exports = { slugify, paginate, pageResult, publicUser, userSelect, addMonths, toCsv };
