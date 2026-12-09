import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkGuess, type ExpressionError } from '@shared/index.ts';
import { GraphCanvas } from '../graph/GraphCanvas.tsx';
import { displayExpression } from './format.ts';
import { applyKey, type KeyAction } from './keyboard.ts';
import { MathKeyboard } from './MathKeyboard.tsx';
import { ResultScreen } from './ResultScreen.tsx';
import { useAuth } from '../lib/auth.ts';
import { totalPoints, useGame } from './store.ts';

/** Celular e tablet: o teclado do sistema não abre, só o da tela. */
const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

function useErrorText() {
  const { t } = useTranslation();
  return (error: ExpressionError) => t(`errors.${error.code}`, { detail: error.detail ?? '' });
}

export function GameScreen() {
  const { t } = useTranslation();
  const { current, finished, loadError, start, resume } = useGame();
  const authReady = useAuth((s) => s.ready);

  // partida nova ao abrir a tela (ou continua a que está pela metade),
  // depois que a sessão (anônima ou Google) estiver pronta
  useEffect(() => {
    if (!authReady) return;
    const s = useGame.getState();
    if ((!s.current && !s.loadError) || s.finished) void start();
  }, [authReady, start]);

  if (finished) return <ResultScreen />;
  if (loadError) {
    return (
      <main className="game game--message">
        <p className="game__status game__status--error">
          {t(`server.${loadError}`, t('server.internal'))}
        </p>
        <button type="button" className="btn btn--primary" onClick={() => void resume()}>
          {t('game.retry')}
        </button>
        <a href="#" className="btn btn--ghost">
          {t('result.home')}
        </a>
      </main>
    );
  }
  if (!current) {
    return (
      <main className="game game--message">
        <p className="game__status game__status--muted">{t('game.loading')}</p>
      </main>
    );
  }
  // a key remonta a rodada: campo e preview começam vazios a cada rodada nova
  return <RoundView key={current.roundId} />;
}

function RoundView() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
  const errorText = useErrorText();

  const game = useGame();
  const { current: round, answer, feedback, busy, submit, skip, next } = game;

  const [text, setText] = useState('');
  const [preview, setPreview] = useState('');
  // texto do último Testar: o retorno só aparece enquanto o campo não mudar
  const [submitted, setSubmitted] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const [touch] = useState(coarsePointer);

  // preview ao vivo com 200 ms de atraso
  useEffect(() => {
    const id = setTimeout(() => setPreview(text), 200);
    return () => clearTimeout(id);
  }, [text]);

  // depois de uma tecla da tela, devolve o cursor para o lugar certo
  useLayoutEffect(() => {
    const caret = pendingCaret.current;
    const input = inputRef.current;
    if (caret === null || !input) return;
    pendingCaret.current = null;
    input.setSelectionRange(caret, caret);
  }, [text]);

  const live = useMemo(
    () => (round && preview.trim() ? checkGuess(preview, round.samples) : null),
    [preview, round],
  );

  if (!round) return null;

  const playing = round.status === 'playing';
  const isLast = round.roundIndex + 1 >= round.totalRounds;

  const onKey = (action: KeyAction) => {
    const input = inputRef.current;
    const field = {
      text,
      start: input?.selectionStart ?? text.length,
      end: input?.selectionEnd ?? text.length,
    };
    const nextField = applyKey(field, action);
    pendingCaret.current = nextField.start;
    setText(nextField.text);
    if (!touch) input?.focus();
    // move o cursor mesmo quando o texto não muda (setas)
    if (nextField.text === text) input?.setSelectionRange(nextField.start, nextField.end);
  };

  const onSubmit = () => {
    if (!playing || !text.trim()) return;
    setPreview(text);
    setSubmitted(text);
    void submit(text);
  };

  // mensagem abaixo do campo
  let status: { text: string; tone: 'muted' | 'error' | 'ok' | 'info' } | null = null;
  if (round.status === 'solved') {
    status = { text: t('game.correct', { points: round.points }), tone: 'ok' };
  } else if (round.status === 'skipped' || round.status === 'failed') {
    status = { text: t(`game.${round.status}`), tone: 'info' };
  } else if (feedback?.kind === 'error' && submitted === text) {
    status = { text: errorText(feedback.error), tone: 'error' };
  } else if (feedback?.kind === 'wrong' && submitted === text) {
    status = { text: t('game.wrong', { proximity: feedback.proximity }), tone: 'info' };
  } else if (feedback?.kind === 'server' && submitted === text) {
    status = { text: t(`server.${feedback.code}`, t('server.internal')), tone: 'error' };
  } else if (live && !live.ok) {
    status = { text: errorText(live.error), tone: 'muted' };
  }

  return (
    <main className="game">
      <header className="game__top">
        <a href="#" className="game__back">
          ← Funcle
        </a>
        <span>
          {t('game.round', { n: round.roundIndex + 1, total: round.totalRounds })} ·{' '}
          {t('game.level', { level: round.level })}
        </span>
        <span className="game__score">{t('game.points', { points: totalPoints(game) })}</span>
      </header>

      <GraphCanvas
        label={t('game.graphLabel')}
        target={round.samples}
        guess={live?.ok ? live.samples : null}
        near={live?.ok ? live.near : null}
      />

      <form
        className="game__field"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <label htmlFor="guess">f(x) =</label>
        <input
          id="guess"
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          inputMode={touch ? 'none' : 'text'}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label={t('game.inputLabel')}
          aria-describedby="guess-status"
          readOnly={!playing}
          placeholder={t('game.placeholder')}
        />
        {text && playing && (
          <button
            type="button"
            className="game__clear"
            aria-label={t('game.clear')}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onKey({ kind: 'clear' })}
          >
            ✕
          </button>
        )}
      </form>

      <p
        id="guess-status"
        className={`game__status game__status--${status?.tone ?? 'muted'}`}
        aria-live="polite"
      >
        {status?.text ?? (round.attempts > 0 ? t('game.attempts', { count: round.attempts }) : ' ')}
      </p>

      {!playing && answer && (
        <div className="game__answer">
          <span>{t('game.answer')}</span>
          <code>f(x) = {displayExpression(answer, lang)}</code>
        </div>
      )}

      <div className="game__actions">
        {playing ? (
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => void skip()}
              disabled={busy}
            >
              {t('game.skip')}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={onSubmit}
              disabled={!text.trim() || busy}
            >
              {t('game.test')}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn--primary btn--wide"
            onClick={() => void next()}
            disabled={busy}
          >
            {isLast ? t('game.seeResult') : t('game.next')}
          </button>
        )}
      </div>

      <MathKeyboard lang={lang} onKey={onKey} disabled={!playing} />
    </main>
  );
}
