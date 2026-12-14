// Default plan catalogue. Seeded into the Plan table; admins can edit prices/limits afterwards.
// Prices are in paise (₹1 = 100 paise).
module.exports = [
  {
    code: 'FREE', name: 'Free', sortOrder: 0,
    description: 'For individuals getting organised.',
    priceMonthly: 0, priceYearly: 0,
    maxWorkspaces: 1, maxProjects: 3, maxMembers: 3, storageMb: 100,
    advancedAnalytics: false, prioritySupport: false,
    features: ['1 workspace', '3 projects per workspace', 'Up to 3 members', '100 MB storage', 'Basic analytics'],
  },
  {
    code: 'PRO', name: 'Pro', sortOrder: 1,
    description: 'For growing teams that collaborate daily.',
    priceMonthly: 79900, priceYearly: 799000,
    maxWorkspaces: 10, maxProjects: null, maxMembers: 25, storageMb: 10240,
    advancedAnalytics: true, prioritySupport: false,
    features: ['10 workspaces', 'Unlimited projects', 'Up to 25 members per workspace', '10 GB storage', 'Advanced analytics', 'Team chat & real-time updates'],
  },
  {
    code: 'ENTERPRISE', name: 'Enterprise', sortOrder: 2,
    description: 'For organisations that need scale and control.',
    priceMonthly: 249900, priceYearly: 2499000,
    maxWorkspaces: null, maxProjects: null, maxMembers: null, storageMb: 102400,
    advancedAnalytics: true, prioritySupport: true,
    features: ['Unlimited workspaces', 'Unlimited projects & members', '100 GB storage', 'Advanced team management', 'Advanced analytics', 'Priority support'],
  },
];
