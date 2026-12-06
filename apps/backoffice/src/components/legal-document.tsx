import type { LegalBlock, LegalDocument } from '@afrisime/shared';

/** Document légal (même texte que dans l'app mobile). */
export function LegalDocumentView({ doc }: { doc: LegalDocument }) {
  return (
    <article className="flex flex-col gap-6 text-[15px] leading-relaxed text-ink">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">{doc.title}</h1>
        <p className="mt-1 text-sm text-muted">Mise à jour : {doc.updatedAt}</p>
      </header>
      {doc.intro.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      {doc.sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{section.title}</h2>
          {section.blocks.map((block, i) => (
            <Block key={i} block={block} />
          ))}
        </section>
      ))}
    </article>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') return <p>{block}</p>;
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-6">
      {block.list.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
