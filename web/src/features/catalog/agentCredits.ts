// SPDX-License-Identifier: AGPL-3.0-only
export type AgentCredit = { profile: string; name: string; avatar?: string };
export type AgentAttribution = { items: AgentCredit[]; receipt: string; chart: number };
export const agentLabels: Record<string, string> = {
  codex: 'Codex',
  claude: 'Claude',
  cursor: 'Cursor',
  antigravity: 'Antigravity',
  openclaw: 'OpenClaw',
  deepseek: 'DeepSeek Harness',
  grok: 'Grok Bot',
  meta: 'Meta AI',
  doubao: '豆包',
  workbuddy: 'WorkBuddy',
  gemini: 'Gemini',
  copilot: 'GitHub Copilot',
  custom: '自建框架',
  other: '其他',
};
export const agentThumbnail = (input: unknown): input is string =>
  typeof input === 'string' && /^data:image\/webp;base64,[a-zA-Z0-9+/]{1,1600}={0,2}$/.test(input);
export function hasValidCredits(value: { aiCredits?: unknown; showAI?: unknown }) {
  return (
    (value.showAI === undefined || typeof value.showAI === 'boolean') &&
    (value.aiCredits === undefined ||
      (Array.isArray(value.aiCredits) &&
        value.aiCredits.length <= 16 &&
        value.aiCredits.every(
          (a) =>
            !!a &&
            typeof a.profile === 'string' &&
            Object.hasOwn(agentLabels, a.profile) &&
            typeof a.name === 'string' &&
            /^[\p{L}\p{N} ._()+-]{1,32}$/u.test(a.name) &&
            (a.avatar === undefined || agentThumbnail(a.avatar)),
        )))
  );
}
