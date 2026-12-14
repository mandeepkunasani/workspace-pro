import { can, describeActivity, isOverdue, rupees, bytes, initials } from '../src/lib/format';

describe('format helpers', () => {
  test('formats paise as Indian rupees', () => {
    expect(rupees(79900)).toBe('₹799');
    expect(rupees(12345)).toBe('₹123.45');
    expect(rupees(514533, { compact: true })).toBe('₹5,145');
    expect(rupees(25000000, { compact: true })).toBe('₹2.5L');
  });
  test('role checks follow the hierarchy', () => {
    expect(can('ADMIN', 'MEMBER')).toBe(true);
    expect(can('VIEWER', 'MEMBER')).toBe(false);
    expect(can('OWNER', 'ADMIN')).toBe(true);
  });
  test('overdue only for unfinished tasks past their date', () => {
    expect(isOverdue({ dueDate: '2020-01-01', status: 'TODO' })).toBe(true);
    expect(isOverdue({ dueDate: '2020-01-01', status: 'COMPLETED' })).toBe(false);
    expect(isOverdue({ dueDate: null, status: 'TODO' })).toBeFalsy();
  });
  test('describes activity in plain language', () => {
    expect(describeActivity({ action: 'task.status_changed', metadata: { title: 'Ship', to: 'IN_PROGRESS' } })).toBe('moved “Ship” to in progress');
    expect(describeActivity({ action: 'invitation.sent', metadata: { email: 'a@b.co', role: 'MEMBER' } })).toBe('invited a@b.co as member');
  });
  test('misc', () => {
    expect(bytes(2048)).toBe('2.0 KB');
    expect(initials('Priya Sharma')).toBe('PS');
  });
});
