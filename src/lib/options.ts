import type { SerializeOptions } from "next-mdx-remote-client/serialize";
import type { EvaluateOptions } from "next-mdx-remote-client/rsc";
import type { Root } from "hast";
import type { VFile } from "vfile";
import {
  plugins,
  rehypeFlexibleSlug,
  rehypeFlexibleToc,
  type FlexibleSlugOptions,
} from "@ipikuka/plugins";
import {
  withExpressionValues,
  type GetContext,
  type GetDeclarations,
  type Options as ExpressionValuesOptions,
} from "unified-mdx-expression-values";

import { createRehypeSeparateFootnotes } from "./rehype-separate-footnotes.js";
import { createRehypeSeparateLinks } from "./rehype-separate-links.js";
import { createSourceNames } from "./source-names.js";
import { createFootnotes, DATA } from "./footnotes.js";

type VfileDataIntoScope = NonNullable<SerializeOptions["vfileDataIntoScope"]>;

type MdxOptions =
  NonNullable<SerializeOptions["mdxOptions"]> | NonNullable<EvaluateOptions["mdxOptions"]>;
type PluggableList = NonNullable<MdxOptions["rehypePlugins"]>;
type Pluggable = PluggableList[number];
type Attacher = Extract<Pluggable, (...parameters: never[]) => unknown>;

/**
 * The helpers of `next-mdx-remote-client`, from the entry point of the caller
 * ("next-mdx-remote-client/serialize" or "next-mdx-remote-client/rsc").
 */
export type Helpers = {
  getSourceContext: GetContext;
  getSourceDeclarations: GetDeclarations;
  getSourceInstanceId: (node: Parameters<GetContext>[0]) => string | undefined;
  getSourceId: (node: Parameters<GetContext>[0]) => string | undefined;
  operateOnlyInComposedAst: (plugin: Attacher) => Attacher;
};

type Composition = {
  sources?: SerializeOptions["sources"];
  sourcesCompilation?: SerializeOptions["sourcesCompilation"];
};

/**
 * With "sources", each use of an imported document is compiled on its own by default,
 * so that each use gets its own heading IDs; the user can still give "compile-once".
 * Without "sources", nothing is set, since "sourcesCompilation" requires "sources".
 */
export function withSourcesCompilation<T extends Composition>(options: T): T {
  if (options.sources === undefined || options.sourcesCompilation !== undefined) return options;

  return { ...options, sourcesCompilation: "compile-per-occurrence" };
}

type Footnotes = ReturnType<typeof createFootnotes>;

const isPerOccurrence = ({ sources, sourcesCompilation }: Composition) =>
  sources !== undefined && sourcesCompilation === "compile-per-occurrence";

/**
 * With "compile-per-occurrence", the numbers of the footnotes go into the scope of the article too,
 * next to the fields that the user gives.
 */
export function withFootnotesInScope<
  T extends Composition & { vfileDataIntoScope?: VfileDataIntoScope },
>(options: T): T {
  if (!isPerOccurrence(options)) return options;

  const { vfileDataIntoScope: fields } = options;
  if (fields === true) return options;

  const list = fields === undefined ? [] : Array.isArray(fields) ? fields : [fields];
  return { ...options, vfileDataIntoScope: [...list, DATA] };
}

/**
 * "md" and "mdx" are kept, anything else ("detect", null, undefined) falls back to "mdx"
 */
function getFormat(format: MdxOptions["format"]): "md" | "mdx" {
  return format === "md" ? "md" : "mdx";
}

function split(entry: Pluggable): { plugin: unknown; settings: unknown[] } {
  if (!Array.isArray(entry)) return { plugin: entry, settings: [] };

  const [plugin, ...settings] = entry as readonly unknown[];
  return { plugin, settings };
}

/**
 * The opinionated rehype plugins, with the slug and the toc entries adjusted:
 * - in MDX, the slug and the toc get the values of the expressions in the headings, also of "export const" in the same document,
 * - the toc runs after the other plugins; with "sources", in the composed tree, so it has the headings of the imported documents too,
 * - with "compile-per-occurrence", each use of an imported document gets its own heading IDs, also for the IDs written in it,
 *   and the links in it to these IDs reach the headings of the same use; its footnotes get their own IDs too.
 *   A document that is not a use, such as Card in <Card>...</Card>, gets a name too, such as "card.import".
 * - with "compile-per-occurrence" in MDX, the footnotes of all documents are in one section at the end of the article.
 */
