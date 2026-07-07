import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Card, CardHeader, Input, Skeleton, SkeletonText, Textarea, Toast } from '@/components/ui';
import { WidgetChat } from '@/components/widget/WidgetChat';
import { SOCKET_URL } from '@/config/env';
import { getApiErrorMessage } from '@/lib/get-api-error';
import { BOT_MODEL_OPTIONS, updateCompanyConfigSchema } from '@/lib/validation/company';
import { WIDGET_FONT_OPTIONS } from '@/lib/validation/auth';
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
  widgetConfig: {
    enabled: true,
    primaryColor: '#FF6A00',
    welcomeMessage: 'Hi! How can I help you today?',
    botName: 'Assistant',
    position: 'bottom-right',
    theme: 'light',
    avatarUrl: '',
    launcherIcon: 'default',
    fontFamily: 'system',
    fontSize: 'md',
    borderRadius: 'rounded',
    panelWidth: 380,
    panelHeight: 560,
    hideHeader: false,
    voiceEnabled: false,
  },
};

// Number(event.target.value) on a cleared/invalid numeric input is NaN, which
// then silently propagates into form state (and would fail the schema on
// submit with a confusing message). Fall back to the previous value instead.
function parseNumberInput(rawValue: string, fallback: number): number {
  const parsed = Number(rawValue);
  return Number.isNaN(parsed) ? fallback : parsed;
}

const FONT_FAMILY_LABELS: Record<string, string> = {
  system: 'System default',
  inter: 'Inter',
  roboto: 'Roboto',
  georgia: 'Georgia (serif)',
};

