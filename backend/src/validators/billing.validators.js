const { z, trimmed } = require('./common');

module.exports = {
  checkout: z.object({ planCode: z.enum(['PRO', 'ENTERPRISE']), billingCycle: z.enum(['MONTHLY', 'YEARLY']) }),
  changePlan: z.object({ planCode: z.enum(['FREE', 'PRO', 'ENTERPRISE']), billingCycle: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY') }),
  verify: z.object({
    razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]+$/, 'Invalid payment id'),
    razorpay_subscription_id: z.string().regex(/^sub_[A-Za-z0-9]+$/, 'Invalid subscription id'),
    razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid signature'),
  }),
  cancel: z.object({ immediately: z.boolean().default(false) }),
  planUpdate: z.object({
    name: trimmed(2, 40).optional(), description: trimmed(0, 300).optional().nullable(),
    priceMonthly: z.number().int().min(0).max(100000000).optional(), priceYearly: z.number().int().min(0).max(1000000000).optional(),
    maxWorkspaces: z.number().int().min(1).max(100000).nullable().optional(), maxProjects: z.number().int().min(1).max(100000).nullable().optional(),
    maxMembers: z.number().int().min(1).max(100000).nullable().optional(), storageMb: z.number().int().min(10).max(10000000).optional(),
    advancedAnalytics: z.boolean().optional(), prioritySupport: z.boolean().optional(),
    features: z.array(trimmed(1, 100)).max(20).optional(), isActive: z.boolean().optional(), sortOrder: z.number().int().optional(),
  }),
  adminListQuery: z.object({
    page: z.coerce.number().int().min(1).optional(), pageSize: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().max(100).optional(), role: z.enum(['USER', 'ADMIN']).optional(), status: z.string().max(20).optional(),
    plan: z.enum(['FREE', 'PRO', 'ENTERPRISE']).optional(), verified: z.enum(['true', 'false']).optional(), sort: z.enum(['name', 'createdAt']).optional(),
    workspaceId: z.uuid().optional(), action: z.string().max(40).optional(),
  }),
  reportQuery: z.object({ type: z.enum(['users', 'transactions', 'subscriptions', 'workspaces']), from: z.iso.date().optional(), to: z.iso.date().optional() }),
};
