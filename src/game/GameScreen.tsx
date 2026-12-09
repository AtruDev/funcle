import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkGuess, type ExpressionError } from '@shared/index.ts';
import { GraphCanvas } from '../graph/GraphCanvas.tsx';
import { displayExpression } from './format.ts';
import { applyKey, type KeyAction } from './keyboard.ts';
import { MathKeyboard } from './MathKeyboard.tsx';
import { ResultScreen } from './ResultScreen.tsx';
import { totalPoints, useGame } from './store.ts';

/** Celular e tablet: o teclado do sistema não abre, só o da tela. */
const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

function useErrorText() {
  const { t } = useTranslation();
  return (error: ExpressionError) => t(`errors.${error.code}`, { detail: error.detail ?? '' });
}

export function GameScreen() {
  const { rounds, index, finished, start } = useGame();
  const round = rounds[index];

  // partida nova ao abrir a tela (ou continua a que está pela metade)
  useEffect(() => {
    const s = useGame.getState();
    if (s.rounds.length === 0 || s.finished) start();
  }, [start]);

  if (finished) return <ResultScreen />;
  if (!round) return null;
  // a key remonta a rodada: campo e preview começam vazios a cada rodada nova
  return <RoundView key={`${index}:${round.fn.expression}`} />;
}

function RoundView() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
  const errorText = useErrorText();

  const { rounds, index, feedback, submit, skip, next } = useGame();
  const round = rounds[index];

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
    () => (round && preview.trim() ? checkGuess(preview, round.fn.samples) : null),
    [preview, round],
  );

  if (!round) return null;

  const playing = round.status === 'playing';
  const isLast = index === rounds.length - 1;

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
    submit(text);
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
          {t('game.round', { n: index + 1, total: rounds.length })} ·{' '}
          {t('game.level', { level: round.fn.level })}
        </span>
        <span className="game__score">{t('game.points', { points: totalPoints(rounds) })}</span>
      </header>

      <GraphCanvas
        label={t('game.graphLabel')}
        target={round.fn.samples}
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

      {!playing && (
        <div className="game__answer">
          <span>{t('game.answer')}</span>
          <code>f(x) = {displayExpression(round.fn.expression, lang)}</code>
        </div>
      )}

      <div className="game__actions">
        {playing ? (
          <>
            <button type="button" className="btn btn--ghost" onClick={skip}>
              {t('game.skip')}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={onSubmit}
              disabled={!text.trim()}
            >
              {t('game.test')}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--primary btn--wide" onClick={next}>
            {isLast ? t('game.seeResult') : t('game.next')}
          </button>
        )}
      </div>

      <MathKeyboard lang={lang} onKey={onKey} disabled={!playing} />
    </main>
  );
}