export function SettingsForm() {
  const { data, isLoading, isError, refetch } = useGetCompanyConfigQuery();
  const [updateCompanyConfig, { isLoading: isSaving }] = useUpdateCompanyConfigMutation();
  const [form, setForm] = useState<UpdateCompanyConfigInput>(defaultFormState);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // The widget snippet + iframe are served by the NestJS backend, not the SPA.
    setOrigin(SOCKET_URL);
  }, []);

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
      widgetConfig: data.widgetConfig,
    });
  }, [data]);

  const embedSnippet =
    data?.embedKey && origin
      ? `<script src="${origin}/widget.js" data-embed-key="${data.embedKey}"></script>`
      : '';

  async function handleCopySnippet() {
    if (!embedSnippet) return;
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy — please copy the snippet manually.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    const result = updateCompanyConfigSchema.safeParse(form);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Please fix the highlighted fields');
      return;
    }

    try {
      await updateCompanyConfig(result.data).unwrap();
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
                    maxChunkSizeTokens: parseNumberInput(
                      event.target.value,
                      current.chunkingConfig.maxChunkSizeTokens
                    ),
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
                    chunkOverlapTokens: parseNumberInput(
                      event.target.value,
                      current.chunkingConfig.chunkOverlapTokens
                    ),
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
                      temperature: parseNumberInput(event.target.value, current.botConfig.temperature),
                    },
                  }))
                }
                className="mt-3 w-full accent-brand"
              />
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Website widget"
          description="Embed the bot on your own website. Visitors chat with it anonymously — no login required."
        />
        <div className="space-y-5">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={form.widgetConfig.enabled}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  widgetConfig: { ...current.widgetConfig, enabled: event.target.checked },
                }))
              }
              className="h-4 w-4 accent-brand"
            />
            <span className="text-sm font-medium text-navy">Enable widget</span>
            <span className="text-xs text-gray-500">
              When off, the widget stops loading on your site.
            </span>
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Bot name"
              value={form.widgetConfig.botName}
              maxLength={60}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  widgetConfig: { ...current.widgetConfig, botName: event.target.value },
                }))
              }
              required
            />
            <div className="space-y-1.5">
              <label htmlFor="widget-color" className="text-sm font-medium text-navy">
                Primary color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="widget-color"
                  type="color"
                  value={form.widgetConfig.primaryColor}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      widgetConfig: { ...current.widgetConfig, primaryColor: event.target.value },
                    }))
                  }
                  className="h-11 w-14 cursor-pointer rounded-md border border-border bg-white p-1"
                />
                <Input
                  aria-label="Primary color hex"
                  value={form.widgetConfig.primaryColor}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      widgetConfig: { ...current.widgetConfig, primaryColor: event.target.value },
                    }))
                  }
                  className="flex-1"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="widget-position" className="text-sm font-medium text-navy">
                Launcher position
              </label>
              <select
                id="widget-position"
                className="h-11 w-full rounded-md border border-border bg-white px-3 text-sm text-navy outline-none focus:border-brand"
                value={form.widgetConfig.position}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    widgetConfig: {
                      ...current.widgetConfig,
                      position: event.target.value as 'bottom-right' | 'bottom-left',
                    },
                  }))
                }
              >
                <option value="bottom-right">Bottom right</option>
                <option value="bottom-left">Bottom left</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="widget-theme" className="text-sm font-medium text-navy">
                Theme
              </label>
              <select
                id="widget-theme"
                className="h-11 w-full rounded-md border border-border bg-white px-3 text-sm text-navy outline-none focus:border-brand"
                value={form.widgetConfig.theme}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    widgetConfig: {
                      ...current.widgetConfig,
                      theme: event.target.value as 'light' | 'dark',
                    },
                  }))
                }
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>
          </div>

          <Input
            label="Welcome message"
            value={form.widgetConfig.welcomeMessage}
            maxLength={300}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                widgetConfig: { ...current.widgetConfig, welcomeMessage: event.target.value },
              }))
            }
            required
          />

          <Input
            label="Logo / avatar image URL (optional)"
            placeholder="https://example.com/logo.png"
            value={form.widgetConfig.avatarUrl}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                widgetConfig: { ...current.widgetConfig, avatarUrl: event.target.value },
              }))
            }
          />

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={form.widgetConfig.launcherIcon === 'logo'}
              disabled={!form.widgetConfig.avatarUrl}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  widgetConfig: {
                    ...current.widgetConfig,
                    launcherIcon: event.target.checked ? 'logo' : 'default',
                  },
                }))
              }
              className="h-4 w-4 accent-brand disabled:opacity-40"
            />
            <span className="text-sm font-medium text-navy">
              Use logo as the launcher button icon
            </span>
            <span className="text-xs text-gray-500">
              {form.widgetConfig.avatarUrl ? 'Otherwise the default chat icon is used.' : 'Add a logo URL above to enable this.'}
            </span>
          </label>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="widget-font-family" className="text-sm font-medium text-navy">
                Font
              </label>
              <select
                id="widget-font-family"
                className="h-11 w-full rounded-md border border-border bg-white px-3 text-sm text-navy outline-none focus:border-brand"
                value={form.widgetConfig.fontFamily}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    widgetConfig: {
                      ...current.widgetConfig,
                      fontFamily: event.target.value as (typeof WIDGET_FONT_OPTIONS)[number],
                    },
                  }))
                }
              >
                {WIDGET_FONT_OPTIONS.map((font) => (
                  <option key={font} value={font}>
                    {FONT_FAMILY_LABELS[font] ?? font}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="widget-font-size" className="text-sm font-medium text-navy">
                Font size
              </label>
              <select
                id="widget-font-size"
                className="h-11 w-full rounded-md border border-border bg-white px-3 text-sm text-navy outline-none focus:border-brand"
                value={form.widgetConfig.fontSize}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    widgetConfig: {
                      ...current.widgetConfig,
                      fontSize: event.target.value as 'sm' | 'md' | 'lg',
                    },
                  }))
                }
              >
                <option value="sm">Small</option>
                <option value="md">Medium</option>
                <option value="lg">Large</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="widget-radius" className="text-sm font-medium text-navy">
                Corners
              </label>
              <select
                id="widget-radius"
                className="h-11 w-full rounded-md border border-border bg-white px-3 text-sm text-navy outline-none focus:border-brand"
                value={form.widgetConfig.borderRadius}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    widgetConfig: {
                      ...current.widgetConfig,
                      borderRadius: event.target.value as 'rounded' | 'square',
                    },
                  }))
                }
              >
                <option value="rounded">Rounded</option>
                <option value="square">Square</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Panel width (px)"
              type="number"
              min={300}
              max={480}
              value={form.widgetConfig.panelWidth}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  widgetConfig: {
                    ...current.widgetConfig,
                    panelWidth: parseNumberInput(event.target.value, current.widgetConfig.panelWidth),
                  },
                }))
              }
            />
            <Input
              label="Panel height (px)"
              type="number"
              min={400}
              max={720}
              value={form.widgetConfig.panelHeight}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  widgetConfig: {
                    ...current.widgetConfig,
                    panelHeight: parseNumberInput(event.target.value, current.widgetConfig.panelHeight),
                  },
                }))
              }
            />
          </div>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={form.widgetConfig.hideHeader}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  widgetConfig: { ...current.widgetConfig, hideHeader: event.target.checked },
                }))
              }
              className="h-4 w-4 accent-brand"
            />
            <span className="text-sm font-medium text-navy">Hide header bar</span>
            <span className="text-xs text-gray-500">
              Minimal look — removes the bot name/avatar bar above the conversation.
            </span>
          </label>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={form.widgetConfig.voiceEnabled}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  widgetConfig: { ...current.widgetConfig, voiceEnabled: event.target.checked },
                }))
              }
              className="h-4 w-4 accent-brand"
            />
            <span className="text-sm font-medium text-navy">Enable voice calls</span>
            <span className="text-xs text-gray-500">
              Lets visitors talk to the bot live instead of typing. Requires a configured
              OpenAI API key.
            </span>
          </label>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-navy">Live preview</label>
            <p className="text-xs text-gray-500">
              Reflects your unsaved changes. Sending is disabled in the preview.
            </p>
            <div
              className={`mx-auto w-full overflow-hidden border border-border shadow-card ${
                form.widgetConfig.borderRadius === 'square' ? 'rounded-none' : 'rounded-2xl'
              }`}
              style={{
                maxWidth: form.widgetConfig.panelWidth,
                height: Math.min(form.widgetConfig.panelHeight, 560),
              }}
            >
              <WidgetChat
                previewMode
                embedKey={data?.embedKey ?? ''}
                botName={form.widgetConfig.botName || 'Assistant'}
                welcomeMessage={
                  form.widgetConfig.welcomeMessage || 'Hi! How can I help you today?'
                }
                primaryColor={form.widgetConfig.primaryColor}
                theme={form.widgetConfig.theme}
                avatarUrl={form.widgetConfig.avatarUrl}
                fontFamily={form.widgetConfig.fontFamily}
                fontSize={form.widgetConfig.fontSize}
                borderRadius={form.widgetConfig.borderRadius}
                hideHeader={form.widgetConfig.hideHeader}
                voiceEnabled={form.widgetConfig.voiceEnabled}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-navy">Embed snippet</label>
            <p className="text-xs text-gray-500">
              Paste this just before the closing <code>&lt;/body&gt;</code> tag on your site. Save
              your changes first so the snippet reflects your latest color.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <pre className="flex-1 overflow-x-auto rounded-md border border-border bg-surface-muted px-3 py-2.5 text-xs text-navy">
                {embedSnippet || 'Save settings to generate your embed snippet…'}
              </pre>
              <Button
                type="button"
                variant="secondary"
                onClick={handleCopySnippet}
                disabled={!embedSnippet}
              >
                {copied ? 'Copied!' : 'Copy'}
              </Button>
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
