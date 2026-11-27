import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { splitExamples } from '../lib/examples';
import { ExampleBlock } from './ExampleBlock';

/** Le HTML brut est ignoré par react-markdown : un contenu de cours ne peut pas injecter de code. */
export function Markdown({ children }: { children: string }) {
  const segments = useMemo(() => splitExamples(children), [children]);
  let example = 0;
  return (
    <div className="prose-formeo">
      {segments.map((segment, i) =>
        segment.type === 'markdown' ? (
          <div key={i} className="prose-formeo">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{segment.text}</ReactMarkdown>
          </div>
        ) : (
          <ExampleBlock key={i} index={example++} files={segment.files} preview={segment.preview} />
        ),
      )}
    </div>
  );
}
