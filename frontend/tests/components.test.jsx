import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { Badge, Button, ConfirmDialog, EmptyState, ProgressRail } from '../src/components/ui';
import PlanGrid, { CycleToggle } from '../src/components/PlanGrid';

const authState = { status: 'anonymous', user: null, config: {} };
vi.mock('../src/context/AuthContext', () => ({ useAuth: () => authState }));
const { RequireAuth, RequireAdmin } = await import('../src/components/layout/Guards');

describe('ui primitives', () => {
  test('ProgressRail describes progress for screen readers', () => {
    render(<ProgressRail counts={{ TODO: 2, IN_PROGRESS: 1, COMPLETED: 3 }} showLegend />);
    expect(screen.getByRole('img')).toHaveAccessibleName('3 of 6 tasks completed, 1 in progress');
    expect(screen.getByText(/Completed 3/)).toBeInTheDocument();
  });
  test('ProgressRail handles empty projects', () => {
    render(<ProgressRail counts={{ TODO: 0, IN_PROGRESS: 0, COMPLETED: 0 }} />);
    expect(screen.getByRole('img')).toHaveAccessibleName('No tasks yet');
  });
  test('Button shows a spinner and disables while loading', () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Save</Button>);
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
  test('Badge lets a custom background replace its tone', () => {
    render(<Badge className="bg-danger-soft text-danger">Urgent</Badge>);
    expect(screen.getByText('Urgent').className).not.toContain('bg-surface-2');
  });
  test('ConfirmDialog confirms and cancels', async () => {
    const onConfirm = vi.fn(); const onClose = vi.fn();
    render(<ConfirmDialog open title="Delete project" confirmLabel="Delete project" onConfirm={onConfirm} onClose={onClose}>Sure?</ConfirmDialog>);
    expect(screen.getByRole('dialog', { name: 'Delete project' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete project' }));
    expect(onConfirm).toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
  test('EmptyState renders its action', () => {
    render(<EmptyState title="No projects yet" action={<button>Create a project</button>}>Hint</EmptyState>);
    expect(screen.getByRole('button', { name: 'Create a project' })).toBeInTheDocument();
  });
});

describe('PlanGrid', () => {
  const plans = [
    { code: 'FREE', name: 'Free', priceMonthly: 0, priceYearly: 0, features: ['1 workspace'] },
    { code: 'PRO', name: 'Pro', priceMonthly: 79900, priceYearly: 799000, features: ['10 workspaces'] },
  ];
  test('switches prices with the billing cycle and fires plan actions', async () => {
    const choose = vi.fn();
    const { rerender } = render(<PlanGrid plans={plans} cycle="MONTHLY" currentCode="FREE" action={(p) => ({ label: `Choose ${p.name}`, onClick: () => choose(p.code) })} />);
    expect(screen.getByText('₹799')).toBeInTheDocument();
    expect(screen.getByText('Current plan')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Choose Pro' }));
    expect(choose).toHaveBeenCalledWith('PRO');
    rerender(<PlanGrid plans={plans} cycle="YEARLY" currentCode="FREE" action={() => null} />);
    expect(screen.getByText('₹7,990')).toBeInTheDocument();
    expect(screen.getByText(/₹666 a month, billed yearly/)).toBeInTheDocument();
  });
  test('CycleToggle is a radio group', async () => {
    const onChange = vi.fn();
    render(<CycleToggle cycle="MONTHLY" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Monthly' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: /Yearly/ }));
    expect(onChange).toHaveBeenCalledWith('YEARLY');
  });
});

describe('route guards', () => {
  const renderAt = (path, el) => render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>login page</p>} />
        <Route path="/dashboard" element={<p>dashboard</p>} />
        <Route path="/secret" element={el} />
      </Routes>
    </MemoryRouter>,
  );
  test('anonymous users are sent to login', () => {
    Object.assign(authState, { status: 'anonymous', user: null });
    renderAt('/secret', <RequireAuth><p>secret</p></RequireAuth>);
    expect(screen.getByText('login page')).toBeInTheDocument();
  });
  test('signed-in users see protected content', () => {
    Object.assign(authState, { status: 'authenticated', user: { role: 'USER' } });
    renderAt('/secret', <RequireAuth><p>secret</p></RequireAuth>);
    expect(screen.getByText('secret')).toBeInTheDocument();
  });
  test('non-admins cannot open the admin panel', () => {
    Object.assign(authState, { status: 'authenticated', user: { role: 'USER' } });
    renderAt('/secret', <RequireAdmin><p>admin</p></RequireAdmin>);
    expect(screen.getByText('dashboard')).toBeInTheDocument();
    Object.assign(authState, { user: { role: 'ADMIN' } });
  });
});
