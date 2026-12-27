import {
  serialize as serialize_,
  getSourceContext,
  getSourceDeclarations,
  getSourceInstanceId,
  getSourceId,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/serialize";
import type {
  SerializeResult,
  SerializeProps,
  SerializeOptions,
  Sources,
  SourcesCompilation,
} from "next-mdx-remote-client/serialize";
import type { TocItem } from "@ipikuka/plugins";

import {
  createMdxOptions,
  withFootnotesInScope,
  withSourcesCompilation,
  type Helpers,
} from "./lib/options.js";

export type {
  SerializeResult,
  SerializeProps,
  SerializeOptions,
  Sources,
  SourcesCompilation,
  TocItem,
};

const helpers = {
  getSourceContext,
  getSourceDeclarations,
  getSourceInstanceId,
  getSourceId,
  operateOnlyInComposedAst,
} as Helpers;

/**
 *
 * Opinionated serialize wrapper for "next-mdx-remote-client/serialize"
 *
 */
export async function serialize<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>({
  source,
  options,
}: SerializeProps<TScope>): Promise<
  SerializeResult<TFrontmatter, TScope & { toc?: TocItem[] }>
> {
  const { mdxOptions, ...options_ } = options || {};
  const rest = withSourcesCompilation(options_);

  return await serialize_<TFrontmatter, TScope>({
    source,
    options: withFootnotesInScope({
      vfileDataIntoScope: "toc",
      ...rest,
      mdxOptions: createMdxOptions(mdxOptions, rest, helpers),
    }),
  });
}
