const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const env = require('./env');

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
const prisma = global.__prisma || new PrismaClient({ adapter });
if (!env.isProd) global.__prisma = prisma;

module.exports = prisma;
