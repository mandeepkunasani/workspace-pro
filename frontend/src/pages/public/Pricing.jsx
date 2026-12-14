import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useApi from '../../lib/useApi';
import { useAuth } from '../../context/AuthContext';
import PlanGrid, { CycleToggle } from '../../components/PlanGrid';
import { ErrorState, Skeleton } from '../../components/ui';

export default function Pricing() {
  const { data, loading, error, reload } = useApi('/billing/plans');
  const { status, user } = useAuth();
  const [cycle, setCycle] = useState('MONTHLY');
  const navigate = useNavigate();
  const action = (p) => ({
    label: p.code === 'FREE' ? 'Start free' : `Choose ${p.name}`,
    onClick: () => navigate(status === 'authenticated' ? '/billing' : `/signup?next=${encodeURIComponent('/billing')}`),
  });
  return (
    <main className="mx-auto max-w-6xl px-5 pt-12">
      <h1 className="max-w-2xl text-[44px] font-semibold leading-[1.05] tracking-[-0.02em]">Pricing that grows with your team</h1>
      <p className="mt-4 max-w-xl text-[17px] text-ink-2">Start on Free. Move to Pro when you need more workspaces, unlimited projects, chat and advanced analytics.</p>
      <div className="mb-6 mt-10"><CycleToggle cycle={cycle} onChange={setCycle} /></div>
      {loading ? <div className="grid gap-4 lg:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-[440px] rounded-xl" />)}</div>
        : error ? <ErrorState error={error} onRetry={reload} />
        : <PlanGrid plans={data.items} cycle={cycle} currentCode={user?.plan?.code} action={action} />}
    </main>
  );
}
