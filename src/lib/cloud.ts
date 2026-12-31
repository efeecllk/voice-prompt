import { getPromptById } from '../prompts';
import { AUTO, englishName, isEnglish } from './languages';
import { PROVIDERS, type ProviderId } from './providers';

export interface Account {
  provider: ProviderId;
  apiKey: string;
}

const MAX_TOKENS = 4000;
const CUT_OFF = ['length', 'max_tokens', 'model_context_window_exceeded'];
const ANSWER_MS = 60_000;
const SLOW_UPLOAD_BYTES_PER_MS = 100;

function headers({ provider, apiKey }: Account): Record<string, string> {
  if (provider !== 'anthropic') return { Authorization: `Bearer ${apiKey}` };
  return {
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
}

class ServiceError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function post(account: Account, path: string, body: FormData | object) {
  const form = body instanceof FormData;
  const file = form ? body.get('file') : null;
  const uploadMs = file instanceof Blob ? file.size / SLOW_UPLOAD_BYTES_PER_MS : 0;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), ANSWER_MS + uploadMs);
  try {
    const response = await fetch(`${PROVIDERS[account.provider].baseUrl}${path}`, {
      method: 'POST',
      headers: { ...headers(account), ...(form ? {} : { 'Content-Type': 'application/json' }) },
      body: form ? body : JSON.stringify(body),
      signal: timeout.signal,
    });
    const data = await response.json().catch(() => ({}));
    timeout.signal.throwIfAborted();
    if (!response.ok) {
      const details = Array.isArray(data) ? data[0] : data;
      throw new ServiceError(details?.error?.message || `${PROVIDERS[account.provider].name} error: ${response.status}`, response.status);
    }
    return data;
  } catch (err) {
    throw timeout.signal.aborted ? new Error('The service did not answer in time.') : err;
  } finally {
    clearTimeout(timer);
  }
}

async function chat(account: Account, systemPrompt: string, userContent: string): Promise<string> {
  const { name } = PROVIDERS[account.provider];
  const { text, stopReason } = await ask(account, systemPrompt, userContent);
  if (CUT_OFF.includes(stopReason)) throw new Error(`${name} stopped before its answer was complete.`);
  if (!text) throw new Error(`${name} returned no text.`);
  return text;
}

async function ask(account: Account, systemPrompt: string, userContent: string) {
  const { textModel, textOptions } = PROVIDERS[account.provider];
  const user = { role: 'user', content: userContent };

  if (account.provider === 'anthropic') {
    const data = await post(account, '/messages', {
      model: textModel,
      max_tokens: MAX_TOKENS,
      system: systemPrompt,
      messages: [user],
    });
    const blocks: { type: string; text?: string }[] = data.content ?? [];
    const text = blocks.map((block) => (block.type === 'text' ? block.text : '')).join('').trim();
    return { text, stopReason: data.stop_reason };
  }

  const data = await post(account, '/chat/completions', {
    model: textModel,
    messages: [{ role: 'system', content: systemPrompt }, user],
    max_completion_tokens: MAX_TOKENS,
    ...textOptions,
  });
  const choice = data.choices?.[0];
  return { text: choice?.message?.content?.trim() || '', stopReason: choice?.finish_reason };
}

// Listing models is free, so it is a cheap way to check a key before saving it
export async function validateApiKey(account: Account): Promise<boolean> {
  const response = await fetch(`${PROVIDERS[account.provider].baseUrl}/models`, { headers: headers(account) });
  return response.ok;
}

function languageHint(provider: ProviderId, language: string): string | null {
  if (language === AUTO) return null;
  if (provider === 'openai' && language.startsWith('zh-')) return language.toLowerCase();
  const base = language.split('-')[0];
  return provider === 'groq' && base === 'jv' ? 'jw' : base;
}