function adjustRehypePlugins(
  rehypePlugins: PluggableList,
  format: "md" | "mdx",
  { sources, sourcesCompilation }: Composition,
  helpers: Helpers,
  footnotes: Footnotes | undefined,
): PluggableList {
  const perOccurrence =
    sources !== undefined && sourcesCompilation === "compile-per-occurrence";

  // the names of the documents of this evaluation; none with "compile-once" or without "sources"
  const nameOf = perOccurrence
    ? createSourceNames(helpers.getSourceInstanceId, helpers.getSourceId)
    : () => undefined;

  const withValues = (plugin: Attacher, options?: ExpressionValuesOptions): Attacher =>
    format === "mdx"
      ? (withExpressionValues(plugin, helpers.getSourceContext, options) as Attacher)
      : plugin;

  return rehypePlugins.flatMap((entry): Pluggable[] => {
    const { plugin, settings } = split(entry);

    if (plugin === rehypeFlexibleSlug) {
      const options = settings[0] as FlexibleSlugOptions | undefined;

      // the prefix is the name of the document, so the options of the slug are made for each document
      const slug = function (this: unknown) {
        return (tree: Root, file: VFile) => {
          const name = nameOf(file);
          const slugOptions: FlexibleSlugOptions | undefined = perOccurrence
            ? {
                ...options,
                prefix: name ? `${name}-` : "", // no prefix for the article itself
                prefixExistingIds: true, // such as {#custom}, except in the footnotes
              }
            : options;

          const transformer = rehypeFlexibleSlug.call(this as never, slugOptions) as (
            tree: Root,
            file: VFile,
          ) => undefined;
          return transformer(tree, file);
        };
      };

      return [
        withValues(slug as Attacher),
        // the footnote IDs of a use get its name, before the links of rehype-autolink-headings; does nothing without a name
        createRehypeSeparateFootnotes(nameOf),
        // after the IDs are final, before the links of rehype-autolink-headings; does nothing without a name
        createRehypeSeparateLinks(nameOf),
        // the footnotes of all documents in one section at the end of the article
        ...(footnotes
          ? [
              footnotes.rehypeFootnotes as Attacher,
              helpers.operateOnlyInComposedAst(footnotes.rehypeNumberFootnotes as Attacher),
            ]
          : []),
      ];
    }

    if (plugin === rehypeFlexibleToc) {
      // the composed tree has no imports and exports, so the values of "export const" come from nmrc
      const toc = withValues(rehypeFlexibleToc as Attacher, {
        getDeclarations: helpers.getSourceDeclarations,
      });

      // runs after all the other plugins; without "sources", on the document itself
      return [[helpers.operateOnlyInComposedAst(toc), ...settings] as Pluggable];
    }

    return [entry];
  });
}

/**
 * The opinionated mdxOptions: the plugins of `@ipikuka/plugins` first, then the plugins of the user;
 * the handlers are merged, the handlers of the user win.
 */
export function createMdxOptions<T extends MdxOptions>(
  mdxOptions: T | undefined,
  composition: Composition,
  helpers: Helpers,
): T {
  const format = getFormat(mdxOptions?.format);

  const { remarkPlugins, rehypePlugins, recmaPlugins, remarkRehypeOptions } = plugins({
    format,
  });

  // one "Footnotes" section for all documents, only in MDX with "compile-per-occurrence"
  const footnotes =
    format === "mdx" && isPerOccurrence(composition)
      ? createFootnotes({
          getSourceInstanceId: helpers.getSourceInstanceId,
          getSourceId: helpers.getSourceId,
          getSourceContext: helpers.getSourceContext,
          remarkRehypeOptions: mdxOptions?.remarkRehypeOptions,
          sources: composition.sources as Record<string, unknown>,
          baseUrl: mdxOptions?.baseUrl,
        })
      : undefined;

  return {
    ...mdxOptions,
    // the remark and rehype lists of @ipikuka/plugins are always there
    remarkPlugins: [...(remarkPlugins as PluggableList), ...(mdxOptions?.remarkPlugins ?? [])],
    rehypePlugins: [
      ...adjustRehypePlugins(
        rehypePlugins as PluggableList,
        format,
        composition,
        helpers,
        footnotes,
      ),
      ...(mdxOptions?.rehypePlugins ?? []),
    ],
    recmaPlugins: [
      ...(recmaPlugins ?? []),
      ...(footnotes ? [footnotes.recmaFootnotes as Attacher] : []),
      ...(mdxOptions?.recmaPlugins ?? []),
    ],
    remarkRehypeOptions: {
      ...mdxOptions?.remarkRehypeOptions,
      handlers: {
        ...remarkRehypeOptions.handlers,
        ...mdxOptions?.remarkRehypeOptions?.handlers,
      },
    },
  } as T;
}
