import type { Element, Root } from "hast";
import type { VFile } from "vfile";

type GetSourceInstanceId = (target: VFile) => string | undefined;

type Parent = { type: string; children: unknown[] };

/**
 * calls the visitor for every element, also inside the nodes that are not elements,
 * such as the JSX of MDX, which can contain markdown links
 */
function visitElements(parent: Parent, visitor: (element: Element) => void): void {
  for (const child of parent.children) {
    const node = child as { type: string; children?: unknown };

    if (node.type === "element") visitor(node as Element);
    if (Array.isArray(node.children)) visitElements(node as Parent, visitor);
  }
}

function decode(fragment: string): string {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment; // a malformed escape, such as "#%E0", is left as it is
  }
}

/**
 * Creates a rehype plugin for the source instance composition of `next-mdx-remote-client`
 * ("compile-per-occurrence"), where each use of an imported document has its own name,
 * such as "note" and "note-1", and its IDs start with that name, such as "note-usage".
 *
 * A link to "#x" goes to "#name-x" if the document has an element with that ID, so that it
 * reaches the heading of the same use. Other links, such as a link to a heading of the article,
 * don't change. It doesn't change any ID.
 *
 * It does nothing in the article itself, without "sources" or with "compile-once",
 * since there is no name then.
 */
export function createRehypeSeparateLinks(getSourceInstanceId: GetSourceInstanceId) {
  return function rehypeSeparateLinks() {
    return (tree: Root, file: VFile): undefined => {
      const name = getSourceInstanceId(file);
      if (!name) return;

      const ids = new Set<string>();

      visitElements(tree, ({ properties }) => {
        if (typeof properties.id === "string") ids.add(properties.id);
      });

      visitElements(tree, ({ properties }) => {
        const { href } = properties;
        if (typeof href !== "string" || !href.startsWith("#")) return;

        const id = `${name}-${decode(href.slice(1))}`;
        if (ids.has(id)) properties.href = `#${id}`;
      });
    };
  };
}
