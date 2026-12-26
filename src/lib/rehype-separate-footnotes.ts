import type { Element, Properties, Root } from "hast";
import type { VFile } from "vfile";
import { visit } from "unist-util-visit";

type GetSourceInstanceId = (target: VFile) => string | undefined;

/**
 * the ID of the heading of the footnote section; mdast-util-to-hast doesn't have an option for it
 */
const LABEL_ID = "footnote-label";

const isFootnoteSection = ({ tagName, properties }: Element) =>
  tagName === "section" && "dataFootnotes" in properties;

function prefixId(properties: Properties, prefix: string) {
  if (typeof properties.id === "string") properties.id = prefix + properties.id;
}

function prefixHref(properties: Properties, prefix: string) {
  const { href } = properties;
  if (typeof href === "string" && href.startsWith("#"))
    properties.href = `#${prefix}${href.slice(1)}`;
}

/**
 * Creates a rehype plugin for the source instance composition of `next-mdx-remote-client`
 * ("compile-per-occurrence"), where each use of an imported document has its own name,
 * such as "note" and "note-1".
 *
 * The GFM footnotes of a use get IDs that start with that name, such as "note-user-content-fn-1",
 * "note-user-content-fnref-1" and "note-footnote-label", and the footnote links and backlinks,
 * and the "aria-describedby" of the references, go to them. Only what remark-rehype generates
 * for the footnotes changes, not the IDs written in a footnote.
 *
 * It does nothing in the article itself, without "sources" or with "compile-once",
 * since there is no name then.
 *
 * It is needed until "clobberPrefix" of remark-rehype can be different for each document,
 * see https://github.com/syntax-tree/mdast-util-to-hast/issues/78
 */
export function createRehypeSeparateFootnotes(getSourceInstanceId: GetSourceInstanceId) {
  return function rehypeSeparateFootnotes() {
    return (tree: Root, file: VFile): undefined => {
      const name = getSourceInstanceId(file);
      if (!name) return;

      const prefix = `${name}-`;

      visit(tree, "element", (node) => {
        const { properties } = node;

        if (node.tagName === "a" && "dataFootnoteRef" in properties) {
          prefixId(properties, prefix);
          prefixHref(properties, prefix);

          const { ariaDescribedBy } = properties;
          if (Array.isArray(ariaDescribedBy)) {
            properties.ariaDescribedBy = ariaDescribedBy.map((id) =>
              id === LABEL_ID ? prefix + id : id,
            );
          }
        } else if (node.tagName === "a" && "dataFootnoteBackref" in properties) {
          prefixHref(properties, prefix);
        } else if (isFootnoteSection(node)) {
          // only the heading and the items that remark-rehype generates, not the IDs in the definitions
          for (const child of node.children) {
            if (child.type !== "element") continue;

            if (child.properties.id === LABEL_ID) prefixId(child.properties, prefix);

            if (child.tagName !== "ol") continue;

            for (const item of child.children) {
              if (item.type === "element" && item.tagName === "li") {
                prefixId(item.properties, prefix);
              }
            }
          }
        }
      });
    };
  };
}
