'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { Button, Card, Input, Toast } from '@/components/ui';
import { getApiErrorMessage } from '@/lib/get-api-error';
import { useRegisterMutation } from '@/store/api';
import { PasswordRules } from './PasswordRules';

export function RegisterForm() {
  const router = useRouter();
  const [register, { isLoading }] = useRegisterMutation();
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    try {
      await register({ companyName, email, password, confirmPassword }).unwrap();
      router.push('/chat');
      router.refresh();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to create account'));
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-muted p-6">
      <Card className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">
            CC
          </div>
          <div>
            <p className="text-sm font-semibold text-navy">Company Chatbot</p>
            <p className="text-xs text-gray-500">Create your company workspace</p>
          </div>
        </div>

        <h1 className="text-2xl font-semibold text-navy">Almost there! Set your password to join</h1>
        <p className="mt-2 text-sm text-gray-500">
          One account per company. Your knowledge base and chat threads stay isolated to your
          workspace.
        </p>

        <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
          <Input
            label="Company name"
            value={companyName}
            onChange={(event) => setCompanyName(event.target.value)}
            placeholder="Acme Inc."
            required
          />
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            required
          />
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />

          <PasswordRules password={password} />

          {error ? <Toast message={error} variant="error" /> : null}

          <Button type="submit" className="w-full" isLoading={isLoading}>
            Create account
          </Button>
        </form>

        <p className="mt-6 text-sm text-gray-500">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-brand hover:text-brand-hover">
            Log in
          </Link>
        </p>
      </Card>
    </div>
  );
}
