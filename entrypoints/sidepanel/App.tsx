import { useState } from 'react';
import { parsePrompts } from '../../src/lib/prompts';
import type { PromptsState } from '../../src/types/prompts';
import './App.css';

const EMPTY_STATE: PromptsState = { status: 'idle', prompts: [] };

function App() {
  const [prompts, setPrompts] = useState<PromptsState>(EMPTY_STATE);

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
          <ul className="panel__list">
            {prompts.prompts.map((prompt, index) => (
              <li className="panel__item" key={index} title={prompt}>
                <span className="panel__item-index">{index + 1}</span>
                <span className="panel__item-text">{prompt}</span>
              </li>
            ))}
          </ul>
        )}

        {prompts.status === 'error' && (
          <p className="panel__error">{prompts.error}</p>
        )}
      </main>
    </div>
  );
}

export default App;