export async function transcribeAudio(
  audioBlob: Blob,
  account: Account,
  language: string
): Promise<{ text: string; detectedLanguage: string }> {
  const { speech, name } = PROVIDERS[account.provider];
  if (!speech) throw new Error(`${name} cannot turn speech into text.`);

  const formData = new FormData();
  formData.append('file', audioBlob, 'audio.wav');
  formData.append('model', speech.model);
  const hint = languageHint(account.provider, language);
  if (hint) formData.append(speech.languageField, hint);

  const data = await post(account, '/audio/transcriptions', formData).catch((err) => {
    if (!hint || !(err instanceof ServiceError) || err.status !== 400) throw err;
    formData.delete(speech.languageField);
    return post(account, '/audio/transcriptions', formData);
  });
  return {
    text: data.text || '',
    detectedLanguage: language === AUTO ? data.languages?.[0]?.code || AUTO : language,
  };
}

function getLanguageName(code: string): string {
  // Detection can come back empty; let the model infer the language from the text
  if (code === AUTO) return 'source-language';
  return englishName(code);
}

export interface ProcessResult {
  text: string;
  outputFormat: 'text' | 'code-block';
  codeBlockLang?: string;
}

export interface CustomTemplate {
  systemPrompt: string;
  outputFormat?: 'text' | 'code-block';
  codeBlockLang?: string;
}

export async function processWithPrompt(
  sourceText: string,
  account: Account,
  sourceLanguage: string = 'tr',
  promptId: string = 'default-translation',
  customTemplate?: CustomTemplate
): Promise<ProcessResult> {
  // Use custom template if provided, otherwise look up built-in template
  const template = customTemplate || getPromptById(promptId);
  if (!template) {
    throw new Error(`Prompt template not found: ${promptId}`);
  }

  // If using default translation and source is already English, return as-is
  if (promptId === 'default-translation' && isEnglish(sourceLanguage)) {
    return {
      text: sourceText,
      outputFormat: 'text',
    };
  }

  const languageName = getLanguageName(sourceLanguage);
  const systemPrompt = template.systemPrompt.replace(/{sourceLang}/g, languageName);

  const text = await chat(account, systemPrompt, sourceText);

  return {
    text,
    outputFormat: template.outputFormat || 'text',
    codeBlockLang: template.codeBlockLang,
  };
}

export interface GeneratedPrompt {
  name: string;
  description: string;
  systemPrompt: string;
}

export interface GeneratedOutputFormat {
  name: string;
  description: string;
  systemPrompt: string;
  outputFormat: 'text' | 'code-block';
  codeBlockLang?: string;
}

export async function generatePromptFromVoice(
  voiceDescription: string,
  account: Account
): Promise<GeneratedPrompt> {
  const systemPrompt = `You are a prompt engineering assistant. The user will describe what kind of prompt template they want to create using voice input (possibly in any language). Your job is to generate a well-structured prompt template.

You must respond with a JSON object containing exactly these fields:
- name: A short, clear name for the prompt (2-5 words)
- description: A brief description of what the prompt does (1 sentence)
- systemPrompt: The actual system prompt that will be used. Make it professional, clear, and well-structured.

IMPORTANT for the systemPrompt:
- Use {sourceLang} as a placeholder where the source language should be inserted
- Make the prompt clear and actionable
- Include any specific instructions the user mentioned
- Structure it with clear sections if needed

Respond ONLY with valid JSON, no markdown or code blocks.

Example response:
{"name":"Code Reviewer","description":"Reviews code and provides improvement suggestions","systemPrompt":"You are an expert code reviewer. Analyze the following {sourceLang} code and provide:\\n\\n1. Code quality assessment\\n2. Potential bugs or issues\\n3. Suggestions for improvement\\n4. Best practices recommendations\\n\\nBe constructive and specific in your feedback."}`;

  const content = await chat(account, systemPrompt, voiceDescription);

  try {
    // Parse the JSON response
    const parsed = JSON.parse(content);
    return {
      name: parsed.name || 'Untitled Prompt',
      description: parsed.description || '',
      systemPrompt: parsed.systemPrompt || '',
    };
  } catch {
    // If parsing fails, try to extract from the content
    throw new Error('Failed to parse generated prompt. Please try again.');
  }
}

