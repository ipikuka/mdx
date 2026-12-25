import type { Root } from "hast";
import type { VFile } from "vfile";
import { visit } from "unist-util-visit";

type GetSourceInstanceId = (target: VFile) => string | undefined;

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

      // the elements inside the JSX of MDX, such as markdown links, are visited too
      visit(tree, "element", ({ properties }) => {
        if (typeof properties.id === "string") ids.add(properties.id);
      });

      visit(tree, "element", ({ properties }) => {
        const { href } = properties;
        if (typeof href !== "string" || !href.startsWith("#")) return;

        const id = `${name}-${decode(href.slice(1))}`;
        if (ids.has(id)) properties.href = `#${id}`;
      });
    };
  };
}
