import {
  applyBoardOp,
  BOARD_BACKGROUND_LABELS,
  BOARD_BACKGROUNDS,
  BOARD_COLOR_LABELS,
  BOARD_COLORS,
  boardElementSchema,
  MAX_BOARD_PAGES,
  SHAPE_LABELS,
  SHAPES,
  type BoardOp,
  type BoardPage,
  type BoardState,
  type ShapeKind,
} from '@formeo/shared';
import {
  ArrowUpRight,
  Circle,
  Diamond,
  Download,
  Eraser,
  FileDown,
  FileUp,
  Grid3x3,
  Hand,
  Highlighter,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Pencil,
  Pill,
  RectangleHorizontal,
  Shapes,
  Square,
  SquareX,
  Trash2,
  Triangle,
  Type,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  boardImage,
  fileName,
  loadHandwriting,
  MAX_FILE_BYTES,
  newId,
  parseFile,
  putOps,
  toFile,
  translate,
  undoOf,
} from '../lib/board';
import { BoardSheet, strip, type Step, type Style, type Tool } from './board/BoardSheet';
import { BoardTabs } from './board/BoardTabs';
import { button, divider, panel, pressed, SIZES } from './board/ui';
import { useConfirm } from './ConfirmDialog';
import { Dropdown } from './Dropdown';

const shapeIcons: Record<ShapeKind, LucideIcon> = {
  rectangle: RectangleHorizontal,
  square: Square,
  circle: Circle,
  ellipse: Circle,
  pill: Pill,
  diamond: Diamond,
  // Un parallélogramme est un rectangle penché.
  parallelogram: RectangleHorizontal,
  triangle: Triangle,
  line: Minus,
  arrow: ArrowUpRight,
};
const slanted: Partial<Record<ShapeKind, string>> = {
  parallelogram: '-skew-x-12',
  ellipse: 'scale-y-75',
};
/** Gestes que l'on peut encore annuler. */
const HISTORY = 100;

/** Les outils, avec leur raccourci clavier. */
const tools: [Tool, string, string, LucideIcon][] = [
  ['select', 'Choisir et déplacer', 'V', MousePointer2],
  ['hand', 'Faire défiler la feuille', 'H', Hand],
  ['pen', 'Stylo', 'P', Pencil],
  ['highlight', 'Surligneur', 'S', Highlighter],
  ['text', 'Écrire au clavier', 'T', Type],
];
const erasers: [Tool, string, string, LucideIcon][] = [
  ['erase', 'Gomme manuelle (en frottant)', 'E', Eraser],
  ['remove', 'Gomme de forme entière', 'R', SquareX],
];

const entry =
  'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-brand-100 disabled:opacity-40';

function save(url: string, name: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
}

/** Applique des opérations à une page seule, pour savoir comment les défaire. */
function apply(page: BoardPage, ops: BoardOp[]) {
  let board: BoardState = { open: true, active: page.id, pages: [page] };
  const inverse: BoardOp[] = [];
  for (const op of ops) {
    inverse.unshift(...undoOf(board.pages[0]!, op));
    const next = applyBoardOp(board, op, 0);
    if (typeof next !== 'string') board = next;
  }
  return inverse;
}

/**
 * Ardoise numérique : écriture à la main ou au clavier, formes pour les schémas et les
 * algorithmes, une page par onglet, défilement et zoom. L'ardoise vient du parent, qui la
 * partage (en salle) ou la garde sur l'appareil.
 */
