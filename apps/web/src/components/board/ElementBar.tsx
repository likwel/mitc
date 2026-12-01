/** Ce que l'on change sur l'élément choisi, ou sur le texte en cours de saisie. */
import {
  BOARD_COLOR_LABELS,
  BOARD_COLORS,
  TEXT_FONT_LABELS,
  TEXT_FONTS,
  type BoardElement,
} from '@formeo/shared';
import { Bold, Check, Copy, Minus, PaintBucket, PenLine, Plus, Trash2 } from 'lucide-react';
import { TEXT_SIZES } from '../../lib/board';
import { button, divider, panel, pressed, SIZES } from './ui';

/** Réglages modifiables ; chacun ne concerne que certains genres d'éléments. */
export interface Patch {
  color?: (typeof BOARD_COLORS)[number];
  width?: number;
  size?: number;
  bold?: boolean;
  font?: (typeof TEXT_FONTS)[number];
  fill?: boolean;
}

export function ElementBar({
  element,
  writing,
  onChange,
  onEdit,
  onDuplicate,
  onDelete,
  onDone,
}: {
  element: BoardElement;
  /** Vrai pendant la saisie au clavier. */
  writing?: boolean;
  onChange: (patch: Patch) => void;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDelete: () => void;
  onDone?: () => void;
}) {
  const text = element.kind === 'text' ? element : null;
  const step = (direction: 1 | -1) => {
    const next =
      direction > 0
        ? TEXT_SIZES.find((size) => size > text!.size)
        : [...TEXT_SIZES].reverse().find((size) => size < text!.size);
    if (next) onChange({ size: next });
  };
  const font = text?.font ?? 'hand';
  return (
    <div
      data-ui
      role="toolbar"
      aria-label={writing ? 'Mise en forme du texte' : 'Élément choisi'}
      // La saisie garde le curseur pendant qu'on règle son texte.
      onPointerDown={(event) => event.preventDefault()}
      // Sur petit écran, les réglages passent à la ligne : aucun ne reste caché.
      className={`${panel} max-w-[calc(100%-1rem)] flex-wrap justify-center whitespace-nowrap`}
    >
      {BOARD_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          className={`${button} !size-7 ${element.color === color ? 'bg-brand-100 ring-2 ring-brand-600 ring-inset' : ''}`}
          aria-label={BOARD_COLOR_LABELS[color]}
          title={BOARD_COLOR_LABELS[color]}
          aria-pressed={element.color === color}
          onClick={() => onChange({ color })}
        >
          <span aria-hidden className="size-4 rounded-full" style={{ background: color }} />
        </button>
      ))}
      <span aria-hidden className={divider} />
      {text ? (
        <>
          <button
            type="button"
            className={button}
            aria-label="Texte plus petit"
            title="Texte plus petit"
            disabled={text.size <= TEXT_SIZES[0]!}
            onClick={() => step(-1)}
          >
            <Minus className="size-4" aria-hidden />
          </button>
          <output aria-label="Taille du texte" className="w-8 text-center text-sm tabular-nums">
            {text.size}
          </output>
          <button
            type="button"
            className={button}
            aria-label="Texte plus grand"
            title="Texte plus grand"
            disabled={text.size >= TEXT_SIZES.at(-1)!}
            onClick={() => step(1)}
          >
            <Plus className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className={`${button} ${text.bold ? pressed : ''}`}
            aria-label="Gras"
            title="Gras"
            aria-pressed={!!text.bold}
            onClick={() => onChange({ bold: !text.bold })}
          >
            <Bold className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className={`${button} !w-auto px-2 text-sm font-semibold`}
            title="Changer d’écriture"
            onClick={() =>
              onChange({ font: TEXT_FONTS[(TEXT_FONTS.indexOf(font) + 1) % TEXT_FONTS.length]! })
            }
          >
            <span className="sr-only">Écriture : </span>
            {TEXT_FONT_LABELS[font]}
          </button>
        </>
      ) : (
        element.kind !== 'text' &&
        SIZES.map(({ width, label }) => (
          <button
            key={width}
            type="button"
            className={`${button} ${element.width === width ? pressed : ''}`}
            aria-label={label}
            title={label}
            aria-pressed={element.width === width}
            onClick={() => onChange({ width })}
          >
            <span
              aria-hidden
              className="rounded-full bg-current"
              style={{ width: width + 3, height: width + 3 }}
            />
          </button>
        ))
      )}
      {element.kind === 'shape' && element.shape !== 'line' && element.shape !== 'arrow' && (
        <button
          type="button"
          className={`${button} ${element.fill ? pressed : ''}`}
          aria-label="Remplir la forme"
          title="Remplir la forme"
          aria-pressed={!!element.fill}
          onClick={() => onChange({ fill: !element.fill })}
        >
          <PaintBucket className="size-4" aria-hidden />
        </button>
      )}
      <span aria-hidden className={divider} />
      {onEdit && element.kind !== 'stroke' && (
        <button
          type="button"
          className={button}
          aria-label="Écrire"
          title="Écrire"
          onClick={onEdit}
        >
          <PenLine className="size-4" aria-hidden />
        </button>
      )}
      {onDuplicate && (
        <button
          type="button"
          className={button}
          aria-label="Dupliquer"
          title="Dupliquer"
          onClick={onDuplicate}
        >
          <Copy className="size-4" aria-hidden />
        </button>
      )}
      <button
        type="button"
        className={`${button} !text-red-700 hover:!bg-red-50`}
        aria-label="Supprimer l’élément"
        title="Supprimer"
        onClick={onDelete}
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
      {onDone && (
        <button
          type="button"
          className={`${button} ${pressed}`}
          aria-label="Valider le texte"
          title="Valider (Échap)"
          onClick={onDone}
        >
          <Check className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
