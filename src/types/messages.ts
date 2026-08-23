export type DownloadScale = '1x' | '2x' | '4x';

export type RuntimeMessage =
  | { type: 'ping' }
  | { type: 'focus-editor' }
  | { type: 'check-editor' }
  | { type: 'type-prompt'; prompt: string }
  | { type: 'download-latest'; scale: DownloadScale }
  | { type: 'download-image'; url: string; filename: string };

export interface DownloadLatestResult {
  ok: boolean;
  scale?: DownloadScale;
  error?: string;
}

export interface ScriptInjectedMessage {
  type: 'script-injected';
  source: 'manifest' | 'injected';
}

export interface FocusEditorResult {
  ok: boolean;
  error?: string;
}

export interface CheckEditorResult {
  ok: boolean;
  error?: string;
}

export interface TypePromptResult {
  ok: boolean;
  method?: string;
  error?: string;
}

export type PromptOutcome = 'done' | 'failed' | 'skipped';

export interface BatchProgress {
  index: number;
  completed: number;
  total: number;
  results: Record<number, PromptOutcome>;
  paused: boolean;
}

export interface PersistedRunState {
  prompts: string[];
  index: number;
  results: Record<number, PromptOutcome>;
  paused: boolean;
}