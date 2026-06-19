export function isDevOpenAIKey(): boolean {
  const apiKey = process.env.OPENAI_API_KEY;
  return !apiKey || apiKey === 'sk-test' || apiKey.startsWith('sk-test');
}
