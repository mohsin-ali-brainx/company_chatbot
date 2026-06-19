'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button, Card, Input, Toast } from '@/components/ui';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-muted p-6">
      <Card className="w-full max-w-md text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-light text-brand">
          ✉
        </div>
        <h1 className="text-2xl font-semibold text-navy">Forgot password?</h1>
        <p className="mt-2 text-sm text-gray-500">
          Enter your email and we&apos;ll send reset instructions when email delivery is configured.
        </p>

        {submitted ? (
          <div className="mt-6 space-y-4">
            <Toast
              message="Password reset email flow will be added in a later phase."
              variant="info"
            />
            <Link href="/login" className="text-sm font-medium text-brand hover:text-brand-hover">
              Back to login
            </Link>
          </div>
        ) : (
          <form className="mt-8 space-y-4 text-left" onSubmit={handleSubmit}>
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              required
            />
            <Button type="submit" className="w-full">
              Send email
            </Button>
            <p className="text-center text-sm text-gray-500">
              <Link href="/login" className="font-medium text-brand hover:text-brand-hover">
                Back to login
              </Link>
            </p>
          </form>
        )}
      </Card>
    </div>
  );
}
