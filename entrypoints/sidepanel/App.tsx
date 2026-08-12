import { useState } from 'react';
import { parsePrompts } from '../../src/lib/prompts';
import type { PromptsState } from '../../src/types/prompts';
import type { RunPromptResult } from '../../src/types/messages';
import './App.css';

const EMPTY_STATE: PromptsState = { status: 'idle', prompts: [] };

type RunState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'done' }
  | { status: 'error'; error: string };

function App() {
  const [prompts, setPrompts] = useState<PromptsState>(EMPTY_STATE);
  const [run, setRun] = useState<RunState>({ status: 'idle' });

  async function handleStart() {
    if (prompts.status !== 'ready' || prompts.prompts.length === 0) return;

    const prompt = prompts.prompts[0];
    setRun({ status: 'running' });

    try {
      const result = (await browser.runtime.sendMessage({
        type: 'run-prompt',
        prompt,
      })) as RunPromptResult;

      if (result.ok && result.generated) {
        setRun({ status: 'done' });
      } else {
        setRun({
          status: 'error',
          error: result.error ?? 'Could not start generation.',
        });
      }
    } catch {
      setRun({ status: 'error', error: 'Could not reach the extension.' });
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.txt')) {
      setPrompts({
        status: 'error',
        prompts: [],
        error: 'Please select a .txt file.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const parsed = parsePrompts(text);
      setPrompts({
        status: 'ready',
        fileName: file.name,
        prompts: parsed,
      });
      setRun({ status: 'idle' });
    };
    reader.onerror = () => {
      setPrompts({
        status: 'error',
        prompts: [],
        error: 'Could not read the file. Try again.',
      });
    };
    reader.readAsText(file);
  }

  return (
    <div className="panel">
      <header className="panel__header">
        <h1 className="panel__title">Google Flow Helper</h1>
      </header>

      <main className="panel__body">
        <label className="panel__pick">
          <input
            type="file"
            accept=".txt"
            onChange={handleFileChange}
            data-testid="prompt-file-input"
          />
          Pick a .txt file
        </label>

        {prompts.status === 'ready' && (
          <p className="panel__count">
            {prompts.prompts.length}{' '}
            {prompts.prompts.length === 1 ? 'prompt' : 'prompts'}{' '}
            loaded from {prompts.fileName}
          </p>
        )}

        {prompts.status === 'ready' && prompts.prompts.length === 0 && (
          <p className="panel__empty">No prompts found in that file.</p>
        )}

        {prompts.status === 'ready' && prompts.prompts.length > 0 && (
          <>
            <button
              className="panel__start"
              type="button"
              onClick={handleStart}
              disabled={run.status === 'running'}
            >
              {run.status === 'running' ? 'Starting...' : 'Start generation'}
            </button>

            {run.status === 'done' && (
              <p className="panel__success">Generation started for prompt 1.</p>
            )}
            {run.status === 'error' && (
              <p className="panel__error">{run.error}</p>
            )}

            <ul className="panel__list">
              {prompts.prompts.map((prompt, index) => (
                <li className="panel__item" key={index} title={prompt}>
                  <span className="panel__item-index">{index + 1}</span>
                  <span className="panel__item-text">{prompt}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {prompts.status === 'error' && (
          <p className="panel__error">{prompts.error}</p>
        )}
      </main>
    </div>
  );
}

export default App;
