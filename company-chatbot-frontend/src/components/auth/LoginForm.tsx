import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Input, Toast } from '@/components/ui';
import { getApiErrorMessage } from '@/lib/get-api-error';
import { loginSchema } from '@/lib/validation/auth';
import { useLoginMutation } from '@/store/api';
import { AuthMarketingPanel } from './AuthMarketingPanel';

export function LoginForm() {
  const navigate = useNavigate();
  const [login, { isLoading }] = useLoginMutation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      setFieldErrors({ email: errors.email?.[0], password: errors.password?.[0] });
      return;
    }

    try {
      await login(result.data).unwrap();
      navigate('/chat');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password'));
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex items-center justify-center bg-white p-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">
              CC
            </div>
            <div>
              <p className="text-sm font-semibold text-navy">Company Chatbot</p>
              <p className="text-xs text-gray-500">Owner workspace</p>
            </div>
          </div>

          <h1 className="text-2xl font-semibold text-navy">Welcome back</h1>
          <p className="mt-2 text-sm text-gray-500">Login to your account to continue.</p>

          <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              error={fieldErrors.email}
              required
            />
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-navy">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs font-medium text-brand hover:text-brand-hover">
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                error={fieldErrors.password}
                required
              />
            </div>

            {error ? <Toast message={error} variant="error" /> : null}

            <Button type="submit" className="w-full" isLoading={isLoading}>
              Log in
            </Button>
          </form>

          <p className="mt-6 text-sm text-gray-500">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-medium text-brand hover:text-brand-hover">
              Create account
            </Link>
          </p>
        </div>
      </div>
      <AuthMarketingPanel />
    </div>
  );
}
