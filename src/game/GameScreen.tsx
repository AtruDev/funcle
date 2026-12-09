import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  HINT_COSTS,
  HINT_KINDS,
  WINDOW,
  checkGuess,
  hintsAllowed,
  roundPoints,
  type ExpressionError,
} from '@shared/index.ts';
import { GraphCanvas } from '../graph/GraphCanvas.tsx';
import type { Point } from '../graph/runs.ts';
import { useAuth } from '../lib/auth.ts';
import type { HintData, Mode, RoundInfo } from './api.ts';
import { displayDate, displayExpression, displayNumber } from './format.ts';
import { applyKey, type KeyAction } from './keyboard.ts';
import { MathKeyboard } from './MathKeyboard.tsx';
import { ResultScreen } from './ResultScreen.tsx';
import { isLastRound, livesAfter, totalPoints, totalSolved, useGame } from './store.ts';
import { renderTex } from './tex.ts';

/** Celular e tablet: o teclado do sistema não abre, só o da tela. */
const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

type Lang = 'pt' | 'en';

function useLang(): Lang {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
}

function useErrorText() {
  const { t } = useTranslation();
  return (error: ExpressionError) => t(`errors.${error.code}`, { detail: error.detail ?? '' });
}

export function GameScreen({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const { current, finished, loadError, start, resume } = useGame();
  const authReady = useAuth((s) => s.ready);

  // partida nova ao abrir a tela (ou continua a que está pela metade no mesmo modo),
  // depois que a sessão (anônima ou Google) estiver pronta
  useEffect(() => {
    if (!authReady) return;
    const s = useGame.getState();
    if (s.mode !== mode || (!s.current && !s.loadError) || s.finished) void start(mode);
  }, [authReady, start, mode]);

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
  if (!current || current.mode !== mode) {
    return (
      <main className="game game--message">
        <p className="game__status game__status--muted">{t('game.loading')}</p>
      </main>
    );
  }
  // a key remonta a rodada: campo e preview começam vazios a cada rodada nova
  return <RoundView key={current.roundId} />;
}

/** Pontos destacados no gráfico pelas dicas: f(0) e raízes. */
function hintMarkers(hints: readonly HintData[]): Point[] {
  const inside = (v: number) => v >= WINDOW.min && v <= WINDOW.max;
  const points: Point[] = [];
  for (const h of hints) {
    if (h.kind === 'f0' && h.value !== null && inside(h.value)) points.push({ x: 0, y: h.value });
    if (h.kind === 'roots') for (const x of h.roots) points.push({ x, y: 0 });
  }
  return points;
}

function RoundHeader({ round }: { round: RoundInfo }) {
  const { t } = useTranslation();
  const lang = useLang();
  const game = useGame();
  const back = (
    <a href="#" className="game__back">
      ← Funcle
    </a>
  );

  if (round.mode === 'daily') {
    return (
      <header className="game__top">
        {back}
        <span>
          {t('modes.daily')} · {t('game.level', { level: round.level })}
        </span>
        <span className="game__score">
          {round.dailyDate ? displayDate(round.dailyDate, lang) : ''}
        </span>
      </header>
    );
  }

  if (round.mode === 'infinite') {
    const lives = livesAfter(round);
    return (
      <header className="game__top">
        {back}
        <span>
          <span className="game__lives" role="img" aria-label={t('game.lives', { count: lives })}>
            {Array.from({ length: 3 }, (_, i) => (i < lives ? '♥' : '♡')).join('')}
          </span>{' '}
          · {t('game.level', { level: round.level })}
        </span>
        <span className="game__score">{t('game.solved', { count: totalSolved(game) })}</span>
      </header>
    );
  }

  return (
    <header className="game__top">
      {back}
      <span>
        {t('game.round', { n: round.roundIndex + 1, total: round.totalRounds })} ·{' '}
        {t('game.level', { level: round.level })}
      </span>
      <span className="game__score">{t('game.points', { points: totalPoints(game) })}</span>
    </header>
  );
}

function HintButtons({ round, lang }: { round: RoundInfo; lang: Lang }) {
  const { t } = useTranslation();
  const { hint, busy } = useGame();
  const playing = round.status === 'playing';

  const valueOf = (h: HintData): string => {
    switch (h.kind) {
      case 'f0':
        return h.value === null ? t('hints.undefined') : `f(0) = ${displayNumber(h.value, lang)}`;
      case 'roots':
        return h.roots.length === 0
          ? t('hints.noRoots')
          : `x = ${h.roots.map((r) => displayNumber(r, lang)).join(lang === 'pt' ? '; ' : ', ')}`;
      case 'family':
        return t(`families.${h.family}`);
    }
  };

  return (
    <div className="hints" role="group" aria-label={t('hints.label')}>
      {HINT_KINDS.map((kind) => {
        const used = round.hints.find((h) => h.kind === kind);
        if (used) {
          return (
            <div key={kind} className="hints__item hints__item--used">
              <span className="hints__name">{t(`hints.${kind}`)}</span>
              <span className="hints__value">{valueOf(used)}</span>
            </div>
          );
        }
        return (
          <button
            key={kind}
            type="button"
            className="hints__item"
            disabled={!playing || busy}
            onClick={() => void hint(kind)}
          >
            <span className="hints__name">{t(`hints.${kind}`)}</span>
            <span className="hints__cost">−{HINT_COSTS[kind]}</span>
          </button>
        );
      })}
    </div>
  );
}

function RoundView() {
  const { t } = useTranslation();
  const lang = useLang();
  const errorText = useErrorText();

  const { current: round, answer, feedback, busy, submit, skip, next } = useGame();

  const [text, setText] = useState('');
  const [preview, setPreview] = useState('');
  // texto do último Testar: o retorno só aparece enquanto o campo não mudar
  const [submitted, setSubmitted] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const [touch] = useState(coarsePointer);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);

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

  const samples = round?.samples;
  const live = useMemo(
    () => (samples && preview.trim() ? checkGuess(preview, samples) : null),
    [preview, samples],
  );
  const tex = useMemo(() => (live?.ok ? renderTex(preview, lang) : null), [live, preview, lang]);
  const hints = round?.hints;
  const markers = useMemo(() => hintMarkers(hints ?? []), [hints]);

  if (!round) return null;

  const playing = round.status === 'playing';
  const last = isLastRound(round);
  const lastAttempt = round.history[round.history.length - 1];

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

  /** Toca numa tentativa antiga: ela volta para o campo, para ajustar. */
  const reuse = (guess: string) => {
    if (!playing) return;
    pendingCaret.current = guess.length;
    setText(guess);
    setPreview(guess);
    if (!touch) inputRef.current?.focus();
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
    status = { text: t('game.wrong'), tone: 'info' };
  } else if (feedback?.kind === 'server') {
    status = { text: t(`server.${feedback.code}`, t('server.internal')), tone: 'error' };
  } else if (live && !live.ok) {
    status = { text: errorText(live.error), tone: 'muted' };
  }

  return (
    <main className="game">
      <RoundHeader round={round} />

      <GraphCanvas
        label={t('game.graphLabel')}
        target={round.samples}
        guess={live?.ok ? live.samples : null}
        near={live?.ok ? live.near : null}
        markers={markers}
      />

      <div className="game__panel">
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

        <div className="game__line">
          <div id="guess-status" className="game__read" aria-live="polite">
            {status ? (
              <p className={`game__status game__status--${status.tone}`}>{status.text}</p>
            ) : tex && playing ? (
              <p className="game__tex">
                <span className="game__tex-label">{t('game.readAs')}</span>
                <span dangerouslySetInnerHTML={{ __html: tex }} />
              </p>
            ) : null}
          </div>
          <div className="game__info">
            <span>
              {round.mode !== 'classic'
                ? t('game.attemptsOf', { count: round.attempts, max: round.maxAttempts })
                : round.attempts > 0
                  ? t('game.attempts', { count: round.attempts })
                  : ''}
            </span>
            {lastAttempt && !lastAttempt.correct && (
              <span
                className="meter"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(lastAttempt.proximity)}
                aria-label={t('game.proximity')}
                title={t('game.proximityHint')}
              >
                <span className="meter__track">
                  <span className="meter__fill" style={{ width: `${lastAttempt.proximity}%` }} />
                </span>
                <span className="meter__value">{Math.round(lastAttempt.proximity)}%</span>
              </span>
            )}
            {playing && round.mode === 'classic' && (
              <span className="game__worth">
                {t('game.worth', { points: roundPoints(round.attempts + 1, round.hintCost) })}
              </span>
            )}
          </div>
        </div>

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
                onClick={() => {
                  // no diário, desistir é definitivo: pede um segundo toque
                  if (round.mode === 'daily' && !confirmGiveUp) setConfirmGiveUp(true);
                  else void skip();
                }}
                onBlur={() => setConfirmGiveUp(false)}
                disabled={busy}
              >
                {round.mode !== 'daily'
                  ? t('game.skip')
                  : confirmGiveUp
                    ? t('game.giveUpConfirm')
                    : t('game.giveUp')}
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
              {last ? t('game.seeResult') : t('game.next')}
            </button>
          )}
        </div>

        {hintsAllowed(round.mode) && <HintButtons round={round} lang={lang} />}

        <MathKeyboard lang={lang} onKey={onKey} disabled={!playing} />

        {round.history.length > 0 && (
          <section className="tries" aria-label={t('game.history')}>
            <h2 className="tries__title">{t('game.history')}</h2>
            <ol className="tries__list" reversed>
              {[...round.history].reverse().map((a, i) => (
                <li key={round.history.length - i}>
                  <button
                    type="button"
                    className={`tries__item${a.correct ? ' tries__item--ok' : ''}`}
                    onClick={() => reuse(a.guess)}
                    disabled={!playing}
                    title={t('game.reuse')}
                  >
                    <code>{displayExpression(a.guess, lang)}</code>
                    <span>{a.correct ? '✓' : `${Math.round(a.proximity)}%`}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </main>
  );
}
