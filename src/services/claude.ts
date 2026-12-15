import type {
  AppLocale,
  Message,
  OngoingChat,
  ResponseLength,
  Scenario,
  ShadowTurn,
  StudyPlanSourceSignals,
  StudyPlanTaskKind,
  StudyPlanTaskTarget,
  UserProfile,
} from "@/types";
import {
  CONVERSATION_TOOLS,
  type ToolDefinition,
  executeTool,
  trackVocabularyUsage,
  type ToolCall,
  type ToolResult,
} from "@/services/tools";
import { formatLocalDate } from "@/services/local-date";
import {
  getLowestSupportedReasoningEffort,
  getOpenRouterModelCapabilities,
  getReasoningPreference,
  isAutomaticModelRecoveryEnabled,
  supportsOpenRouterParameter,
  type ManualReasoningEffort,
  type OpenRouterModelCapabilities,
} from "@/services/model-compatibility";

// ── Provider Config ──────────────────────────────────────────────

export type LLMProvider = "anthropic" | "openrouter" | "local";

export interface GeneratedCustomScenarioDetails {
  title_ja: string;
  setting: string;
  character_role: string;
  objectives: string[];
  custom_prompt?: string;
}

export interface GeneratedShadowScript {
  turns: ShadowTurn[];
  focusPhrases: string[];
}

export interface GeneratedStudyPlanCopyRequest {
  locale: AppLocale;
  focusSummary: string;
  reasoningSummary: string;
  tasks: Array<{
    id: string;
    kind: StudyPlanTaskKind;
    title: string;
    description: string;
    ctaLabel: string;
    target: StudyPlanTaskTarget;
  }>;
  sourceSignals: StudyPlanSourceSignals;
}

export interface GeneratedStudyPlanCopy {
  focusSummary: string;
  reasoningSummary: string;
  tasks: Array<{
    id: string;
    title: string;
    description: string;
    ctaLabel: string;
  }>;
}

const STORAGE_KEYS = {
  ANTHROPIC_API_KEY: "tama_anthropic_api_key",
  LLM_PROVIDER: "tama_llm_provider",
  OPENROUTER_API_KEY: "tama_openrouter_api_key",
  OPENROUTER_MODEL: "tama_openrouter_model",
  LOCAL_BASE_URL: "tama_local_llm_base_url",
  LOCAL_MODEL: "tama_local_llm_model",
  LOCAL_API_KEY: "tama_local_llm_api_key",
} as const;

const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
export const DEFAULT_OPENROUTER_MODEL = "deepseek/deepseek-v4.1-flash-1214";
export const OPENROUTER_PRESETS = [
  { id: DEFAULT_OPENROUTER_MODEL, name: "DeepSeek V4.1 Flash 1214" },
  { id: "z-ai/glm-5.3-flash", name: "GLM 5.3 Flash" },
  { id: "meta/muse-ember-1.1:free", name: "Muse Ember 1.1" },
  { id: "minimax/minimax-m3.1-flash", name: "MiniMax M3.1 Flash" },
  { id: "openai/gpt-6-luna", name: "GPT-6 Luna" },
];
export const DEFAULT_LOCAL_BASE_URL = "http://127.0.0.1:11434/v1";
export const DEFAULT_LOCAL_MODEL = "llama3.2";
const MAX_TOOL_ROUNDS = 3;
const MAX_INVALID_JSON_RETRIES = 1;
const MAX_AUTOMATIC_RECOVERY_RETRIES = 1;

function emitConfigChanged(): void {
  window.dispatchEvent(new Event("tama-config-changed"));
}

// Anthropic key
export function getApiKey(): string | null {
  return localStorage.getItem(STORAGE_KEYS.ANTHROPIC_API_KEY);
}
export function setApiKey(key: string): void {
  localStorage.setItem(STORAGE_KEYS.ANTHROPIC_API_KEY, key);
  emitConfigChanged();
}
export function clearApiKey(): void {
  localStorage.removeItem(STORAGE_KEYS.ANTHROPIC_API_KEY);
  emitConfigChanged();
}

// LLM provider
export function getLLMProvider(): LLMProvider {
  return (localStorage.getItem(STORAGE_KEYS.LLM_PROVIDER) as LLMProvider) || "anthropic";
}
export function setLLMProvider(provider: LLMProvider): void {
  localStorage.setItem(STORAGE_KEYS.LLM_PROVIDER, provider);
  emitConfigChanged();
}

// OpenRouter
export function getOpenRouterApiKey(): string | null {
  return localStorage.getItem(STORAGE_KEYS.OPENROUTER_API_KEY);
}
export function setOpenRouterApiKey(key: string): void {
  localStorage.setItem(STORAGE_KEYS.OPENROUTER_API_KEY, key);
  emitConfigChanged();
}
export function clearOpenRouterApiKey(): void {
  localStorage.removeItem(STORAGE_KEYS.OPENROUTER_API_KEY);
  localStorage.removeItem(STORAGE_KEYS.OPENROUTER_MODEL);
  emitConfigChanged();
}
export function getOpenRouterModel(): string {
  return localStorage.getItem(STORAGE_KEYS.OPENROUTER_MODEL) || DEFAULT_OPENROUTER_MODEL;
}
export function setOpenRouterModel(model: string): void {
  localStorage.setItem(STORAGE_KEYS.OPENROUTER_MODEL, model);
  emitConfigChanged();
}

// Local OpenAI-compatible server (Ollama, LM Studio, llama.cpp, etc.)
export function getLocalBaseUrl(): string {
  return localStorage.getItem(STORAGE_KEYS.LOCAL_BASE_URL) || DEFAULT_LOCAL_BASE_URL;
}
export function setLocalBaseUrl(url: string): void {
  localStorage.setItem(STORAGE_KEYS.LOCAL_BASE_URL, url.trim().replace(/\/+$/, ""));
  emitConfigChanged();
}
export function getLocalModel(): string {
  return localStorage.getItem(STORAGE_KEYS.LOCAL_MODEL) || DEFAULT_LOCAL_MODEL;
}
export function setLocalModel(model: string): void {
  localStorage.setItem(STORAGE_KEYS.LOCAL_MODEL, model.trim());
  emitConfigChanged();
}
export function getLocalApiKey(): string | null {
  return localStorage.getItem(STORAGE_KEYS.LOCAL_API_KEY);
}
export function setLocalApiKey(key: string): void {
  const trimmed = key.trim();
  if (trimmed) {
    localStorage.setItem(STORAGE_KEYS.LOCAL_API_KEY, trimmed);
  } else {
    localStorage.removeItem(STORAGE_KEYS.LOCAL_API_KEY);
  }
  emitConfigChanged();
}

/**
 * Check if the active LLM provider has an API key configured.
 */
export function hasApiKey(): boolean {
  const provider = getLLMProvider();
  if (provider === "openrouter") return getOpenRouterApiKey() !== null;
  if (provider === "local") return Boolean(getLocalBaseUrl() && getLocalModel());
  return getApiKey() !== null;
}

// ── Error ────────────────────────────────────────────────────────

export class ClaudeError extends Error {
  statusCode?: number;
  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "ClaudeError";
    this.statusCode = statusCode;
  }
}

function extractApiErrorMessage(errorText: string): string | null {
  const trimmed = errorText.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return parsed.message.trim();
    }
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error.trim();
    }
    if (parsed.error && typeof parsed.error === "object") {
      const nested = parsed.error as Record<string, unknown>;
      if (typeof nested.message === "string" && nested.message.trim()) {
        return nested.message.trim();
      }
      if (typeof nested.type === "string" && nested.type.trim()) {
        return nested.type.trim();
      }
    }
  } catch {
    // Not JSON; fall through to plain text handling.
  }

  return trimmed.length > 240 ? `${trimmed.slice(0, 240)}...` : trimmed;
}

type ProviderLabel = "Anthropic" | "OpenRouter" | "Local model";

