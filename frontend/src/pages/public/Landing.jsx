import { Link } from 'react-router-dom';
import { Button, ProgressRail } from '../../components/ui';

const BOARD = {
  TODO: [['Write pricing page copy', 'High', 'KR'], ['Accessibility review', 'Medium', 'RV']],
  IN_PROGRESS: [['Design homepage hero', 'Urgent', 'PS'], ['Build component library', 'High', 'AM']],
  COMPLETED: [['Define information architecture', 'Medium', 'AM'], ['Audit site analytics', 'Low', 'PS']],
};
const LABEL = { TODO: 'To do', IN_PROGRESS: 'In progress', COMPLETED: 'Completed' };
const DOT = { TODO: 'var(--slate-todo)', IN_PROGRESS: 'var(--marigold)', COMPLETED: 'var(--lagoon)' };

function BoardPreview() {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-[0_30px_60px_-30px_rgba(27,34,48,.35)] sm:p-5" aria-hidden>
      <div className="mb-4 flex items-center gap-3">
        <span className="size-3 rounded" style={{ background: '#6366f1' }} />
        <span className="font-display font-semibold">Website redesign</span>
        <span className="ml-auto font-display text-lg font-semibold tabular-nums">50%</span>
      </div>
      <ProgressRail counts={{ COMPLETED: 9, IN_PROGRESS: 4, TODO: 5 }} height={10} />
      <div className="mt-5 grid grid-cols-3 gap-3">
        {Object.entries(BOARD).map(([k, cards]) => (
          <div key={k} className="rounded-lg bg-surface-2/70 p-2">
            <p className="mb-2 flex items-center gap-1.5 px-1 text-[12px] font-semibold"><span className="size-2 rounded-full" style={{ background: DOT[k] }} />{LABEL[k]}</p>
            <div className="space-y-2">
              {cards.map(([t, p, who]) => (
                <div key={t} className="rounded-md border border-line bg-surface p-2.5">
                  <p className="text-[12px] font-medium leading-snug">{t}</p>
                  <div className="mt-2 flex items-center justify-between"><span className="rounded bg-surface-2 px-1 text-[10px] text-muted">{p}</span><span className="grid size-5 place-items-center rounded-full bg-ink text-[9px] font-bold text-canvas">{who}</span></div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const POINTS = [
  ['Boards that stay honest', 'Every project shows one progress rail: what is done, what is moving, what is waiting. Drag a card and everyone sees it move.'],
  ['The team in one place', 'Invite people as admins, members or viewers. Chat, comments, files and an activity history live beside the work.'],
  ['Billing that respects India', 'Monthly or yearly plans in rupees through Razorpay, with UPI, cards and netbanking, plus GST-ready invoices.'],
];

export default function Landing() {
  return (
    <main>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:pt-20">
        <div>
          <h1 className="text-[44px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[60px]">Plan the work.<br />See it move.</h1>
          <p className="mt-6 max-w-md text-[17px] leading-relaxed text-ink-2">WorkSpace Pro gives your team shared workspaces, Kanban boards and real-time chat, so you always know where a project stands.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/signup"><Button size="lg">Start free</Button></Link>
            <Link to="/pricing"><Button size="lg" variant="secondary">See pricing</Button></Link>
          </div>
          <p className="mt-4 text-[13px] text-muted">Free plan, no card needed.</p>
        </div>
        <BoardPreview />
      </section>
      <section className="mx-auto max-w-6xl px-5">
        <div className="grid gap-10 border-t border-line pt-12 md:grid-cols-3">
          {POINTS.map(([t, d]) => (
            <div key={t}><h2 className="text-xl font-semibold">{t}</h2><p className="mt-2 text-[15px] leading-relaxed text-muted">{d}</p></div>
          ))}
        </div>
      </section>
    </main>
  );
}
