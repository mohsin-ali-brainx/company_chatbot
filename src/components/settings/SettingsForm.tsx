'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Button, Card, CardHeader, Input, Skeleton, SkeletonText, Textarea, Toast } from '@/components/ui';
import { getApiErrorMessage } from '@/lib/get-api-error';
import { BOT_MODEL_OPTIONS } from '@/lib/validation/company';
import type { UpdateCompanyConfigInput } from '@/lib/validation/company';
import { useGetCompanyConfigQuery, useUpdateCompanyConfigMutation } from '@/store/api';

const defaultFormState: UpdateCompanyConfigInput = {
  companyName: '',
  chunkingConfig: {
    strategy: 'auto',
    maxChunkSizeTokens: 800,
    chunkOverlapTokens: 400,
  },
  botConfig: {
    systemPrompt: '',
    model: 'gpt-4.1-mini',
    temperature: 0.2,
  },
};

export function SettingsForm() {
  const { data, isLoading, isError, refetch } = useGetCompanyConfigQuery();
  const [updateCompanyConfig, { isLoading: isSaving }] = useUpdateCompanyConfigMutation();
  const [form, setForm] = useState<UpdateCompanyConfigInput>(defaultFormState);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!data) return;
    setForm({
      companyName: data.companyName,
      chunkingConfig: data.chunkingConfig,
      botConfig: {
        ...data.botConfig,
        model: BOT_MODEL_OPTIONS.includes(data.botConfig.model as (typeof BOT_MODEL_OPTIONS)[number])
          ? (data.botConfig.model as (typeof BOT_MODEL_OPTIONS)[number])
          : 'gpt-4.1-mini',
      },
    });
  }, [data]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    try {
      await updateCompanyConfig(form).unwrap();
      setSuccess('Settings saved successfully');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to save settings'));
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Card>
          <div className="flex gap-6">
            <Skeleton className="h-16 w-16 rounded-full" />
            <div className="flex-1 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        </Card>
        <Card>
          <SkeletonText lines={4} />
        </Card>
        <Card>
          <SkeletonText lines={5} />
        </Card>
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <div className="py-8 text-center">
          <p className="text-sm text-gray-500">Unable to load settings</p>
          <Button className="mt-4" variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  const userInitial = form.companyName?.charAt(0).toUpperCase() || 'C';
  const isStaticChunking = form.chunkingConfig.strategy === 'static';

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <Card>
        <CardHeader
          title="Profile"
          description="Your company workspace identity. Email is tied to this account."
        />
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-xl font-semibold text-white">
            {userInitial}
          </div>
          <div className="grid flex-1 gap-4 md:grid-cols-2">
            <Input
              label="Company name"
              value={form.companyName}
              onChange={(event) =>
                setForm((current) => ({ ...current, companyName: event.target.value }))
              }
              required
            />
            <Input label="Email" value={data?.email ?? ''} disabled />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Dynamic chunking"
          description="Controls how new documents are split before embedding. Applies to the next uploaded file."
        />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="chunking-strategy" className="text-sm font-medium text-navy">
              Strategy
            </label>
            <select
              id="chunking-strategy"
              className="h-11 w-full rounded-md border border-border bg-white px-3 text-sm text-navy outline-none focus:border-brand"
              value={form.chunkingConfig.strategy}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  chunkingConfig: {
                    ...current.chunkingConfig,
                    strategy: event.target.value as 'auto' | 'static',
                  },
                }))
              }
            >
              <option value="auto">Auto (OpenAI decides)</option>
              <option value="static">Static (custom size & overlap)</option>
            </select>
          </div>
        </div>

        {isStaticChunking ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Input
              label="Chunk size (tokens)"
              type="number"
              min={100}
              max={4096}
              value={form.chunkingConfig.maxChunkSizeTokens}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  chunkingConfig: {
                    ...current.chunkingConfig,
                    maxChunkSizeTokens: Number(event.target.value),
                  },
                }))
              }
            />
            <Input
              label="Chunk overlap (tokens)"
              type="number"
              min={0}
              value={form.chunkingConfig.chunkOverlapTokens}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  chunkingConfig: {
                    ...current.chunkingConfig,
                    chunkOverlapTokens: Number(event.target.value),
                  },
                }))
              }
            />
          </div>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            Auto mode lets OpenAI choose chunk boundaries. Switch to static to set custom values.
          </p>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Bot configuration"
          description="Defines how the assistant behaves during chat in Phase 4."
        />
        <div className="space-y-4">
          <Textarea
            label="System prompt"
            value={form.botConfig.systemPrompt}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                botConfig: { ...current.botConfig, systemPrompt: event.target.value },
              }))
            }
            required
          />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="bot-model" className="text-sm font-medium text-navy">
                Model
              </label>
              <select
                id="bot-model"
                className="h-11 w-full rounded-md border border-border bg-white px-3 text-sm text-navy outline-none focus:border-brand"
                value={form.botConfig.model}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    botConfig: {
                      ...current.botConfig,
                      model: event.target.value as (typeof BOT_MODEL_OPTIONS)[number],
                    },
                  }))
                }
              >
                {BOT_MODEL_OPTIONS.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="bot-temperature" className="text-sm font-medium text-navy">
                Temperature ({form.botConfig.temperature.toFixed(1)})
              </label>
              <input
                id="bot-temperature"
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={form.botConfig.temperature}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    botConfig: {
                      ...current.botConfig,
                      temperature: Number(event.target.value),
                    },
                  }))
                }
                className="mt-3 w-full accent-brand"
              />
            </div>
          </div>
        </div>
      </Card>

      {error ? <Toast message={error} variant="error" /> : null}
      {success ? <Toast message={success} variant="success" /> : null}

      <div className="flex justify-end">
        <Button type="submit" isLoading={isSaving}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