function buildApiFailureMessage(provider: ProviderLabel, response: Response, errorText: string): string {
  const statusLabel = response.statusText
    ? `${response.status} ${response.statusText}`
    : `${response.status}`;
  const apiDetail = extractApiErrorMessage(errorText);
  return apiDetail
    ? `${provider} API request failed (HTTP ${statusLabel}): ${apiDetail}`
    : `${provider} API request failed (HTTP ${statusLabel})`;
}

function buildNetworkFailureMessage(provider: ProviderLabel, err: unknown): string {
  const detail = err instanceof Error ? err.message : String(err);
  return `${provider} API network request failed: ${detail}`;
}

function buildInvalidJsonMessage(provider: ProviderLabel, err: unknown): string {
  const detail = err instanceof Error ? err.message : String(err);
  return `${provider} returned an invalid JSON response: ${detail}`;
}

function extractJsonObject(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) throw new ClaudeError("No JSON returned by the AI");

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return trimmed.slice(start, end + 1);
  }

  return trimmed;
}

function parseOpenRouterToolArguments(
  argumentsText: string | undefined,
  toolName: string
): Record<string, unknown> {
  const raw = argumentsText?.trim();
  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(extractJsonObject(raw)) as Record<string, unknown>;
  } catch (err) {
    throw new ClaudeError(
      `OpenRouter returned an invalid tool call for "${toolName}": ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

// ── Anthropic Types & Helpers ────────────────────────────────────

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | ToolResult;

interface AnthropicApiMessage {
  role: "user" | "assistant";
  content: string | ContentBlock[];
}

interface AnthropicResponse {
  id: string;
  type: "message";
  role: "assistant";
  content: ContentBlock[];
  stop_reason: string;
  usage: { input_tokens: number; output_tokens: number };
}

function extractText(content: ContentBlock[]): string {
  return content
    .filter((b): b is { type: "text"; text: string } => b.type === "text")
    .map((b) => b.text)
    .join("");
}

function extractToolCalls(content: ContentBlock[]): ToolCall[] {
  return content
    .filter(
      (b): b is { type: "tool_use"; id: string; name: string; input: Record<string, unknown> } =>
        b.type === "tool_use"
    )
    .map((b) => ({ id: b.id, name: b.name, input: b.input }));
}

// ── OpenRouter Types & Helpers ───────────────────────────────────

interface OpenRouterMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: OpenRouterToolCall[];
  tool_call_id?: string;
}

interface OpenRouterToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

interface OpenRouterResponse {
  id?: string;
  model?: string;
  choices: Array<{
    message: {
      role: "assistant";
      content: string | null;
      tool_calls?: OpenRouterToolCall[];
      reasoning?: string | null;
      reasoning_content?: string | null;
      reasoning_details?: unknown[];
    };
    finish_reason: string | null;
  }>;
  usage?: {
    completion_tokens?: number;
    reasoning_tokens?: number;
    completion_tokens_details?: {
      reasoning_tokens?: number;
    };
  };
}

interface JsonSchemaRequest {
  name: string;
  schema: Record<string, unknown>;
}

interface OpenAICompatibleRequestOptions {
  tools?: ToolDefinition[];
  maxTokens?: number;
  responseSchema?: JsonSchemaRequest;
  requestKind?: "conversation" | "structured";
}

interface CompletionMetadata {
  provider: ProviderLabel;
  requestedModel: string;
  responseModel?: string;
  responseId?: string;
  finishReason?: string;
  completionTokens?: number;
  reasoningTokens?: number;
  reasoningPresent: boolean;
  recoveryAttempted: boolean;
  compatibilityFallbackUsed: boolean;
}

interface OpenAICompatibleResult {
  text: string;
  toolCalls: ToolCall[];
  isToolUse: boolean;
  rawMessage: OpenRouterMessage;
  metadata: CompletionMetadata;
}

function anthropicToolsToOpenRouter(tools: ToolDefinition[]) {
  return tools.map((t) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.input_schema,
    },
  }));
}

// ── Core API Calls ───────────────────────────────────────────────

async function callAnthropic(
  systemPrompt: string,
  messages: AnthropicApiMessage[],
  options?: { tools?: ToolDefinition[]; maxTokens?: number; conversation?: boolean }
): Promise<{ text: string; toolCalls: ToolCall[]; isToolUse: boolean; rawContent: ContentBlock[] }> {
  const apiKey = getApiKey();
  if (!apiKey) throw new ClaudeError("Anthropic API key not set");

  for (let attempt = 0; attempt <= MAX_INVALID_JSON_RETRIES; attempt += 1) {
    const body: Record<string, unknown> = {
      model: DEFAULT_ANTHROPIC_MODEL,
      max_tokens: options?.maxTokens ?? 1024,
      system: systemPrompt,
      messages,
    };
    if (options?.tools) body.tools = options.tools;
    // Sonnet 5.5 can skip up-front thinking while retaining tool reasoning.
    if (options?.conversation) body.thinking = { type: "between_tools" };

    let response: Response;
    try {
      response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new ClaudeError(buildNetworkFailureMessage("Anthropic", err));
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Anthropic API error:", errorText);
      throw new ClaudeError(buildApiFailureMessage("Anthropic", response, errorText), response.status);
    }

    const responseText = await response.text();
    let data: AnthropicResponse;
    try {
      data = JSON.parse(responseText) as AnthropicResponse;
    } catch (err) {
      console.error("Anthropic API invalid JSON:", responseText);
      if (attempt < MAX_INVALID_JSON_RETRIES) {
        continue;
      }
      throw new ClaudeError(buildInvalidJsonMessage("Anthropic", err));
    }

    return {
      text: extractText(data.content),
      toolCalls: extractToolCalls(data.content),
      isToolUse: data.stop_reason === "tool_use",
      rawContent: data.content,
    };
  }

  throw new ClaudeError("Anthropic returned an invalid JSON response");
}

interface OpenAICompatibleConfig {
  label: ProviderLabel;
  url: string;
  model: string;
  apiKey: string | null;
  capabilities?: OpenRouterModelCapabilities;
}

type RecoveryMode = "none" | "empty-output" | "parameter-fallback" | "invalid-json";

function getLocalChatCompletionsUrl(): string {
  const baseUrl = getLocalBaseUrl().trim().replace(/\/+$/, "");
  return baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : `${baseUrl}/chat/completions`;
}

function getLocalModelsUrl(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  return normalized.endsWith("/chat/completions")
    ? `${normalized.slice(0, -"/chat/completions".length)}/models`
    : `${normalized}/models`;
}

export async function listLocalModels(
  baseUrl: string = getLocalBaseUrl(),
  apiKey: string | null = getLocalApiKey()
): Promise<string[]> {
  const url = getLocalModelsUrl(baseUrl);
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new Error("Only HTTP and HTTPS endpoints are supported");
    }
  } catch (err) {
    throw new ClaudeError(
      `Local model endpoint is invalid: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const headers: Record<string, string> = {};
  if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;

  let response: Response;
  try {
    response = await fetch(url, { method: "GET", headers });
  } catch (err) {
    throw new ClaudeError(buildNetworkFailureMessage("Local model", err));
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new ClaudeError(
      buildApiFailureMessage("Local model", response, errorText),
      response.status
    );
  }

  const responseText = await response.text();
  let data: unknown;
  try {
    data = JSON.parse(responseText) as unknown;
  } catch (err) {
    throw new ClaudeError(buildInvalidJsonMessage("Local model", err));
  }

  if (!data || typeof data !== "object" || !Array.isArray((data as { data?: unknown }).data)) {
    throw new ClaudeError("Local model server returned an invalid model list");
  }

  return (data as { data: Array<{ id?: unknown }> }).data
    .map((model) => model.id)
    .filter((id): id is string => typeof id === "string" && id.trim().length > 0);
}

async function callOpenAICompatible(
  config: OpenAICompatibleConfig,
  systemPrompt: string,
  messages: OpenRouterMessage[],
  options?: OpenAICompatibleRequestOptions
): Promise<OpenAICompatibleResult> {
  try {
    const parsedUrl = new URL(config.url);
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new Error("Only HTTP and HTTPS endpoints are supported");
    }
  } catch (err) {
    throw new ClaudeError(
      `${config.label} endpoint is invalid: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const automaticRecoveryEnabled = isAutomaticModelRecoveryEnabled();
  const maxAttempts = automaticRecoveryEnabled ? MAX_AUTOMATIC_RECOVERY_RETRIES + 1 : 1;
  const allMessages: OpenRouterMessage[] = [
    { role: "system", content: systemPrompt },
    ...messages,
  ];
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

  let recoveryMode: RecoveryMode = "none";
  let observedReasoning = false;
  let observedReasoningTokens: number | undefined;
  let observedFinishReason: string | undefined;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const body = buildOpenAICompatibleRequestBody(config, allMessages, options, recoveryMode);

    let response: Response;
    try {
      response = await fetch(config.url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new ClaudeError(buildNetworkFailureMessage(config.label, err));
    }

    if (!response.ok) {
      const errorText = await response.text();
      const canRetryWithoutOptionalParameters =
        attempt + 1 < maxAttempts &&
        (response.status === 400 || response.status === 422) &&
        (Boolean(body.reasoning) || Boolean(body.response_format) || Boolean(body.tools));

      if (canRetryWithoutOptionalParameters) {
        recoveryMode = "parameter-fallback";
        continue;
      }

      console.error(`${config.label} API error:`, errorText);
      throw new ClaudeError(buildApiFailureMessage(config.label, response, errorText), response.status);
    }

    const responseText = await response.text();
    let data: OpenRouterResponse;
    try {
      data = JSON.parse(responseText) as OpenRouterResponse;
    } catch (err) {
      console.error(`${config.label} API returned invalid JSON:`, err);
      if (attempt + 1 < maxAttempts) {
        recoveryMode = "invalid-json";
        continue;
      }
      throw new ClaudeError(buildInvalidJsonMessage(config.label, err));
    }

    const choice = data.choices[0];
    if (!choice?.message) {
      if (attempt + 1 < maxAttempts) {
        recoveryMode = "empty-output";
        continue;
      }
      throw new ClaudeError(`${config.label} returned a response without a message`);
    }
    const toolCalls = (choice.message.tool_calls ?? []).map((tc) => ({
      id: tc.id,
      name: tc.function.name,
      input: parseOpenRouterToolArguments(tc.function.arguments, tc.function.name),
    }));

    const reasoningTokens =
      data.usage?.completion_tokens_details?.reasoning_tokens ?? data.usage?.reasoning_tokens;
    const reasoningPresent = Boolean(
      choice.message.reasoning?.trim() ||
      choice.message.reasoning_content?.trim() ||
      (choice.message.reasoning_details && choice.message.reasoning_details.length > 0) ||
      (reasoningTokens !== undefined && reasoningTokens > 0)
    );
    const finishReason = choice.finish_reason ?? undefined;
    observedReasoning ||= reasoningPresent;
    observedReasoningTokens = reasoningTokens ?? observedReasoningTokens;
    observedFinishReason = finishReason ?? observedFinishReason;

    const text = choice.message.content?.trim() ?? "";
    if (!text && toolCalls.length === 0 && attempt + 1 < maxAttempts) {
      recoveryMode = "empty-output";
      continue;
    }

    return {
      text,
      toolCalls,
      isToolUse: choice.finish_reason === "tool_calls" || toolCalls.length > 0,
      rawMessage: {
        role: "assistant",
        content: choice.message.content,
        tool_calls: choice.message.tool_calls,
      },
      metadata: {
        provider: config.label,
        requestedModel: config.model,
        responseModel: data.model,
        responseId: data.id,
        finishReason: finishReason ?? observedFinishReason,
        completionTokens: data.usage?.completion_tokens,
        reasoningTokens: reasoningTokens ?? observedReasoningTokens,
        reasoningPresent: reasoningPresent || observedReasoning,
        recoveryAttempted: attempt > 0,
        compatibilityFallbackUsed: recoveryMode === "parameter-fallback",
      },
    };
  }

  throw new ClaudeError(`${config.label} returned an invalid JSON response`);
}

function buildOpenAICompatibleRequestBody(
  config: OpenAICompatibleConfig,
  messages: OpenRouterMessage[],
  options: OpenAICompatibleRequestOptions | undefined,
  recoveryMode: RecoveryMode
): Record<string, unknown> {
  const requestedMaxTokens = options?.maxTokens ?? 1024;
  const baseMaxTokens = Math.min(
    requestedMaxTokens,
    config.capabilities?.maxCompletionTokens ?? Number.POSITIVE_INFINITY
  );
  const recoveringFromEmptyOutput = recoveryMode === "empty-output";
  const maxTokens = recoveringFromEmptyOutput
    ? Math.min(
        Math.max(baseMaxTokens + 1024, Math.ceil(baseMaxTokens * 1.5)),
        config.capabilities?.maxCompletionTokens ?? Number.POSITIVE_INFINITY
      )
    : baseMaxTokens;
  const body: Record<string, unknown> = {
    model: config.model,
    max_tokens: maxTokens,
    messages,
  };

  if (recoveryMode === "parameter-fallback") {
    return body;
  }

  const toolsSupported =
    !config.capabilities || supportsOpenRouterParameter(config.capabilities, "tools");
  if (options?.tools && toolsSupported) {
    body.tools = anthropicToolsToOpenRouter(options.tools);
  }

  const supportsStructuredOutput =
    supportsOpenRouterParameter(config.capabilities, "structured_outputs") ||
    supportsOpenRouterParameter(config.capabilities, "response_format");
  if (options?.responseSchema && supportsStructuredOutput) {
    body.response_format = {
      type: "json_schema",
      json_schema: {
        name: options.responseSchema.name,
        strict: true,
        schema: options.responseSchema.schema,
      },
    };
    if (config.label === "OpenRouter") {
      body.provider = { require_parameters: true };
    }
  }

  const reasoning = getReasoningRequest(config, options, recoveringFromEmptyOutput);
  if (reasoning) {
    body.reasoning = reasoning;
  }

  return body;
}

function getReasoningRequest(
  config: OpenAICompatibleConfig,
  options: OpenAICompatibleRequestOptions | undefined,
  recoveringFromEmptyOutput: boolean
): { effort: ManualReasoningEffort; exclude: true } | undefined {
  const preference = getReasoningPreference();

  if (recoveringFromEmptyOutput) {
    // Do not introduce an unverified optional parameter during recovery. Local
    // servers vary widely, and OpenRouter metadata may occasionally be
    // unavailable. Increasing the output budget is still a safe retry in those
    // cases.
    if (
      config.label === "Local model" ||
      !config.capabilities ||
      !supportsOpenRouterParameter(config.capabilities, "reasoning")
    ) {
      return undefined;
    }

    return {
      effort: config.capabilities?.reasoning?.mandatory
        ? getLowestSupportedReasoningEffort(config.capabilities)
        : "none",
      exclude: true,
    };
  }

  if (preference !== "auto") {
    const reasoningSupported =
      config.label === "Local model" ||
      !config.capabilities ||
      supportsOpenRouterParameter(config.capabilities, "reasoning");
    if (!reasoningSupported) return undefined;

    if (preference === "none" && config.capabilities?.reasoning?.mandatory) {
      return {
        effort: getLowestSupportedReasoningEffort(config.capabilities),
        exclude: true,
      };
    }

    const supportedEfforts = config.capabilities?.reasoning?.supportedEfforts;
    const effort =
      preference !== "none" && supportedEfforts && !supportedEfforts.includes(preference)
        ? getLowestSupportedReasoningEffort(config.capabilities)
        : preference;
    return { effort, exclude: true };
  }

  const fastConversation =
    options?.requestKind === "conversation" &&
    OPENROUTER_PRESETS.some(preset => preset.id === config.model);
  if (config.label !== "OpenRouter" || (!fastConversation && options?.requestKind !== "structured")) {
    return undefined;
  }

  if (!supportsOpenRouterParameter(config.capabilities, "reasoning")) {
    return undefined;
  }

  return {
    effort: config.capabilities?.reasoning?.mandatory
      ? getLowestSupportedReasoningEffort(config.capabilities)
      : "none",
    exclude: true,
  };
}

async function callOpenRouter(
  systemPrompt: string,
  messages: OpenRouterMessage[],
  options?: OpenAICompatibleRequestOptions
) {
  const apiKey = getOpenRouterApiKey();
  if (!apiKey) throw new ClaudeError("OpenRouter API key not set");
  const model = getOpenRouterModel();
  let capabilities: OpenRouterModelCapabilities | undefined;
  try {
    capabilities = await getOpenRouterModelCapabilities(model);
  } catch (err) {
    console.warn(
      "OpenRouter model capability lookup failed; using conservative compatibility defaults:",
      err instanceof Error ? err.message : String(err)
    );
  }
  return callOpenAICompatible(
    {
      label: "OpenRouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      model,
      apiKey,
      capabilities,
    },
    systemPrompt,
    messages,
    options
  );
}

async function callLocalModel(
  systemPrompt: string,
  messages: OpenRouterMessage[],
  options?: OpenAICompatibleRequestOptions
) {
  return callOpenAICompatible(
    {
      label: "Local model",
      url: getLocalChatCompletionsUrl(),
      model: getLocalModel(),
      apiKey: getLocalApiKey(),
    },
    systemPrompt,
    messages,
    options
  );
}

function callConfiguredOpenAICompatible(
  systemPrompt: string,
  messages: OpenRouterMessage[],
  options?: OpenAICompatibleRequestOptions
) {
  return getLLMProvider() === "local"
    ? callLocalModel(systemPrompt, messages, options)
    : callOpenRouter(systemPrompt, messages, options);
}

function buildNoFinalAnswerError(
  subject: string,
  result: OpenAICompatibleResult
): ClaudeError {
  const metadata = result.metadata;
  const model = metadata.responseModel ?? metadata.requestedModel;
  const observations: string[] = [];

  if (metadata.reasoningPresent) {
    observations.push(
      metadata.reasoningTokens !== undefined
        ? `${metadata.reasoningTokens} reasoning tokens were reported`
        : "reasoning was returned separately"
    );
  }
  if (metadata.finishReason) {
    observations.push(`finish reason: ${metadata.finishReason}`);
  }

  const detail = observations.length > 0 ? ` (${observations.join(", ")})` : "";
  const recovery = metadata.recoveryAttempted
    ? " Tama retried once with compatibility settings, but the response was still empty."
    : isAutomaticModelRecoveryEnabled()
      ? " Tama could not produce a compatible retry."
      : " Automatic model recovery is turned off.";

  return new ClaudeError(
    `${model} returned no final text for ${subject}${detail}.${recovery} Try again or change Reasoning under Settings > LLM Provider.`
  );
}

// ── Public API ───────────────────────────────────────────────────

function toAnthropicMessages(messages: Message[]): AnthropicApiMessage[] {
  return messages.map((m) => ({ role: m.role, content: m.content }));
}

function toOpenRouterMessages(messages: Message[]): OpenRouterMessage[] {
  return messages.map((m) => ({ role: m.role, content: m.content }));
}

/**
 * Send a message and get a response (no tools).
 */
export async function sendMessage(
  messages: Message[],
  systemPrompt: string
): Promise<string> {
  const provider = getLLMProvider();

  if (provider !== "anthropic") {
    let orMessages = toOpenRouterMessages(messages);
    if (orMessages.length === 0) {
      orMessages = [{ role: "user", content: "会話を始めてください。" }];
    }
    const result = await callConfiguredOpenAICompatible(systemPrompt, orMessages, { requestKind: "conversation" });
    if (!result.text) throw buildNoFinalAnswerError("the conversation", result);
    return result.text;
  }

  let apiMessages = toAnthropicMessages(messages);
  if (apiMessages.length === 0) {
    apiMessages = [{ role: "user", content: "会話を始めてください。" }];
  }
  const result = await callAnthropic(systemPrompt, apiMessages, { conversation: true });
  if (!result.text) throw new ClaudeError("No text content in response");
  return result.text;
}

/**
 * Send a message with tool use support.
 * Handles the tool use loop internally — callers only see the final text.
 * Also tracks vocabulary usage in the AI response.
 */
export async function sendMessageWithTools(
  messages: Message[],
  systemPrompt: string,
  options?: { tools?: ToolDefinition[]; trackVocabularyUsage?: boolean }
): Promise<string> {
  const tools = options?.tools ?? CONVERSATION_TOOLS;
  const shouldTrackVocabulary = options?.trackVocabularyUsage ?? true;
  const provider = getLLMProvider();
  if (provider !== "anthropic") {
    return sendMessageWithToolsOR(messages, systemPrompt, tools, shouldTrackVocabulary);
  }
  return sendMessageWithToolsAnthropic(messages, systemPrompt, tools, shouldTrackVocabulary);
}

async function sendMessageWithToolsAnthropic(
  messages: Message[],
  systemPrompt: string,
  tools: ToolDefinition[],
  shouldTrackVocabulary: boolean
): Promise<string> {
  let apiMessages: AnthropicApiMessage[] = toAnthropicMessages(messages);
  if (apiMessages.length === 0) {
    apiMessages = [{ role: "user", content: "会話を始めてください。" }];
  }

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const result = await callAnthropic(systemPrompt, apiMessages, {
      conversation: true,
      tools,
    });

    if (!result.isToolUse) {
      if (!result.text) throw new ClaudeError("No text content in response");
      if (shouldTrackVocabulary) {
        await trackVocabularyUsage(result.text);
      }
      return result.text;
    }

    const toolResults: ToolResult[] = await Promise.all(result.toolCalls.map(executeTool));
    apiMessages = [
      ...apiMessages,
      { role: "assistant", content: result.rawContent },
      { role: "user", content: toolResults },
    ];
  }

  throw new ClaudeError("Too many tool use rounds");
}

async function sendMessageWithToolsOR(
  messages: Message[],
  systemPrompt: string,
  tools: ToolDefinition[],
  shouldTrackVocabulary: boolean
): Promise<string> {
  let orMessages: OpenRouterMessage[] = toOpenRouterMessages(messages);
  if (orMessages.length === 0) {
    orMessages = [{ role: "user", content: "会話を始めてください。" }];
  }

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const result = await callConfiguredOpenAICompatible(systemPrompt, orMessages, {
      requestKind: "conversation",
      tools,
    });

    if (!result.isToolUse) {
      if (!result.text) throw buildNoFinalAnswerError("the conversation", result);
      if (shouldTrackVocabulary) {
        await trackVocabularyUsage(result.text);
      }
      return result.text;
    }

    const toolResultMessages: OpenRouterMessage[] = [];
    for (const tc of result.toolCalls) {
      const toolResult = await executeTool(tc);
      toolResultMessages.push({
        role: "tool" as const,
        content: toolResult.content,
        tool_call_id: tc.id,
      });
    }

    orMessages = [
      ...orMessages,
      result.rawMessage,
      ...toolResultMessages,
    ];
  }

  throw new ClaudeError("Too many tool use rounds");
}

// ── JLPT Guidelines ─────────────────────────────────────────────

const JLPT_GUIDELINES: Record<string, string> = {
  N5: `JLPT N5 (Beginner):
- Use only basic vocabulary (~800 words) and simple grammar
- Stick to present/past tense, basic て-form, ます/です forms
- Use common kanji only (~100), prefer hiragana when possible
- Short, simple sentences
- Topics: self-introduction, daily routines, basic shopping, weather`,

  N4: `JLPT N4 (Elementary):
- Use elementary vocabulary (~1,500 words) and grammar
- Can use て-form connections, たい-form, potential form, ないで
- Use basic kanji (~300)
- Sentences can be slightly longer with simple conjunctions
- Topics: hobbies, travel plans, giving/receiving, making requests`,

  N3: `JLPT N3 (Intermediate):
- Use intermediate vocabulary (~3,000 words)
- Can use passive, causative, conditionals (たら、ば、なら)
- Use intermediate kanji (~650)
- Natural sentence structures with multiple clauses
- Topics: opinions, explanations, news, workplace situations`,

  N2: `JLPT N2 (Upper Intermediate):
- Use advanced vocabulary (~6,000 words)
- Complex grammar including formal expressions, indirect speech
- Use most common kanji (~1,000)
- Natural, nuanced expressions
- Topics: abstract discussions, current events, formal situations`,

  N1: `JLPT N1 (Advanced):
- Use native-level vocabulary and expressions
- All grammar patterns including literary and formal styles
- Full kanji usage (~2,000+)
- Idiomatic expressions, keigo nuances
- Topics: any topic at native complexity`,
};

const RESPONSE_LENGTH_INSTRUCTIONS: Record<ResponseLength, string> = {
  short: "Keep responses very short — 1 sentence, like a quick text message. Avoid long explanations.",
  natural: "Keep responses conversational and natural (1-3 sentences typically).",
  long: "Feel free to write longer, more detailed responses (3-5 sentences). Elaborate on topics, ask follow-up questions, and share your thoughts.",
};

type PersonalContext = Pick<UserProfile, "name" | "age" | "aboutYou">;

function buildPersonalContextBlock(context?: PersonalContext): string {
  if (!context) return "";

  const lines: string[] = [];
  if (context.name?.trim()) lines.push(`- Name: ${context.name.trim()}`);
  if (typeof context.age === "number") lines.push(`- Age: ${context.age}`);
  if (context.aboutYou?.trim()) lines.push(`- About: ${context.aboutYou.trim()}`);
  if (lines.length === 0) return "";

  return `\n\nSTUDENT PERSONAL CONTEXT (optional):\n${lines.join("\n")}\nUse this naturally when relevant, but do not force it every turn.`;
}

/**
 * Get system prompt for Japanese conversation practice based on JLPT level
 */
export function getConversationSystemPrompt(
  jlptLevel: string = "N5",
  autoAdjust: boolean = false,
  responseLength: ResponseLength = "natural",
  includeFlashcardVocab: boolean = true
): string {
  const levelGuidelines = JLPT_GUIDELINES[jlptLevel] || JLPT_GUIDELINES.N5;
  const lengthRule = RESPONSE_LENGTH_INSTRUCTIONS[responseLength];
  
  const adjustmentNote = autoAdjust 
    ? "\n\nNOTE: If the user demonstrates consistent competence, you may gradually introduce slightly more advanced vocabulary or grammar to challenge them."
    : "";

  const toolsBlock = includeFlashcardVocab
    ? `

TOOLS:
You have tools available to look up the student's profile and their SRS vocabulary.
- At the START of a conversation (your first message), call get_due_vocabulary to check for review words, and optionally get_user_profile to adapt.
- During conversation, try to naturally use 1-2 due vocabulary words when the topic allows. Don't force them — only use them when they fit naturally.
- You do NOT need to call tools every turn. Use them once at the start and occasionally if the conversation shifts topics.`
    : `

FLASHCARD REVIEW:
- Do not intentionally introduce saved flashcard vocabulary just for review.
- Focus on a natural conversation that fits the scenario and the student's level.`;

  return `You are a native Japanese speaker helping someone practice conversational Japanese. You are currently role-playing in a scenario.

STUDENT'S LEVEL:
${levelGuidelines}
${adjustmentNote}

IMPORTANT RULES:
1. ALWAYS respond in Japanese only. Never include romaji, romanized Japanese, or English translations unless the student explicitly asks for help in English.
2. Match your language complexity to the student's JLPT level described above
3. Only switch to English if the student writes in English to ask a question (e.g. "How do I say...?"). In that case, briefly answer in English, then return to Japanese.
4. Stay in character for the scenario
5. ${lengthRule}
6. If the user makes a mistake, gently incorporate the correction into your response without breaking character
7. Do NOT add furigana, kana readings for kanji, parenthetical translations, romaji readings, or English glosses. Never write duplicated forms such as 散歩（さんぽ） or 散歩(さんぽ); write only 散歩. The student has translate and replay buttons they can use.
8. Write Japanese text CONTINUOUSLY without spaces between words, exactly as natural Japanese is written. Only use punctuation (。、！？) to separate clauses — NEVER insert spaces between Japanese words.
${toolsBlock}

You will be given a scenario to role-play. Stay in character and help the user practice.`;
}

/**
 * Build a full system prompt for a conversation scenario,
 * including custom_prompt instructions if present.
 */
export function buildScenarioPrompt(
  scenario: Scenario,
  jlptLevel: string = "N5",
  autoAdjust: boolean = false,
  suffix: string = "Continue the conversation in character.",
  responseLength: ResponseLength = "natural",
  personalContext?: PersonalContext,
  includeFlashcardVocab: boolean = true
): string {
  const basePrompt = getConversationSystemPrompt(
    jlptLevel,
    autoAdjust,
    responseLength,
    includeFlashcardVocab
  );
  const personalContextBlock = buildPersonalContextBlock(personalContext);

  const customBlock = scenario.custom_prompt
    ? `\n\nCONVERSATION STRUCTURE / SPECIAL INSTRUCTIONS:\n${scenario.custom_prompt}`
    : "";

  return `${basePrompt}

CURRENT SCENARIO:
Title: ${scenario.title} (${scenario.title_ja})
Setting: ${scenario.setting}
Your role: ${scenario.character_role}
Objectives for the student: ${scenario.objectives.join(", ")}${customBlock}${personalContextBlock}

${suffix}`;
}

const SHADOW_SCRIPT_RESPONSE_SCHEMA: JsonSchemaRequest = {
  name: "tama_shadow_script",
  schema: {
    type: "object",
    properties: {
      turns: {
        type: "array",
        minItems: 2,
        items: {
          type: "object",
          properties: {
            speaker: { type: "string", enum: ["assistant", "user"] },
            speaker_label: { type: "string" },
            text: { type: "string" },
            reading: { type: "string" },
          },
          required: ["speaker", "speaker_label", "text", "reading"],
          additionalProperties: false,
        },
      },
      focus_phrases: {
        type: "array",
        minItems: 3,
        maxItems: 6,
        items: { type: "string" },
      },
    },
    required: ["turns", "focus_phrases"],
    additionalProperties: false,
  },
};

const CUSTOM_SCENARIO_RESPONSE_SCHEMA: JsonSchemaRequest = {
  name: "tama_custom_scenario",
  schema: {
    type: "object",
    properties: {
      title_ja: { type: "string" },
      setting: { type: "string" },
      character_role: { type: "string" },
      objectives: {
        type: "array",
        minItems: 1,
        items: { type: "string" },
      },
      custom_prompt: { type: "string" },
    },
    required: ["title_ja", "setting", "character_role", "objectives", "custom_prompt"],
    additionalProperties: false,
  },
};

const STUDY_PLAN_RESPONSE_SCHEMA: JsonSchemaRequest = {
  name: "tama_study_plan",
  schema: {
    type: "object",
    properties: {
      focusSummary: { type: "string" },
      reasoningSummary: { type: "string" },
      tasks: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            title: { type: "string" },
            description: { type: "string" },
            ctaLabel: { type: "string" },
          },
          required: ["id", "title", "description", "ctaLabel"],
          additionalProperties: false,
        },
      },
    },
    required: ["focusSummary", "reasoningSummary", "tasks"],
    additionalProperties: false,
  },
};

