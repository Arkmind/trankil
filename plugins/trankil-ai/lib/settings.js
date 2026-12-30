import { safeUrl } from "../_kit/kit.js";

export const ACCESS = Object.freeze({ SIGNED_IN: "signed-in", ACCOUNTS: "accounts", LISTED: "listed", EVERYONE: "everyone" });

const RESULTS = { min: 3, max: 50, fallback: 20 };
const TOKENS = { min: 128, max: 4096, fallback: 900 };
const TOOL_CALLS = { min: 1, max: 8, fallback: 4 };
const MAX_MODEL = 200;
const MAX_ALLOWED = 1000;
const CONTROL = /[\u0000-\u001f\u007f]/g;

const _state = {
  baseUrl: "",
  model: "",
  apiKey: "",
  access: ACCESS.SIGNED_IN,
  allowed: new Set(),
  maxResults: RESULTS.fallback,
  maxTokens: TOKENS.fallback,
  noThinking: false,
  tools: true,
  maxTools: TOOL_CALLS.fallback,
};

const _int = (value, { min, max, fallback }) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && String(value ?? "").trim() !== "" ? Math.min(max, Math.max(min, n)) : fallback;
};

const _flag = (value) => value === true || value === "true";

export const endpointBase = (value) => {
  const url = safeUrl(String(value ?? "").trim());
  if (!url) return "";
  const parsed = new URL(url);
  parsed.hash = "";
  parsed.search = "";
  let path = parsed.pathname.replace(/\/+$/, "").replace(/\/chat\/completions$/i, "");
  if (!path) path = "/v1";
  parsed.pathname = path;
  return parsed.href.replace(/\/+$/, "");
};

export const allowedNames = (value) =>
  [...new Set(String(value ?? "").toLowerCase().split(/[\s,;]+/).map((name) => name.replace(/^@/, "")).filter(Boolean))].slice(0, MAX_ALLOWED);

export const applySettings = (settings = {}) => {
  _state.baseUrl = endpointBase(settings.baseUrl);
  _state.model = String(settings.model ?? "").replace(CONTROL, "").trim().slice(0, MAX_MODEL);
  _state.apiKey = String(settings.apiKey ?? "").replace(CONTROL, "").trim();
  _state.access = Object.values(ACCESS).includes(settings.access) ? settings.access : ACCESS.SIGNED_IN;
  _state.allowed = new Set(allowedNames(settings.allowed));
  _state.maxResults = _int(settings.maxResults, RESULTS);
  _state.maxTokens = _int(settings.maxTokens, TOKENS);
  _state.noThinking = _flag(settings.noThinking);
  _state.tools = settings.tools === undefined || settings.tools === "" ? true : _flag(settings.tools);
  _state.maxTools = _int(settings.maxTools, TOOL_CALLS);
};

export const config = () => _state;

export const isConfigured = () => Boolean(_state.baseUrl && _state.model);

const ACCESS_LABELS = Object.freeze({
  [ACCESS.SIGNED_IN]: "Only people signed in to degoog (settings password)",
  [ACCESS.ACCOUNTS]: "Anyone with an account (Trankil · Accounts)",
  [ACCESS.LISTED]: "Only the accounts I list",
  [ACCESS.EVERYONE]: "Everyone",
});

const _accessFields = (accounts) => {
  const options = Object.values(ACCESS).filter((option) => accounts || ![ACCESS.ACCOUNTS, ACCESS.LISTED].includes(option));
  const access = {
    key: "access",
    label: "Who can use it",
    type: "select",
    options,
    optionLabels: options.map((option) => ACCESS_LABELS[option]),
    default: ACCESS.SIGNED_IN,
    description: `The AI mode toggle and chat only appear for the people you choose, and the chat route refuses everyone else. People signed in to degoog's settings can always use it. Everyone: any visitor can ask your model, within degoog's rate limit. ${
      accounts
        ? "Anyone with an account: if Trankil · Accounts lets visitors create their own, that is anyone who signs up."
        : "To allow people by account, install and switch on Trankil · Accounts: the choices for it then appear here."
    }`,
  };
  if (!accounts) return [access];
  return [
    access,
    {
      key: "allowed",
      label: "Accounts allowed",
      type: "text",
      placeholder: "alice, bob",
      visibleWhen: { key: "access", equals: ACCESS.LISTED },
      optionsFrom: { refreshLabel: "Add an account" },
      description: "Usernames from Trankil · Accounts, separated by commas. Create an account before you list it, so that nobody else can take the name.",
    },
  ];
};

export const settingsSchemaFor = (accounts) => [
  {
    key: "baseUrl",
    label: "Model endpoint",
    type: "url",
    required: true,
    placeholder: "http://ollama:11434/v1",
    description:
      "Base URL of any OpenAI-compatible chat completions server, as the degoog server reaches it: Ollama (http://host:11434/v1), llama.cpp, vLLM, LM Studio, LiteLLM, or a hosted one. The part before /chat/completions; /v1 is added when the URL has no path. It can be a LAN address: it never reaches the browser. AI mode stays hidden until this and the model are set.",
  },
  {
    key: "model",
    label: "Model",
    type: "text",
    required: true,
    placeholder: "qwen2.5:7b-instruct",
    description: "The model name the server expects, shown in the chat header.",
  },
  {
    key: "apiKey",
    label: "API key",
    type: "password",
    secret: true,
    description: "Only if the server asks for one (sent as a Bearer token). It never leaves the degoog server.",
  },
  ..._accessFields(accounts),
  {
    key: "tools",
    label: "Let the model use tools",
    type: "toggle",
    default: "true",
    description:
      "When the page's results aren't enough, the model can run its own searches through this degoog instance (same engines and settings), read a result's page, look things up on Wikipedia, calculate, convert currencies at the ECB rate and check the date and time, then cite what it found. Needs a model and server that support tool calls; AI mode falls back to the page's results alone when they don't.",
  },
  {
    key: "maxTools",
    label: "Tool calls per question",
    type: "number",
    min: String(TOOL_CALLS.min),
    max: String(TOOL_CALLS.max),
    step: "1",
    default: String(TOOL_CALLS.fallback),
    description: "The most tool calls (searches, page reads, lookups…) the model may make to answer one question.",
    advanced: true,
  },
  {
    key: "maxResults",
    label: "Results sent to the model",
    type: "number",
    min: String(RESULTS.min),
    max: String(RESULTS.max),
    step: "1",
    default: String(RESULTS.fallback),
    description: "How many of the page's results (title, address and snippet, in list order) the model reads. Fewer is faster on small models.",
    advanced: true,
  },
  {
    key: "maxTokens",
    label: "Longest answer (tokens)",
    type: "number",
    min: String(TOKENS.min),
    max: String(TOKENS.max),
    step: "1",
    default: String(TOKENS.fallback),
    description: "The max_tokens sent with each question.",
    advanced: true,
  },
  {
    key: "noThinking",
    label: "Ask the model not to think first",
    type: "toggle",
    default: "false",
    description:
      "Sends chat_template_kwargs.enable_thinking = false, which llama.cpp, vLLM and others pass to reasoning models (Qwen 3 and the like) so they answer at once. Leave off for servers that refuse unknown fields. Reasoning is never shown either way.",
    advanced: true,
  },
];
