import ReactMarkdown, { type Components } from 'react-markdown';

/**
 * Corpo de notícias e artigos em Markdown. HTML embutido nunca é interpretado
 * (react-markdown escapa-o) e só estes elementos são permitidos.
 */
const ALLOWED = [
  'p',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'a',
  'strong',
  'em',
  'blockquote',
  'code',
  'pre',
  'hr',
  'br',
];

const components: Components = {
  p: ({ node: _node, ...props }) => <p className="text-body text-fg" {...props} />,
  h2: ({ node: _node, children, ...props }) => (
    <h2 className="mt-4 font-heading text-h4 text-fg" {...props}>
      {children}
    </h2>
  ),
  h3: ({ node: _node, children, ...props }) => (
    <h3 className="mt-3 font-heading text-h5 text-fg" {...props}>
      {children}
    </h3>
  ),
  h4: ({ node: _node, children, ...props }) => (
    <h4 className="mt-2 font-heading text-h6 text-fg" {...props}>
      {children}
    </h4>
  ),
  ul: ({ node: _node, ...props }) => <ul className="list-disc pl-6 text-body text-fg" {...props} />,
  ol: ({ node: _node, ...props }) => (
    <ol className="list-decimal pl-6 text-body text-fg" {...props} />
  ),
  blockquote: ({ node: _node, ...props }) => (
    <blockquote className="border-l-4 border-brand pl-4 text-body text-fg-muted" {...props} />
  ),
  a: ({ node: _node, href, children }) => {
    const external = href ? /^https?:/i.test(href) : false;
    return (
      <a
        href={href}
        className="font-semibold text-link underline underline-offset-2"
        {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
      >
        {children}
      </a>
    );
  },
};

export function Markdown({ children }: { children: string }) {
  return (
    <div className="flex flex-col gap-4">
      <ReactMarkdown allowedElements={ALLOWED} unwrapDisallowed components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
