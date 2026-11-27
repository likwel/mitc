import { Check, Code, Copy, Download, Eye } from 'lucide-react';
import { createContext, useContext, useId, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { downloadFile, type ExampleFile, type ExamplePreview } from '../lib/examples';

/**
 * Onglet « Code » ouvert, pilotable de l'extérieur : la salle de cours montre le même
 * onglet aux deux participants.
 */
export const ExampleTabsContext = createContext<{
  codeTabs: number[];
  select: (index: number, code: boolean) => void;
} | null>(null);

/** La page d'exemple est affichée sans pouvoir exécuter de script. */
function HtmlPreview({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(140);
  return (
    <iframe
      ref={frame}
      title="Aperçu de la page"
      sandbox="allow-same-origin"
      srcDoc={`<!doctype html><meta charset="utf-8"><body style="margin:0">${html}</body>`}
      className="w-full rounded-lg bg-white"
      style={{ height }}
      onLoad={() => {
        const body = frame.current?.contentDocument?.body;
        if (body) setHeight(Math.max(80, body.scrollHeight + 8));
      }}
    />
  );
}

function Preview({ preview }: { preview: ExamplePreview }) {
  if (preview.kind === 'html') return <HtmlPreview html={preview.content} />;
  if (preview.kind === 'texte') {
    return (
      <pre className="h-full" aria-label="Résultat dans le terminal">
        {preview.content}
      </pre>
    );
  }
  return <ReactMarkdown remarkPlugins={[remarkGfm]}>{preview.content}</ReactMarkdown>;
}

function File({ file }: { file: ExampleFile }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    void navigator.clipboard?.writeText(file.code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  return (
    <figure>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <span className="font-mono text-sm font-bold">{file.name}</span>
        <span className="flex gap-1">
          <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>
            {copied ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Copy className="size-4" aria-hidden />
            )}
            {copied ? 'Copié' : 'Copier'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-label={`Télécharger ${file.name}`}
            onClick={() => downloadFile(file)}
          >
            <Download className="size-4" aria-hidden /> Télécharger
          </button>
        </span>
      </figcaption>
      <pre>
        <code>{file.code}</code>
      </pre>
    </figure>
  );
}

/** Un exemple en deux onglets : le résultat attendu et le code à essayer. */
export function ExampleBlock({
  index,
  files,
  preview,
}: {
  index: number;
  files: ExampleFile[];
  preview: ExamplePreview | null;
}) {
  const shared = useContext(ExampleTabsContext);
  const [own, setOwn] = useState(false);
  const id = useId();
  const hasTabs = !!preview && files.length > 0;
  const code = !preview || (hasTabs && (shared ? shared.codeTabs.includes(index) : own));
  const select = (value: boolean) => (shared ? shared.select(index, value) : setOwn(value));

  const tab = (value: boolean, label: string, Icon: typeof Eye) => (
    <button
      type="button"
      role="tab"
      id={`${id}-tab-${value}`}
      aria-selected={code === value}
      aria-controls={`${id}-panel-${value}`}
      onClick={() => select(value)}
      className={`inline-flex items-center gap-2 border-b-2 px-4 py-2 font-bold ${code === value ? 'border-brand-600 text-brand-700' : 'border-transparent text-muted hover:text-ink'}`}
    >
      <Icon className="size-4" aria-hidden /> {label}
    </button>
  );
  const panel = (value: boolean) => ({
    role: hasTabs ? 'tabpanel' : undefined,
    id: `${id}-panel-${value}`,
    'aria-labelledby': hasTabs ? `${id}-tab-${value}` : undefined,
    // Les deux panneaux occupent la même case : la hauteur ne change pas d'un onglet à l'autre.
    className: `col-start-1 row-start-1 min-w-0 p-4 ${code === value ? '' : 'invisible'}`,
  });

  return (
    <section
      aria-label="Exemple"
      className="not-prose overflow-hidden rounded-xl border border-line"
    >
      {hasTabs && (
        <div role="tablist" className="flex border-b border-line bg-surface">
          {tab(false, 'Aperçu', Eye)}
          {tab(true, 'Code', Code)}
        </div>
      )}
      <div className="grid">
        {preview && (
          <div {...panel(false)}>
            <Preview preview={preview} />
          </div>
        )}
        {files.length > 0 && (
          <div {...panel(true)}>
            <div className="space-y-4">
              {files.map((file) => (
                <File key={file.name} file={file} />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
