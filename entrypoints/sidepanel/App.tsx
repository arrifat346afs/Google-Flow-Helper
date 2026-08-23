import { useState } from 'react';
import { parsePrompts } from '../../src/lib/prompts';
import type { PromptsState } from '../../src/types/prompts';
import { useBatchRunner } from './useBatchRunner';
import './App.css';
const EMPTY_STATE: PromptsState = { status: 'idle', prompts: [] };

function App() {
  const [prompts, setPrompts] = useState<PromptsState>(EMPTY_STATE);
  const [checkStatus, setCheckStatus] = useState<'idle' | 'checking' | 'found' | 'notfound'>('idle');
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'ok' | 'failed'>('idle');
  const {
    progress,
    runPrompts,
    running,
    start,
    pause,
    resume,
    stop,
    checkEditor,
    testInput,
    events,
    clearEvents,
    downloadScale,
    updateDownloadScale,
  } = useBatchRunner();

  const canRun =
    prompts.status === 'ready' &&
    prompts.prompts.length > 0 &&
    progress === null;

  const canContinue = progress !== null && !running && !progress.paused;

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

  const shownPrompts = prompts.status === 'ready' ? prompts.prompts : [];
  const runningActive =
    running && progress !== null && !progress.paused && progress.completed < progress.total;

  async function handleCheckEditor() {
    setCheckStatus('checking');
    const ok = await checkEditor();
    setCheckStatus(ok ? 'found' : 'notfound');
    setTimeout(() => setCheckStatus('idle'), 4000);
  }

  async function handleTestInput() {
    setTestStatus('testing');
    const ok = await testInput();
    setTestStatus(ok ? 'ok' : 'failed');
    setTimeout(() => setTestStatus('idle'), 4000);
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

        <div className="panel__check-row">
          <button
            className="panel__control"
            type="button"
            onClick={handleCheckEditor}
            disabled={checkStatus === 'checking'}
          >
            {checkStatus === 'checking' ? 'Checking...' : 'Check editor'}
          </button>
          <button
            className="panel__control"
            type="button"
            onClick={handleTestInput}
            disabled={testStatus === 'testing'}
          >
            {testStatus === 'testing' ? 'Typing...' : 'Test input'}
          </button>
          {checkStatus === 'found' && (
            <span className="panel__check-status panel__check-status--found">
              Editor found. Red border is showing on Flow.
            </span>
          )}
          {checkStatus === 'notfound' && (
            <span className="panel__check-status panel__check-status--notfound">
              Editor not found. Open Flow and retry.
            </span>
          )}
          {testStatus === 'ok' && (
            <span className="panel__check-status panel__check-status--found">
              Test text landed in the editor.
            </span>
          )}
          {testStatus === 'failed' && (
            <span className="panel__check-status panel__check-status--notfound">
              Typing failed. Check the console.
            </span>
          )}
        </div>
        <section className="panel__download-settings" aria-label="Image download settings">
          <label htmlFor="download-scale">Auto-download generated images</label>
          <select
            id="download-scale"
            value={downloadScale}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'off' || value === '1x' || value === '2x' || value === '4x') updateDownloadScale(value);
            }}
          >
            <option value="off">Off</option>
            <option value="1x">1x original</option>
            <option value="2x">2x upscaled</option>
            <option value="4x">4x upscaled</option>
          </select>
        </section>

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

        {canRun && (
          <button className="panel__start" type="button" onClick={() => start(shownPrompts)}>
            Start batch
          </button>
        )}

        {canContinue && (
          <button className="panel__start" type="button" onClick={resume}>
            Continue run
          </button>
        )}

        {progress !== null && (
          <div className="panel__progress">
            <div
              className="panel__progress-fill"
              style={{ width: `${Math.round((progress.completed / progress.total) * 100)}%` }}
            ></div>
            <span className="panel__progress-label">
              {progress.completed} / {progress.total}
            </span>
          </div>
        )}

        {progress !== null && (
          <div className="panel__controls">
            {progress.paused ? (
              <button className="panel__control" type="button" onClick={resume}>
                Resume
              </button>
            ) : (
              <button
                className="panel__control"
                type="button"
                onClick={pause}
                disabled={!runningActive}
              >
                Pause
              </button>
            )}
            <button className="panel__control panel__control--stop" type="button" onClick={stop}>
              Stop
            </button>
          </div>
        )}

        {progress !== null && progress.paused && (
          <p className="panel__paused">Paused. Resume to continue.</p>
        )}
        {progress !== null &&
          !progress.paused &&
          progress.completed >= progress.total && (
            <p className="panel__success">All prompts submitted.</p>
          )}

        {progress === null && prompts.status === 'ready' && prompts.prompts.length > 0 && (
          <ul className="panel__list">
            {shownPrompts.map((prompt, index) => (
              <li className="panel__item" key={index} title={prompt}>
                <span className="panel__item-index">{index + 1}</span>
                <span className="panel__item-text">{prompt}</span>
              </li>
            ))}
          </ul>
        )}

        {progress !== null && runPrompts.length > 0 && (
          <ul className="panel__list">
            {runPrompts.map((prompt, index) => {
              const outcome = progress.results[index];
              return (
                <li className="panel__item" key={index} title={prompt}>
                  <span className="panel__item-index">{index + 1}</span>
                  <span className="panel__item-text">{prompt}</span>
                  {outcome && (
                    <span
                      className={`panel__item-outcome panel__item-outcome--${outcome}`}
                    >
                      {outcome}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {prompts.status === 'error' && (
          <p className="panel__error">{prompts.error}</p>
        )}

        <section className="panel__log">
          <header className="panel__log-header">
            <h2 className="panel__log-title">Activity log</h2>
            <button className="panel__control" type="button" onClick={clearEvents} disabled={events.length === 0}>
              Clear
            </button>
          </header>
          {events.length === 0 ? (
            <p className="panel__log-empty">Nothing yet. Click "Test input" or start a batch.</p>
          ) : (
            <ul className="panel__log-list">
              {events.slice(-50).map((event) => (
                <li className="panel__log-item" key={event.id}>
                  <span className="panel__log-time">{event.time}</span>
                  <span className="panel__log-message">{event.message}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