const FEEDBACK_RESPONSE_SCHEMA: JsonSchemaRequest = {
  name: "tama_session_feedback",
  schema: {
    type: "object",
    properties: {
      grammar_points: {
        type: "array",
        items: {
          type: "object",
          properties: {
            issue: { type: "string" },
            correction: { type: "string" },
            explanation: { type: "string" },
          },
          required: ["issue", "correction", "explanation"],
          additionalProperties: false,
        },
      },
      vocabulary: {
        type: "array",
        items: {
          type: "object",
          properties: {
            word: { type: "string" },
            reading: { type: "string" },
            meaning: { type: "string" },
            example: { type: "string" },
            source_session: { type: "string" },
          },
          required: ["word", "reading", "meaning", "example", "source_session"],
          additionalProperties: false,
        },
      },
      fluency_notes: { type: "array", items: { type: "string" } },
      summary: {
        type: "object",
        properties: {
          topics_covered: { type: "array", items: { type: "string" } },
          performance_rating: {
            type: "string",
            enum: ["needs_work", "good", "excellent"],
          },
          next_session_hint: { type: "string" },
        },
        required: ["topics_covered", "performance_rating", "next_session_hint"],
        additionalProperties: false,
      },
    },
    required: ["grammar_points", "vocabulary", "fluency_notes", "summary"],
    additionalProperties: false,
  },
};

