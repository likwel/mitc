import {
  Bold,
  Code,
  FlaskConical,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  SquareCode,
  Table,
  type LucideIcon,
} from 'lucide-react';
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { markdownEdit, type EditAction } from '../lib/markdown-edit';
import { Markdown } from './Markdown';
import { SegmentedTabs } from './ui';

const tools: { action: EditAction; label: string; icon: LucideIcon; key?: string }[] = [
  { action: 'heading', label: 'Titre', icon: Heading2 },
  { action: 'bold', label: 'Gras (Ctrl+B)', icon: Bold, key: 'b' },
  { action: 'italic', label: 'Italique (Ctrl+I)', icon: Italic, key: 'i' },
  { action: 'link', label: 'Lien (Ctrl+K)', icon: LinkIcon, key: 'k' },
  { action: 'bullets', label: 'Liste à puces', icon: List },
  { action: 'numbers', label: 'Liste numérotée', icon: ListOrdered },
  { action: 'quote', label: 'Citation', icon: Quote },
  { action: 'code', label: 'Code dans le texte', icon: Code },
  { action: 'codeblock', label: 'Bloc de code', icon: SquareCode },
  { action: 'table', label: 'Tableau', icon: Table },
  { action: 'example', label: 'Exemple avec aperçu', icon: FlaskConical },
];

type Mode = 'write' | 'preview' | 'split';

const wide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 1024px)').matches;

/** Éditeur Markdown : boutons de mise en forme, raccourcis et aperçu. */
export function MarkdownEditor({
  value,
  onChange,
  rows = 14,
  compact = false,
  ...field
}: {
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  /** Panneau étroit : pas d'affichage côte à côte, et l'outil « exemple » en moins. */
  compact?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  placeholder?: string;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<Mode>(() => (!compact && wide() ? 'split' : 'write'));
  /** Sélection à rétablir une fois le nouveau texte affiché. */
  const selection = useRef<[number, number] | null>(null);
  useLayoutEffect(() => {
    if (!selection.current) return;
    area.current?.setSelectionRange(...selection.current);
    selection.current = null;
  }, [value]);

  const apply = (action: EditAction) => {
    const input = area.current;
    if (!input) return;
    const edit = markdownEdit(action, value, input.selectionStart, input.selectionEnd);
    input.focus();
    input.setSelectionRange(edit.from, edit.to);
    // « insertText » garde l'annulation (Ctrl+Z) du navigateur ; à défaut, on remplace.
    const inserted =
      typeof document.execCommand === 'function' &&
      document.execCommand('insertText', false, edit.insert);
    if (inserted) {
      input.setSelectionRange(edit.selectFrom, edit.selectTo);
      return;
    }
    selection.current = [edit.selectFrom, edit.selectTo];
    onChange(value.slice(0, edit.from) + edit.insert + value.slice(edit.to));
  };

  const shortcut = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const tool = tools.find((t) => t.key === event.key.toLowerCase());
    if (!tool) return;
    event.preventDefault();
    apply(tool.action);
  };

  const writing = mode !== 'preview';
  const modes: { value: Mode; label: string }[] = [
    { value: 'write', label: 'Écrire' },
    { value: 'preview', label: 'Aperçu' },
    ...(compact ? [] : [{ value: 'split' as const, label: 'Les deux' }]),
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-brand-200 bg-white focus-within:border-brand-500">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-2 py-1.5">
        <div role="toolbar" aria-label="Mise en forme" className="flex flex-wrap">
          {tools
            .filter((tool) => !compact || tool.action !== 'example')
            .map(({ action, label, icon: Icon }) => (
              <button
                key={action}
                type="button"
                className="icon-btn"
                aria-label={label}
                title={label}
                disabled={!writing}
                // Le texte garde la sélection pendant le clic.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => apply(action)}
              >
                <Icon className="size-4" aria-hidden />
              </button>
            ))}
        </div>
        <SegmentedTabs label="Affichage" value={mode} options={modes} onChange={setMode} />
      </div>
      <div className={mode === 'split' ? 'grid lg:grid-cols-2' : ''}>
        <textarea
          {...field}
          ref={area}
          rows={rows}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={shortcut}
          className={`block w-full resize-y bg-white p-3 font-mono text-sm leading-relaxed outline-none ${writing ? '' : 'hidden'}`}
        />
        {mode !== 'write' && (
          <section
            aria-label="Aperçu du contenu"
            className={`overflow-y-auto p-4 ${mode === 'split' ? 'max-h-[36rem] border-line max-lg:hidden lg:border-l' : 'max-h-[36rem]'}`}
          >
            {value.trim() ? (
              <Markdown>{value}</Markdown>
            ) : (
              <p className="text-muted">Rien à afficher pour l’instant.</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
