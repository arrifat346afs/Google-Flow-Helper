export interface DebuggerTarget {
  tabId: number;
}

export interface DebuggerCommandResult {
  [key: string]: unknown;
}

export interface ChromeDebugger {
  attach(target: DebuggerTarget, requiredVersion: string): Promise<void>;
  detach(target: DebuggerTarget): Promise<void>;
  isAttached(target: DebuggerTarget): boolean;
  sendCommand(
    target: DebuggerTarget,
    method: string,
    commandParams?: Record<string, unknown>
  ): Promise<DebuggerCommandResult>;
}

export type ChromeDebuggerWithEvents = ChromeDebugger & {
  onDetach: {
    addListener(
      callback: (source: DebuggerTarget, reason: string) => void
    ): void;
  };
};

export interface TrustedInputEventParams {
  type: string;
  key?: string;
  code?: string;
  windowsVirtualKeyCode?: number;
  nativeVirtualKeyCode?: number;
  modifiers?: number;
}

export type TabId = number;
