import { useTranslation } from 'react-i18next';
import { keyboardLayout, type KeyAction } from './keyboard.ts';

type Props = {
  lang: 'pt' | 'en';
  onKey(action: KeyAction): void;
  disabled?: boolean;
};

/** Teclado na tela. As teclas não roubam o foco do campo (preventDefault no pointerdown). */
export function MathKeyboard({ lang, onKey, disabled }: Props) {
  const { t } = useTranslation();
  return (
    <div className="kbd" role="group" aria-label={t('game.keyboard')}>
      {keyboardLayout(lang).flatMap((row, r) =>
        row.map((key, c) => (
          <button
            key={`${r}-${c}`}
            type="button"
            className={`kbd__key kbd__key--${key.kind ?? 'num'}`}
            aria-label={key.aria ? t(`keys.${key.aria}`) : undefined}
            disabled={disabled}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onKey(key.action)}
          >
            {key.label}
          </button>
        )),
      )}
    </div>
  );
}