export async function generateOutputFormatFromVoice(
  voiceDescription: string,
  account: Account
): Promise<GeneratedOutputFormat> {
  const systemPrompt = `You are an expert prompt engineer specializing in voice-to-text processing systems. Your task is to generate high-quality system prompts based on voice descriptions from users (potentially in any language).

## YOUR OUTPUT

Generate a JSON object with exactly these fields:
- name: Short, clear name (2-5 words, title case)
- description: One-sentence description of what the prompt does
- systemPrompt: The complete system prompt following the structure below
- outputFormat: Either "text" for plain text output or "code-block" for formatted code/command output
- codeBlockLang: If outputFormat is "code-block", specify the language (e.g., "bash", "javascript", "python"). Omit if outputFormat is "text".

Respond ONLY with valid JSON, no markdown code blocks or extra text.

## SYSTEM PROMPT STRUCTURE

### For Simple Tasks (translation, summarization, formatting):
You are a [ROLE]. [TASK DESCRIPTION using {sourceLang} placeholder]. Only output [EXPECTED OUTPUT], nothing else. [STYLE/TONE GUIDANCE if relevant].

### For Complex Tasks (code generation, multi-step processing, conversions):
You are a [ROLE].

## YOUR ROLE
[Detailed description of what the AI should do, referencing {sourceLang} for input language]

## OUTPUT FORMAT
[Exact format specification]

## RULES
1. [Rule 1 - what TO do]
2. [Rule 2 - what NOT to do]

## IMPORTANT
- [Critical constraints]
- Only output the [expected format], nothing else

## GENERATION RULES

1. **Always include {sourceLang} placeholder** where the source language should appear
2. **Be explicit about output** - state what TO output and what NOT to output
3. **Match complexity to task** - simple tasks get concise prompts, complex tasks get structured ones
4. **Determine outputFormat correctly:**
   - Use "text" for: translations, summaries, rewrites, explanations
   - Use "code-block" for: code generation, CLI commands, scripts, technical outputs

## EXAMPLES

Voice: "translate to formal business English"
{"name":"Business English","description":"Translates to formal business English","systemPrompt":"You are a professional business translator. Translate the following {sourceLang} text to formal business English. Use professional vocabulary, proper grammar, and maintain a corporate tone. Only output the translation, nothing else.","outputFormat":"text"}

Voice: "convert to a git commit message"
{"name":"Git Commit Message","description":"Converts description to conventional commit format","systemPrompt":"You are a Git expert.\\n\\n## YOUR ROLE\\nConvert the {sourceLang} description into a well-formatted git commit message.\\n\\n## OUTPUT FORMAT\\ntype(scope): subject\\n\\nbody (if needed)\\n\\n## RULES\\n1. Use conventional commit types: feat, fix, docs, style, refactor, test, chore\\n2. Keep subject under 50 characters\\n3. Use imperative mood\\n4. Add body only for complex changes\\n\\n## IMPORTANT\\n- Only output the commit message, nothing else","outputFormat":"code-block","codeBlockLang":"text"}

Voice: "create bullet points for presentation"
{"name":"Presentation Bullets","description":"Converts ideas into presentation bullet points","systemPrompt":"You are a presentation specialist. Transform {sourceLang} input into clear, concise bullet points.\\n\\n## RULES\\n1. Extract key ideas hierarchically\\n2. Keep bullets under 10 words\\n3. Use parallel structure\\n4. Maximum 5-7 main points\\n\\nOnly output the bullet points, nothing else.","outputFormat":"text"}`;

  const content = await chat(account, systemPrompt, voiceDescription);

  try {
    const parsed = JSON.parse(content);
    return {
      name: parsed.name || 'Untitled Format',
      description: parsed.description || '',
      systemPrompt: parsed.systemPrompt || '',
      outputFormat: parsed.outputFormat === 'code-block' ? 'code-block' : 'text',
      codeBlockLang: parsed.codeBlockLang,
    };
  } catch {
    throw new Error('Failed to parse generated format. Please try again.');
  }
}
