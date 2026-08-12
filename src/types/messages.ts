export type RuntimeMessage =
  | { type: 'content-ready' }
  | { type: 'run-prompt'; prompt: string };

export interface RunPromptResult {
  ok: boolean;
  injected: boolean;
  generated: boolean;
  error?: string;
}