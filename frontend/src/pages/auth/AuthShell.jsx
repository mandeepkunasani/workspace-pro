import { Link } from 'react-router-dom';
import { Logo, ProgressRail } from '../../components/ui';

// Right-hand panel shows the product's own language: projects and their progress rails
const SAMPLE = [
  { name: 'Website redesign', counts: { COMPLETED: 9, IN_PROGRESS: 4, TODO: 5 } },
  { name: 'Mobile app v2', counts: { COMPLETED: 4, IN_PROGRESS: 3, TODO: 8 } },
  { name: 'Q1 launch campaign', counts: { COMPLETED: 11, IN_PROGRESS: 1, TODO: 1 } },
];

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link to="/" className="w-fit"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[32px] font-semibold">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-sm text-muted">{footer}</div>}
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-ink text-canvas lg:flex lg:flex-col lg:justify-center lg:px-16">
        <p className="max-w-md font-display text-[40px] font-semibold leading-[1.08] tracking-tight">Every project, one honest line of progress.</p>
        <div className="mt-12 max-w-md space-y-5">
          {SAMPLE.map((p) => {
            const total = p.counts.COMPLETED + p.counts.IN_PROGRESS + p.counts.TODO;
            return (
              <div key={p.name}>
                <div className="mb-2 flex justify-between text-sm"><span>{p.name}</span><span className="tabular-nums opacity-70">{Math.round((p.counts.COMPLETED / total) * 100)}%</span></div>
                <ProgressRail counts={p.counts} height={10} />
              </div>
            );
          })}
        </div>
        <p className="mt-12 max-w-sm text-sm opacity-60">Boards, chat and billing for teams across India. Payments by Razorpay.</p>
      </div>
    </div>
  );
}