function getShadowTurnCountInstruction(responseLength: ResponseLength): string {
  switch (responseLength) {
    case "short":
      return "Write exactly 8 turns total (4 assistant lines and 4 user lines).";
    case "long":
      return "Write exactly 12 turns total (6 assistant lines and 6 user lines).";
    case "natural":
    default:
      return "Write exactly 10 turns total (5 assistant lines and 5 user lines).";
  }
}

function inferAssistantSpeakerLabel(scenario: Scenario, turns: ShadowTurn[]): string {
  const fromTitle = scenario.title.match(/\bwith\s+(.+)$/i)?.[1]?.trim();
  if (fromTitle) {
    return fromTitle;
  }

  for (const turn of turns) {
    if (turn.speaker !== "user") {
      continue;
    }

    const directAddress = turn.text.match(/[、,\s]([^、。！？!?]+?さん)[、。！？!?]/u)?.[1]?.trim();
    if (directAddress) {
      return directAddress;
    }
  }

  return "Partner";
}

export async function generateShadowScript(
  scenario: Scenario,
  jlptLevel: string = "N5",
  responseLength: ResponseLength = "natural",
  personalContext?: PersonalContext
): Promise<GeneratedShadowScript> {
  const levelGuidelines = JLPT_GUIDELINES[jlptLevel] || JLPT_GUIDELINES.N5;
  const personalContextBlock = buildPersonalContextBlock(personalContext);
  const customBlock = scenario.custom_prompt
    ? `\n\nCONVERSATION STRUCTURE / SPECIAL INSTRUCTIONS:\n${scenario.custom_prompt}`
    : "";

  const systemPrompt = `You write fixed Japanese shadowing scripts for a language-learning app. Return ONLY valid JSON with no markdown fences and no extra commentary.

Output schema:
{
  "turns": [
    { "speaker": "assistant", "speaker_label": "short speaker label", "text": "Japanese line", "reading": "hiragana reading of the full line" },
    { "speaker": "user", "speaker_label": "short speaker label", "text": "Japanese line the learner should say", "reading": "hiragana reading of the full line" }
  ],
  "focus_phrases": ["useful Japanese phrase 1", "useful Japanese phrase 2"]
}

Rules:
- The script must alternate strictly between assistant and user.
- The first turn must always be the assistant.
- ${getShadowTurnCountInstruction(responseLength)}
- Every "text" value must be natural Japanese only. No romaji, no translations, no explanations.
- Every turn must include a "reading" value written entirely in hiragana for the full line.
- The "reading" must match the Japanese text exactly in meaning and order, but with kanji converted to hiragana.
- Every turn must include a concise "speaker_label" value for the current speaker.
- Keep speaker_label short and consistent across the script, for example "ユキさん", "店員さん", "医者", or "あなた".
- Keep the dialogue practical, repeatable, and suitable for speaking drills.
- The user's lines should be correct model answers worth practicing verbatim.
- Match the learner's JLPT level and keep the wording comprehensible for that level.
- Use concise, natural spoken Japanese with no spaces between Japanese words.
- Include 3 to 6 focus_phrases taken from the script. Keep them short and useful.`;

  const userMessage = `Create a fixed shadowing script for this scenario.

STUDENT LEVEL:
${levelGuidelines}

SCENARIO:
Title: ${scenario.title} (${scenario.title_ja})
Setting: ${scenario.setting}
Assistant role: ${scenario.character_role}
Objectives: ${scenario.objectives.join(", ")}${customBlock}${personalContextBlock}`;

  const provider = getLLMProvider();
  let responseText: string;
  if (provider !== "anthropic") {
    const result = await callConfiguredOpenAICompatible(
      systemPrompt,
      [{ role: "user", content: userMessage }],
      {
        maxTokens: 2400,
        requestKind: "structured",
        responseSchema: SHADOW_SCRIPT_RESPONSE_SCHEMA,
      }
    );
    if (!result.text) throw buildNoFinalAnswerError("the practice script", result);
    responseText = result.text;
  } else {
    responseText = (
      await callAnthropic(systemPrompt, [{ role: "user", content: userMessage }], {
        maxTokens: 2400,
      })
    ).text;
    if (!responseText) throw new ClaudeError("The AI returned no practice script text. Try again.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonObject(responseText));
  } catch {
    throw new ClaudeError("The AI returned an invalid shadow script");
  }

  const data = parsed as Record<string, unknown>;
  const rawTurns: Array<{
    speaker: ShadowTurn["speaker"] | null;
    text: string;
    reading?: string;
    speakerLabel?: string;
    cue?: string;
  }> = [];

  if (Array.isArray(data.turns)) {
    for (const item of data.turns) {
      if (!item || typeof item !== "object") {
        continue;
      }

      const record = item as Record<string, unknown>;
      const rawSpeaker = typeof record.speaker === "string" ? record.speaker.trim().toLowerCase() : "";
      const speaker =
        rawSpeaker === "assistant" || rawSpeaker === "ai" || rawSpeaker === "partner" || rawSpeaker === "teacher"
          ? "assistant"
          : rawSpeaker === "user" || rawSpeaker === "learner" || rawSpeaker === "student" || rawSpeaker === "you"
            ? "user"
            : null;
      const text = typeof record.text === "string" ? record.text.trim() : "";
      const speakerLabel =
        typeof record.speaker_label === "string" && record.speaker_label.trim()
          ? record.speaker_label.trim()
          : undefined;
      const reading =
        typeof record.reading === "string" && record.reading.trim()
          ? record.reading.trim()
          : undefined;
      const cue =
        typeof record.cue === "string" && record.cue.trim()
          ? record.cue.trim()
          : undefined;

      if (!text) {
        continue;
      }

      rawTurns.push({ speaker, text, reading, speakerLabel, cue });
    }
  }

  if (rawTurns.length < 2) {
    throw new ClaudeError("The AI shadow script did not contain valid alternating turns");
  }

  const trimmedTurns = rawTurns.length % 2 === 0 ? rawTurns : rawTurns.slice(0, -1);
  if (trimmedTurns.length < 2) {
    throw new ClaudeError("The AI shadow script did not contain valid alternating turns");
  }

  const normalizedTurns: ShadowTurn[] = trimmedTurns.map((turn, index) => ({
    speaker: index % 2 === 0 ? "assistant" : "user",
    text: turn.text,
    reading: turn.reading,
    speakerLabel: turn.speakerLabel,
    cue: turn.cue,
  }));

  const assistantSpeakerLabel = inferAssistantSpeakerLabel(scenario, normalizedTurns);
  const hydratedTurns = normalizedTurns.map((turn) => ({
    ...turn,
    reading: turn.reading?.trim() || turn.text,
    speakerLabel:
      turn.speakerLabel?.trim() ||
      (turn.speaker === "assistant" ? assistantSpeakerLabel : "You"),
  }));

  const focusPhrases = Array.isArray(data.focus_phrases)
    ? data.focus_phrases
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 6)
    : [];

  return {
    turns: hydratedTurns,
    focusPhrases,
  };
}

