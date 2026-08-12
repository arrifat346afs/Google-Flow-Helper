export type RuntimeMessage =
  | { type: 'content-ready' }
  | { type: 'run-prompt'; prompt: string }
  | { type: 'start-batch'; prompts: string[] }
  | { type: 'pause-batch' }
  | { type: 'resume-batch' }
  | { type: 'stop-batch' };

export interface RunPromptResult {
  ok: boolean;
  injected: boolean;
  generated: boolean;
  error?: string;
}

export interface BatchProgress {
  index: number;
  completed: number;
  total: number;
  results: Record<number, 'done' | 'failed' | 'skipped'>;
  paused: boolean;
}

export interface PersistedRunState {
  prompts: string[];
  index: number;
  results: Record<number, 'done' | 'failed' | 'skipped'>;
  paused: boolean;
}