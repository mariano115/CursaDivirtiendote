/**
 * Remark plugin that adapts course content (docs/f2-integration-contract.md, section 2) to the
 * components of the web app, at compile time:
 *
 * - Fenced code blocks become `<CodeFence lang code>` and inline code `<InlineCode code>`, so the
 *   app can interpolate `{{PLACEHOLDER}}` tokens inside them and render `mermaid` blocks.
 * - A `{{NAME}}` token in prose becomes `<Placeholder name="NAME">`. In MDX the parser reads it as
 *   the expression `{NAME}`; in plain Markdown it is text.
 * - Anything else that would run code is rejected: other `{expressions}` in prose and
 *   `import`/`export` statements. Content is data, not a program.
 */

/** Minimal shape of the mdast/MDX nodes this plugin touches. */
export interface ContentNode {
  type: string;
  value?: string;
  lang?: string | null;
  name?: string | null;
  attributes?: unknown[];
  children?: ContentNode[];
  data?: unknown;
}

export interface RemarkCourseContentOptions {
  readonly format: 'mdx' | 'md';
}

const PLACEHOLDER_EXPRESSION = /^\s*\{\s*([A-Z][A-Z0-9_]*)\s*\}\s*$/;
const PLACEHOLDER_IN_TEXT = /\{\{([A-Z][A-Z0-9_]*)\}\}/g;

function element(
  type: 'mdxJsxFlowElement' | 'mdxJsxTextElement',
  name: string,
  attributes: Readonly<Record<string, string>>,
): ContentNode {
  return {
    type,
    name,
    attributes: Object.entries(attributes).map(([attribute, value]) => ({
      type: 'mdxJsxAttribute',
      name: attribute,
      value,
    })),
    children: [],
  };
}

/** Splits a text node around `{{NAME}}` tokens (plain Markdown only). */
function splitText(value: string): ContentNode[] {
  const nodes: ContentNode[] = [];
  let last = 0;
  for (const match of value.matchAll(PLACEHOLDER_IN_TEXT)) {
    if (match.index > last) nodes.push({ type: 'text', value: value.slice(last, match.index) });
    nodes.push(element('mdxJsxTextElement', 'Placeholder', { name: match[1] ?? '' }));
    last = match.index + match[0].length;
  }
  if (last < value.length) nodes.push({ type: 'text', value: value.slice(last) });
  return nodes;
}

function transform(node: ContentNode, options: RemarkCourseContentOptions): void {
  if (node.children === undefined) return;
  node.children = node.children.flatMap((child): ContentNode[] => {
    switch (child.type) {
      case 'mdxjsEsm':
        throw new Error('Course content must not contain "import" or "export" statements.');
      case 'code':
        return [
          element('mdxJsxFlowElement', 'CodeFence', {
            lang: child.lang ?? '',
            code: child.value ?? '',
          }),
        ];
      case 'inlineCode':
        return [element('mdxJsxTextElement', 'InlineCode', { code: child.value ?? '' })];
      case 'mdxTextExpression':
      case 'mdxFlowExpression': {
        const name = PLACEHOLDER_EXPRESSION.exec(child.value ?? '')?.[1];
        if (name === undefined)
          throw new Error(
            `Course content must not contain expressions: {${child.value ?? ''}}. Only {{PLACEHOLDER}} tokens are allowed.`,
          );
        return [
          element(
            child.type === 'mdxFlowExpression' ? 'mdxJsxFlowElement' : 'mdxJsxTextElement',
            'Placeholder',
            { name },
          ),
        ];
      }
      case 'text':
        return options.format === 'md' ? splitText(child.value ?? '') : [child];
      default:
        transform(child, options);
        return [child];
    }
  });
}

export function remarkCourseContent(options: RemarkCourseContentOptions) {
  return (tree: ContentNode): void => {
    transform(tree, options);
  };
}
