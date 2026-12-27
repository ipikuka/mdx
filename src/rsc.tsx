import React from "react";
import {
  evaluate as evaluate_,
  getSourceContext,
  getSourceDeclarations,
  getSourceInstanceId,
  getSourceId,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/rsc";
import type { EvaluateProps, EvaluateResult, MDXRemoteProps } from "next-mdx-remote-client/rsc";
import type { TocItem } from "@ipikuka/plugins";

import {
  createMdxOptions,
  withFootnotesInScope,
  withSourcesCompilation,
  type Helpers,
} from "./lib/options.js";

export type {
  MDXRemoteProps,
  MDXRemoteOptions,
  EvaluateProps,
  EvaluateOptions,
  EvaluateResult,
  Modules,
  ModuleNamespace,
  Sources,
  SourcesCompilation,
  MDXComponents,
  MDXContent,
  MDXProps,
  MDXModule,
} from "next-mdx-remote-client/rsc";

export type { TocItem } from "@ipikuka/plugins";

const helpers = {
  getSourceContext,
  getSourceDeclarations,
  getSourceInstanceId,
  getSourceId,
  operateOnlyInComposedAst,
} as Helpers;

/**
 *
 * Opinionated evaluate wrapper for "next-mdx-remote-client/rsc"
 *
 */
export async function evaluate<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>({
  source,
  options = {},
  components = {},
}: EvaluateProps<TScope>): Promise<EvaluateResult<TFrontmatter, TScope & { toc?: TocItem[] }>> {
  // v8 ignore next
  const { mdxOptions, ...options_ } = options || {};
  const rest = withSourcesCompilation(options_);

  return await evaluate_<TFrontmatter, TScope>({
    source,
    options: withFootnotesInScope({
      vfileDataIntoScope: "toc",
      ...rest,
      mdxOptions: createMdxOptions(mdxOptions, rest, helpers),
    }),
    components,
  });
}

/**
 *
 * MDXRemote which uses opinionated wrapper evaluate for "next-mdx-remote-client/rsc"
 *
 */
export async function MDXRemote(props: MDXRemoteProps): Promise<React.JSX.Element> {
  const { onError: ErrorComponent, ...rest } = props;

  const { content, error } = await evaluate(rest);

  if (error && !ErrorComponent) throw error;

  if (error && ErrorComponent) return <ErrorComponent error={error} />;

  return content;
}
