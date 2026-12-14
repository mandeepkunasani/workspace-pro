import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

const login = vi.fn();
const signup = vi.fn();
vi.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ login, signup, config: {} }) }));
const Login = (await import('../src/pages/auth/Login')).default;
const Signup = (await import('../src/pages/auth/Signup')).default;
const wrap = (el) => render(<MemoryRouter>{el}</MemoryRouter>);

test('login submits credentials and shows server errors', async () => {
  login.mockRejectedValueOnce({ response: { data: { error: { message: 'Incorrect email or password' } } } });
  wrap(<Login />);
  await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
  await userEvent.type(screen.getByLabelText('Password'), 'secret');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(login).toHaveBeenCalledWith({ email: 'a@b.co', password: 'secret' });
  expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');
});

test('signup blocks weak passwords before calling the API', async () => {
  wrap(<Signup />);
  await userEvent.type(screen.getByLabelText('Full name'), 'Asha Rao');
  await userEvent.type(screen.getByLabelText('Work email'), 'asha@b.co');
  await userEvent.type(screen.getByLabelText('Password'), 'weak');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(signup).not.toHaveBeenCalled();
  expect(screen.getByText(/Password needs at least 8 characters/)).toBeInTheDocument();
  await userEvent.clear(screen.getByLabelText('Password'));
  await userEvent.type(screen.getByLabelText('Password'), 'Str0ngPass');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(signup).toHaveBeenCalledWith({ name: 'Asha Rao', email: 'asha@b.co', password: 'Str0ngPass' });
});
