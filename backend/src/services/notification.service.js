const prisma = require('../config/prisma');
const realtime = require('./realtime');

const notify = async (userId, { type, title, body, link, data }) => {
  const n = await prisma.notification.create({ data: { userId, type, title, body, link, data } });
  realtime.toUser(userId, 'notification:new', n);
  return n;
};

const list = async (userId, { unreadOnly, take = 30 } = {}) => {
  const where = { userId, ...(unreadOnly ? { readAt: null } : {}) };
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { items, unread };
};

const markRead = (userId, id) => prisma.notification.updateMany({ where: { id, userId }, data: { readAt: new Date() } });
const markAllRead = (userId) => prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
const remove = (userId, id) => prisma.notification.deleteMany({ where: { id, userId } });

module.exports = { notify, list, markRead, markAllRead, remove };
