import { useTranslation } from 'react-i18next';

const SYNTAX = [
  ['2x + 1', 'syntaxProduct'],
  ['x^2', 'syntaxPower'],
  ['sen(x)  cos(x)  tg(x)', 'syntaxTrig'],
  ['raiz(x)  √(x)', 'syntaxSqrt'],
  ['abs(x)  |x|', 'syntaxAbs'],
  ['ln(x)  e^x', 'syntaxLog'],
  ['π  e', 'syntaxConst'],
  ['0,5  0.5', 'syntaxDecimal'],
] as const;

/** Três passos e a sintaxe aceita. */
export function HowToPlay() {
  const { t } = useTranslation();
  return (
    <main className="howto">
      <a href="#" className="game__back">
        ← Funcle
      </a>
      <h1>{t('howto.title')}</h1>

      <ol className="howto__steps">
        {(['step1', 'step2', 'step3'] as const).map((k) => (
          <li key={k}>{t(`howto.${k}`)}</li>
        ))}
      </ol>

      <h2>{t('howto.scoring')}</h2>
      <p>{t('howto.scoringText')}</p>

      <h2>{t('howto.modes')}</h2>
      <ul className="howto__list">
        <li>
          <strong>{t('modes.daily')}:</strong> {t('howto.daily')}
        </li>
        <li>
          <strong>{t('modes.classic')}:</strong> {t('modes.classicText')}
        </li>
        <li>
          <strong>{t('modes.infinite')}:</strong> {t('modes.infiniteText')}
        </li>
        <li>
          <strong>{t('modes.transform')}:</strong> {t('howto.transform')}
        </li>
      </ul>

      <h2>{t('howto.hints')}</h2>
      <ul className="howto__list">
        <li>{t('howto.hintF0')}</li>
        <li>{t('howto.hintRoots')}</li>
        <li>{t('howto.hintFamily')}</li>
      </ul>

      <h2>{t('howto.syntax')}</h2>
      <table className="howto__syntax">
        <tbody>
          {SYNTAX.map(([code, key]) => (
            <tr key={key}>
              <td>
                <code>{code}</code>
              </td>
              <td>{t(`howto.${key}`)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <a href="#classico" className="btn btn--primary btn--big">
        {t('home.play')}
      </a>
    </main>
  );
}
