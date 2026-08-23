export type PromptsStatus = 'idle' | 'ready' | 'error';

export interface PromptsState {
  status: PromptsStatus;
  fileName?: string;
  prompts: string[];
  error?: string;
}