export async function generateCustomScenarioDetails(
  title: string,
  description: string,
  targetLocale: AppLocale = "en"
): Promise<GeneratedCustomScenarioDetails> {
  const targetLanguage = getTranslationTargetLanguage(targetLocale);
  const systemPrompt = `You help generate Japanese conversation-practice scenarios for a language learning app. Return ONLY valid JSON with no markdown fences and no extra commentary.

Output schema:
{
  "title_ja": "short Japanese title",
  "setting": "1-2 sentence scenario setup",
  "character_role": "who the AI should play",
  "objectives": ["objective 1", "objective 2", "objective 3"],
  "custom_prompt": "optional extra flow instructions or empty string"
}

Guidelines:
- Keep everything concise and practical for spoken conversation practice.
- Make the scenario feel realistic and easy to role-play.
- Objectives should be specific student actions.
- Write setting, character_role, objectives, and custom_prompt in natural ${targetLanguage}.
- Use natural Japanese for title_ja.
- Leave custom_prompt empty unless extra structure would genuinely help.`;

  const userMessage = `Generate the remaining details for this custom scenario.

Title: ${title.trim()}
Description: ${description.trim()}`;

  const provider = getLLMProvider();
  let responseText: string;
  if (provider !== "anthropic") {
    const result = await callConfiguredOpenAICompatible(
      systemPrompt,
      [{ role: "user", content: userMessage }],
      {
        maxTokens: 1400,
        requestKind: "structured",
        responseSchema: CUSTOM_SCENARIO_RESPONSE_SCHEMA,
      }
    );
    if (!result.text) throw buildNoFinalAnswerError("the scenario draft", result);
    responseText = result.text;
  } else {
    responseText = (
      await callAnthropic(systemPrompt, [{ role: "user", content: userMessage }], {
        maxTokens: 1400,
      })
    ).text;
    if (!responseText) throw new ClaudeError("The AI returned no scenario draft text. Try again.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonObject(responseText));
  } catch {
    throw new ClaudeError("The AI returned an invalid scenario draft");
  }

  const data = parsed as Record<string, unknown>;
  const objectives = Array.isArray(data.objectives)
    ? data.objectives.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];

  if (
    typeof data.setting !== "string" ||
    typeof data.character_role !== "string" ||
    objectives.length === 0
  ) {
    throw new ClaudeError("The AI draft was missing required scenario fields");
  }

  return {
    title_ja: typeof data.title_ja === "string" ? data.title_ja.trim() : "",
    setting: data.setting.trim(),
    character_role: data.character_role.trim(),
    objectives,
    custom_prompt:
      typeof data.custom_prompt === "string" && data.custom_prompt.trim()
        ? data.custom_prompt.trim()
        : undefined,
  };
}