export function Whiteboard({
  board,
  self = 0,
  disabled,
  note,
  onOp,
  onClose,
}: {
  board: BoardState;
  /** Mon identifiant dans la salle. */
  self?: number;
  /** Vrai : on regarde sans pouvoir écrire. */
  disabled?: boolean;
  /** Qui voit ce tableau. */
  note: string;
  onOp: (op: BoardOp) => void;
  /** Absent quand on ne peut pas fermer le tableau des autres. */
  onClose?: () => void;
}) {
  const page = board.pages.find((p) => p.id === board.active) ?? board.pages[0]!;
  const [tool, setTool] = useState<Tool>('pen');
  const [shape, setShape] = useState<ShapeKind>('rectangle');
  const [style, setStyle] = useState<Style>({
    color: BOARD_COLORS[0],
    width: SIZES[1]!.width,
    textSize: SIZES[1]!.textSize,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState<string>();
  // La feuille remplit sa place ; le plein écran se demande.
  const [full, setFull] = useState(false);
  const confirm = useConfirm();
  useEffect(() => setSelected(null), [page.id, disabled]);

  // ---------- changements, annulation et rétablissement ----------
  const past = useRef<Step[]>([]);
  const future = useRef<Step[]>([]);
  const [, setVersion] = useState(0);
  const moved = () => setVersion((v) => v + 1);
  const record = (step: Step) => {
    past.current = [...past.current, step].slice(-HISTORY);
    future.current = [];
    moved();
  };
  const change = (op: BoardOp) => {
    const target = 'pageId' in op ? board.pages.find((p) => p.id === op.pageId) : undefined;
    const ops = target ? undoOf(target, op) : [];
    if (ops.length) record({ pageId: target!.id, ops });
    onOp(op);
  };
  /** Rejoue le dernier pas d'une pile, et empile son contraire dans l'autre. */
  const replay = (from: { current: Step[] }, to: { current: Step[] }) => {
    let step = from.current.pop();
    // Les gestes faits sur une page supprimée depuis n'ont plus d'objet.
    while (step && !board.pages.some((p) => p.id === step!.pageId)) step = from.current.pop();
    if (step) {
      const target = board.pages.find((p) => p.id === step.pageId)!;
      to.current.push({ pageId: step.pageId, ops: apply(target, step.ops) });
      if (step.pageId !== page.id) onOp({ type: 'page.show', pageId: step.pageId });
      step.ops.forEach(onOp);
      setSelected(null);
    }
    moved();
  };
  const history = {
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    undo: () => replay(past, future),
    redo: () => replay(future, past),
  };

  const element = page.elements.find((e) => e.id === selected);
  /** Couleur ou taille : pour la suite, et pour l'élément choisi. */
  const restyle = (patch: Partial<Style>) => {
    setStyle((current) => ({ ...current, ...patch }));
    if (tool === 'erase' || tool === 'remove' || tool === 'hand') setTool('pen');
    if (!element || (tool !== 'select' && tool !== 'text')) return;
    const next = strip(element);
    if (patch.color) next.color = patch.color;
    if (next.kind === 'text') next.size = patch.textSize ?? next.size;
    else next.width = patch.width ?? next.width;
    change({ type: 'put', pageId: page.id, elements: [next] });
  };

  const pick = (next: Tool) => {
    setTool(next);
    if (next !== 'select' && next !== 'text') setSelected(null);
  };

  const keys = (event: KeyboardEvent) => {
    if (disabled || (event.target as HTMLElement).closest('input, textarea')) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      if (key === 'y' || event.shiftKey) history.redo();
      else history.undo();
      return;
    }
    const shortcut = [...tools, ...erasers].find(([, , letter]) => letter.toLowerCase() === key);
    if (shortcut && !event.altKey) return pick(shortcut[0]);
    if (!element) return;
    const step = event.shiftKey ? 20 : 4;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      change({ type: 'delete', pageId: page.id, ids: [element.id] });
      setSelected(null);
    } else if (moves[event.key]) {
      event.preventDefault();
      const next = translate(strip(element), ...moves[event.key]!);
      change({ type: 'put', pageId: page.id, elements: [next] });
    } else if (event.key === 'Escape') setSelected(null);
  };

  // ---------- pages ----------
  const freeName = (wanted: string) => {
    const taken = new Set(board.pages.map((p) => p.name));
    if (!taken.has(wanted)) return wanted;
    for (let i = 2; ; i++) {
      const name = `${wanted.slice(0, 34)} (${i})`;
      if (!taken.has(name)) return name;
    }
  };
  const addPage = () => {
    let number = board.pages.length + 1;
    while (board.pages.some((p) => p.name === `Ardoise ${number}`)) number++;
    const id = newId();
    onOp({ type: 'page.add', page: { id, name: `Ardoise ${number}` } });
    onOp({ type: 'page.show', pageId: id });
  };
  const removePage = async (target: BoardPage) => {
    const sure =
      !target.elements.length ||
      (await confirm({
        title: `Supprimer « ${target.name} » ?`,
        message: 'Son contenu est perdu s’il n’a pas été enregistré dans un fichier.',
        confirmLabel: 'Supprimer',
      }));
    if (sure) onOp({ type: 'page.remove', pageId: target.id });
  };
  const clear = async () => {
    const sure = await confirm({
      title: `Effacer « ${page.name} » ?`,
      message: 'Tout ce que contient la page disparaît, pour tout le monde.',
      confirmLabel: 'Effacer',
    });
    // Les seuls éléments vus : ce qu'un autre ajoute au même moment reste.
    if (sure) {
      change({ type: 'delete', pageId: page.id, ids: page.elements.map((e) => e.id) });
    }
  };

  // ---------- fichiers ----------
  const picker = useRef<HTMLInputElement>(null);
  const downloadImage = async () => {
    await loadHandwriting();
    save(boardImage(page.elements, page.background), `${fileName(page.name)}.png`);
  };
  const downloadFile = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(toFile(page))], { type: 'application/json' }),
    );
    save(url, `${fileName(page.name)}.ardoise.json`);
    // Le téléchargement a pris sa copie.
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? [];
    // Le même fichier pourra être choisi à nouveau.
    event.target.value = '';
    if (!file) return;
    setProblem(undefined);
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('Fichier trop lourd.');
      const content = parseFile(await file.text());
      if (board.pages.length >= MAX_BOARD_PAGES) {
        throw new Error('Trop de pages : supprimez-en une avant d’importer.');
      }
      const id = newId();
      // De nouveaux identifiants : le même fichier s'importe plusieurs fois.
      const elements = content.elements.map((e) => ({
        ...boardElementSchema.parse(e),
        id: newId(),
      }));
      onOp({ type: 'page.add', page: { id, name: freeName(content.name) } });
      onOp({ type: 'page.show', pageId: id });
      if (content.background) {
        onOp({ type: 'page.background', pageId: id, background: content.background });
      }
      putOps(id, elements).forEach(onOp);
    } catch (error) {
      setProblem((error as Error).message);
    }
  };

  const toolButton = ([value, label, letter, Icon]: (typeof tools)[number]) => (
    <button
      key={value}
      type="button"
      className={`${button} ${tool === value ? pressed : ''}`}
      aria-label={label}
      title={`${label} (${letter})`}
      aria-pressed={tool === value}
      // Faire défiler reste possible sans la main.
      disabled={disabled && value !== 'hand'}
      onClick={() => pick(value)}
    >
      <Icon className="size-[1.15rem]" aria-hidden />
    </button>
  );
  const face = (active: boolean, content: ReactNode) => (
    <span className={`${button} ${active ? pressed : ''}`}>{content}</span>
  );

  return (
    <section
      aria-label="Ardoise"
      onKeyDown={keys}
      className={`flex flex-col bg-surface ${full ? 'fixed inset-0 z-40' : 'size-full'}`}
    >
      <div className="flex items-end gap-1 border-b border-line bg-surface pr-1">
        <div className="min-w-0 flex-1">
          <BoardTabs
            pages={board.pages}
            active={page.id}
            disabled={disabled}
            onShow={(pageId) => onOp({ type: 'page.show', pageId })}
            onAdd={addPage}
            onRename={(pageId, name) => onOp({ type: 'page.rename', pageId, name })}
            onRemove={(target) => void removePage(target)}
          />
        </div>
        <div className="flex shrink-0 items-center pb-0.5">
          <Dropdown
            label="Fond de la page"
            title="Fond de la page"
            align="right"
            disabled={disabled}
            panelClass="w-44"
            button={() => face(false, <Grid3x3 className="size-[1.15rem]" aria-hidden />)}
          >
            {(close) =>
              BOARD_BACKGROUNDS.map((background) => (
                <button
                  key={background}
                  type="button"
                  className={`${entry} ${(page.background ?? 'dots') === background ? 'bg-brand-100' : ''}`}
                  aria-pressed={(page.background ?? 'dots') === background}
                  onClick={() => {
                    close();
                    onOp({ type: 'page.background', pageId: page.id, background });
                  }}
                >
                  {BOARD_BACKGROUND_LABELS[background]}
                </button>
              ))
            }
          </Dropdown>
          <Dropdown
            label="Fichier"
            title="Télécharger, importer, effacer"
            align="right"
            panelClass="w-64"
            button={() => face(false, <Download className="size-[1.15rem]" aria-hidden />)}
          >
            {(close) => (
              <>
                {(
                  [
                    ['Enregistrer la page (fichier)', FileDown, downloadFile, false],
                    ['Importer un fichier', FileUp, () => picker.current?.click(), disabled],
                    ['Télécharger l’image (PNG)', Download, () => void downloadImage(), false],
                    [
                      'Effacer la page',
                      Trash2,
                      () => void clear(),
                      disabled || !page.elements.length,
                    ],
                  ] as const
                ).map(([label, Icon, run, off]) => (
                  <button
                    key={label}
                    type="button"
                    className={entry}
                    disabled={off}
                    onClick={() => {
                      close();
                      run();
                    }}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden />
                    {label}
                  </button>
                ))}
              </>
            )}
          </Dropdown>
          <input
            ref={picker}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Fichier d’ardoise à importer"
            onChange={(event) => void importFile(event)}
          />
          <button
            type="button"
            className={button}
            aria-label={full ? 'Réduire le tableau' : 'Tableau en plein écran'}
            title={full ? 'Réduire le tableau' : 'Tableau en plein écran'}
            onClick={() => setFull(!full)}
          >
            {full ? (
              <Minimize2 className="size-[1.15rem]" aria-hidden />
            ) : (
              <Maximize2 className="size-[1.15rem]" aria-hidden />
            )}
          </button>
          {onClose && (
            <button
              type="button"
              className={button}
              aria-label="Fermer l’ardoise"
              title="Fermer l’ardoise"
              onClick={onClose}
            >
              <X className="size-[1.15rem]" aria-hidden />
            </button>
          )}
        </div>
      </div>
      {/* Sur téléphone, le rappel laisse sa place à la feuille, sauf quand on ne peut que regarder. */}
      <p
        className={`bg-white px-3 py-1 text-center text-xs text-muted ${disabled ? '' : 'max-sm:sr-only'}`}
      >
        {note}
      </p>
      {problem && (
        <p
          role="alert"
          className="bg-red-50 px-3 py-1 text-center text-sm font-semibold text-red-800"
        >
          {problem}
        </p>
      )}
      <BoardSheet
        key={page.id}
        page={page}
        self={self}
        tool={tool}
        shape={shape}
        style={style}
        disabled={disabled}
        selected={selected}
        history={history}
        onSelect={setSelected}
        onTool={setTool}
        onOp={onOp}
        change={change}
        record={record}
      >
        {/* Au-dessus des réglages de l'élément : les menus ouverts d'ici les recouvrent. */}
        <div
          data-ui
          role="toolbar"
          aria-label="Outils de l’ardoise"
          className={`${panel} relative z-10`}
        >
          {tools.map(toolButton)}
          <Dropdown
            label="Formes"
            title="Formes"
            disabled={disabled}
            // Sur téléphone, le menu se centre sous la barre au lieu de sortir de l'écran.
            className="max-sm:static"
            panelClass="w-60 max-h-72 overflow-y-auto max-sm:right-0 max-sm:mx-auto max-sm:max-h-52"
            button={() => face(tool === 'shape', <Shapes className="size-[1.15rem]" aria-hidden />)}
          >
            {(close) => (
              <div data-scrolls>
                {SHAPES.map((kind) => {
                  const Icon = shapeIcons[kind];
                  return (
                    <button
                      key={kind}
                      type="button"
                      className={`${entry} ${tool === 'shape' && shape === kind ? 'bg-brand-100' : ''}`}
                      onClick={() => {
                        setShape(kind);
                        pick('shape');
                        close();
                      }}
                    >
                      <Icon className={`size-5 shrink-0 ${slanted[kind] ?? ''}`} aria-hidden />
                      {SHAPE_LABELS[kind]}
                    </button>
                  );
                })}
              </div>
            )}
          </Dropdown>
          <span aria-hidden className={divider} />
          {erasers.map(toolButton)}
          <span aria-hidden className={divider} />
          <Dropdown
            label="Couleur et épaisseur"
            title="Couleur et épaisseur"
            align="right"
            disabled={disabled}
            panelClass="w-52"
            button={() =>
              face(
                false,
                <span
                  aria-hidden
                  className="size-5 rounded-full ring-2 ring-white outline-1 outline-line"
                  style={{ background: style.color }}
                />,
              )
            }
          >
            <div className="grid grid-cols-5 place-items-center">
              {BOARD_COLORS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`${button} ${style.color === value ? 'bg-brand-100 ring-2 ring-brand-600 ring-inset' : ''}`}
                  aria-label={BOARD_COLOR_LABELS[value]}
                  title={BOARD_COLOR_LABELS[value]}
                  aria-pressed={style.color === value}
                  onClick={() => restyle({ color: value })}
                >
                  <span aria-hidden className="size-5 rounded-full" style={{ background: value }} />
                </button>
              ))}
            </div>
            <div className="mt-1 flex justify-around border-t border-line pt-1">
              {SIZES.map(({ width, textSize, label }) => (
                <button
                  key={width}
                  type="button"
                  className={`${button} ${style.width === width ? pressed : ''}`}
                  aria-label={label}
                  title={label}
                  aria-pressed={style.width === width}
                  onClick={() => restyle({ width, textSize })}
                >
                  <span
                    aria-hidden
                    className="rounded-full bg-current"
                    style={{ width: width + 3, height: width + 3 }}
                  />
                </button>
              ))}
            </div>
          </Dropdown>
        </div>
      </BoardSheet>
    </section>
  );
}