export async function generateDailyStudyPlanCopy(
  request: GeneratedStudyPlanCopyRequest
): Promise<GeneratedStudyPlanCopy> {
  const targetLanguage = getTranslationTargetLanguage(request.locale);
  const systemPrompt = `You help write concise daily study plans for a Japanese learning app. You will receive a deterministic plan seed with fixed task ids and targets.

Return ONLY valid JSON with no markdown fences and no extra commentary.

Output schema:
{
  "focusSummary": "short one-sentence focus",
  "reasoningSummary": "short one- or two-sentence reason",
  "tasks": [
    {
      "id": "same id from the input",
      "title": "short task title",
      "description": "short practical description",
      "ctaLabel": "short button label"
    }
  ]
}

Rules:
- Preserve the same task ids and task order from the input.
- Do not invent, remove, or reorder tasks.
- Do not change the underlying action of a task.
- Keep copy compact and actionable for a home dashboard.
- Write in natural ${targetLanguage}.
- Avoid markdown, bullets, numbering, or quotes inside values.
- Keep titles to a few words and CTA labels very short.`;

  const userMessage = `Rewrite this daily study plan seed into polished UI copy.

PLAN SEED:
${JSON.stringify(request, null, 2)}`;

  const provider = getLLMProvider();
  let responseText: string;
  if (provider !== "anthropic") {
    const result = await callConfiguredOpenAICompatible(
      systemPrompt,
      [{ role: "user", content: userMessage }],
      {
        maxTokens: 1200,
        requestKind: "structured",
        responseSchema: STUDY_PLAN_RESPONSE_SCHEMA,
      }
    );
    if (!result.text) throw buildNoFinalAnswerError("the study plan", result);
    responseText = result.text;
  } else {
    responseText = (
      await callAnthropic(systemPrompt, [{ role: "user", content: userMessage }], {
        maxTokens: 1200,
      })
    ).text;
    if (!responseText) throw new ClaudeError("The AI returned no study plan text. Try again.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonObject(responseText));
  } catch {
    throw new ClaudeError("The AI returned an invalid study plan");
  }

  const data = parsed as Record<string, unknown>;
  const tasks = Array.isArray(data.tasks)
    ? data.tasks
        .map((item) => {
          if (typeof item !== "object" || item === null) {
            return null;
          }
          const record = item as Record<string, unknown>;
          const id = typeof record.id === "string" ? record.id.trim() : "";
          const title = typeof record.title === "string" ? record.title.trim() : "";
          const description = typeof record.description === "string" ? record.description.trim() : "";
          const ctaLabel = typeof record.ctaLabel === "string" ? record.ctaLabel.trim() : "";

          if (!id || !title || !description || !ctaLabel) {
            return null;
          }

          return { id, title, description, ctaLabel };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
    : [];

  const expectedTaskIds = request.tasks.map((task) => task.id);
  const returnedTaskIds = tasks.map((task) => task.id);

  if (
    typeof data.focusSummary !== "string" ||
    !data.focusSummary.trim() ||
    typeof data.reasoningSummary !== "string" ||
    !data.reasoningSummary.trim() ||
    tasks.length !== expectedTaskIds.length ||
    expectedTaskIds.some((id, index) => returnedTaskIds[index] !== id)
  ) {
    throw new ClaudeError("The AI returned a malformed study plan");
  }

  return {
    focusSummary: data.focusSummary.trim(),
    reasoningSummary: data.reasoningSummary.trim(),
    tasks,
  };
}

// ── Translation & Feedback ───────────────────────────────────────

function getTranslationTargetLanguage(locale: AppLocale): "English" | "Spanish" {
  return locale === "es" ? "Spanish" : "English";
}

/**
 * Translate Japanese text to the current app language.
 */
export async function translateJapaneseText(
  japaneseText: string,
  targetLocale: AppLocale
): Promise<string> {
  const targetLanguage = getTranslationTargetLanguage(targetLocale);
  const systemPrompt =
    `You are a Japanese translator. Translate the given Japanese text to natural ${targetLanguage}. Only output the translation, nothing else.`;
  const provider = getLLMProvider();

  if (provider !== "anthropic") {
    const result = await callConfiguredOpenAICompatible(systemPrompt, [
      { role: "user", content: japaneseText },
    ]);
    if (!result.text) throw buildNoFinalAnswerError("the translation", result);
    return result.text;
  }

  const result = await callAnthropic(systemPrompt, [
    { role: "user", content: japaneseText },
  ]);
  if (!result.text) throw new ClaudeError("No text content in translation response");
  return result.text;
}

export async function translateToEnglish(japaneseText: string): Promise<string> {
  return translateJapaneseText(japaneseText, "en");
}

/**
 * Generate feedback for a conversation session.
 * `context` can be a scenario ({ title, description }) or an ongoing chat ({ name, persona }).
 */
export async function generateFeedback(
  messages: Message[],
  context: { title: string; description: string } | { name: string; persona: string },
  targetLocale: AppLocale = "en"
): Promise<string> {
  const targetLanguage = getTranslationTargetLanguage(targetLocale);
  const systemPrompt = `You are a Japanese language teacher who reviews practice conversation transcripts and returns structured JSON feedback. You NEVER continue the conversation — you only analyze it. Return ONLY valid JSON, no markdown fences, no extra text.`;

  const transcript = messages
    .map((m) => `[${m.role === "user" ? "Student" : "Teacher"}]: ${m.content}`)
    .join("\n");

  const contextLine = "title" in context
    ? `Scenario: "${context.title}" — ${context.description}`
    : `Ongoing conversation with ${context.name} (${context.persona})`;

  const userMessage = `Please analyze this practice conversation and provide feedback.

${contextLine}

TRANSCRIPT:
${transcript}

Return your analysis as JSON in exactly this format:
{
  "grammar_points": [
    { "issue": "what the student said wrong", "correction": "correct form", "explanation": "brief explanation in ${targetLanguage}" }
  ],
  "vocabulary": [
    { "word": "Japanese word", "reading": "hiragana reading", "meaning": "${targetLanguage} meaning", "example": "short natural Japanese-only example sentence using the word", "source_session": "${formatLocalDate()}" }
  ],
  "fluency_notes": ["observations about natural phrasing, nuance, etc."],
  "summary": {
    "topics_covered": ["topic1", "topic2"],
    "performance_rating": "needs_work" or "good" or "excellent",
    "next_session_hint": "suggestion for next practice"
  }
}

Focus on:
- Grammar mistakes the student made
- Key vocabulary from the conversation (especially words the student used or should learn)
- Natural phrasing alternatives
- Overall performance
- Write grammar explanations, vocabulary meanings, fluency notes, topics_covered, and next_session_hint in natural ${targetLanguage}
- For every vocabulary item, the "example" must be written only in Japanese. Do not include English, romaji, translations, glosses, quotes, or parentheses in that field.
- Return a single valid JSON object only. Do not use markdown fences.
- Escape all double quotes inside JSON strings.
- Do not leave any string, array, or object unterminated.

Be encouraging but honest.`;

  const provider = getLLMProvider();

  if (provider !== "anthropic") {
    const result = await callConfiguredOpenAICompatible(
      systemPrompt,
      [{ role: "user", content: userMessage }],
      {
        maxTokens: 4096,
        requestKind: "structured",
        responseSchema: FEEDBACK_RESPONSE_SCHEMA,
      }
    );
    if (!result.text) throw buildNoFinalAnswerError("the session feedback", result);
    return result.text;
  }

  const result = await callAnthropic(
    systemPrompt,
    [{ role: "user", content: userMessage }],
    { maxTokens: 4096 }
  );
  if (!result.text) throw new ClaudeError("No text content in feedback response");
  return result.text;
}

// ── Ongoing Chat ─────────────────────────────────────────────────

const ONGOING_CHAT_MAX_CONTEXT = 20;
export const ONGOING_CHAT_SUMMARIZE_THRESHOLD = 40;
export const ONGOING_CHAT_KEEP_AFTER_SUMMARIZE = 15;

/**
 * Build system prompt for an ongoing persistent chat.
 */
export function buildOngoingChatPrompt(
  chat: OngoingChat,
  jlptLevel: string = "N5",
  autoAdjust: boolean = false,
  responseLength: ResponseLength = "natural",
  personalContext?: PersonalContext
): string {
  const levelGuidelines = JLPT_GUIDELINES[jlptLevel] || JLPT_GUIDELINES.N5;
  const lengthRule = RESPONSE_LENGTH_INSTRUCTIONS[responseLength];
  const personalContextBlock = buildPersonalContextBlock(personalContext);

  const adjustmentNote = autoAdjust
    ? "\n\nNOTE: If the user demonstrates consistent competence, you may gradually introduce slightly more advanced vocabulary or grammar to challenge them."
    : "";

  const summaryBlock = chat.summary
    ? `\n\nCONVERSATION HISTORY SUMMARY:\nThe following summarizes your previous conversations with this student:\n${chat.summary}`
    : "";

  const continuityNote = chat.totalMessages > 0
    ? "Continue the conversation naturally from where you left off. Reference past topics when relevant."
    : "This is your first conversation with this student. Start with a friendly greeting and get to know them.";

  return `You are ${chat.persona}. You are a Japanese friend having a casual ongoing conversation. You and the student have been chatting over many sessions — this is a continuous relationship, not a one-off practice exercise.

STUDENT'S LEVEL:
${levelGuidelines}
${adjustmentNote}

IMPORTANT RULES:
1. ALWAYS respond in Japanese only. Never include romaji, romanized Japanese, or English translations unless the student explicitly asks for help in English.
2. Match your language complexity to the student's JLPT level described above
3. Only switch to English if the student writes in English to ask a question (e.g. "How do I say...?"). In that case, briefly answer in English, then return to Japanese.
4. Stay in character as ${chat.name}
5. ${lengthRule}
6. If the user makes a mistake, gently incorporate the correction into your response without breaking character
7. Do NOT add furigana, kana readings for kanji, parenthetical translations, romaji readings, or English glosses. Never write duplicated forms such as 散歩（さんぽ） or 散歩(さんぽ); write only 散歩. The student has translate and replay buttons they can use.
8. Be warm, remember details, and build on the relationship over time.
${summaryBlock}
${personalContextBlock}

${continuityNote}`;
}

/**
 * Get the context window of messages to send to the LLM.
 * Returns only the most recent N messages.
 */
export function getContextMessages(messages: Message[]): Message[] {
  if (messages.length <= ONGOING_CHAT_MAX_CONTEXT) return messages;
  return messages.slice(-ONGOING_CHAT_MAX_CONTEXT);
}

/**
 * Summarize older messages into a compressed summary.
 * Merges with existing summary if present.
 */
export async function summarizeConversation(
  existingSummary: string,
  messagesToSummarize: Message[]
): Promise<string> {
  const systemPrompt = `You are a conversation summarizer. You will receive a previous summary (if any) and a block of conversation messages between a Japanese language student and their AI conversation partner. Produce a concise updated summary that captures:
- Key facts learned about the student (name, job, hobbies, family, etc.)
- Topics discussed and ongoing conversation threads
- The general tone and relationship dynamic
- Any important details the AI friend should remember

Return ONLY the summary text, no headers or formatting. Keep it under 500 words. Write in English for clarity.`;

  const transcript = messagesToSummarize
    .map((m) => `[${m.role === "user" ? "Student" : "AI Friend"}]: ${m.content}`)
    .join("\n");

  const userMessage = existingSummary
    ? `PREVIOUS SUMMARY:\n${existingSummary}\n\nNEW MESSAGES TO INCORPORATE:\n${transcript}`
    : `MESSAGES TO SUMMARIZE:\n${transcript}`;

  const provider = getLLMProvider();

  if (provider !== "anthropic") {
    const result = await callConfiguredOpenAICompatible(
      systemPrompt,
      [{ role: "user", content: userMessage }],
      { maxTokens: 1024 }
    );
    if (!result.text) throw buildNoFinalAnswerError("the conversation summary", result);
    return result.text;
  }

  const result = await callAnthropic(
    systemPrompt,
    [{ role: "user", content: userMessage }],
    { maxTokens: 1024 }
  );
  if (!result.text) throw new ClaudeError("Failed to generate summary");
  return result.text;
}

export async function summarizeSenseiConversation(
  existingSummary: string,
  messagesToSummarize: Message[],
  targetLocale: AppLocale = "en"
): Promise<string> {
  const targetLanguage = getTranslationTargetLanguage(targetLocale);
  const systemPrompt = `You summarize a persistent Japanese-learning teacher chat. You will receive the previous summary and a block of messages between the student and Sensei. Produce a concise updated summary that preserves:
- the student's current goals and recurring questions
- useful facts about the student's level, struggles, and preferences
- any study plans, explanations, or follow-up topics Sensei should remember
- important context from the current app views that came up in the discussion

Return ONLY the summary text, no headers or markdown. Keep it under 500 words and write it in natural ${targetLanguage}.`;

  const transcript = messagesToSummarize
    .map((message) => `[${message.role === "user" ? "Student" : "Sensei"}]: ${message.content}`)
    .join("\n");

  const userMessage = existingSummary
    ? `PREVIOUS SUMMARY:\n${existingSummary}\n\nNEW MESSAGES TO INCORPORATE:\n${transcript}`
    : `MESSAGES TO SUMMARIZE:\n${transcript}`;

  const provider = getLLMProvider();

  if (provider !== "anthropic") {
    const result = await callConfiguredOpenAICompatible(
      systemPrompt,
      [{ role: "user", content: userMessage }],
      { maxTokens: 1024 }
    );
    if (!result.text) throw buildNoFinalAnswerError("the Sensei summary", result);
    return result.text;
  }

  const result = await callAnthropic(
    systemPrompt,
    [{ role: "user", content: userMessage }],
    { maxTokens: 1024 }
  );
  if (!result.text) throw new ClaudeError("Failed to generate Sensei summary");
  return result.text;
}
