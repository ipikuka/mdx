import React from "react";
import ReactDOMServer from "react-dom/server";

import {
  serialize,
  type SerializeOptions,
  type SerializeProps,
  type TocItem,
} from "../../src/serialize.js";
import { evaluate, type EvaluateOptions } from "../../src/rsc.js";

import { MDXClient, type MDXComponents } from "../../src/index.js";

export async function renderStatic({
  source,
  options,
  components,
}: {
  source: SerializeProps["source"];
  options?: SerializeProps["options"];
  components?: MDXComponents;
}): Promise<string> {
  const mdxSource = await serialize({ source, options });

  if ("error" in mdxSource) throw mdxSource.error;

  return ReactDOMServer.renderToStaticMarkup(
    <MDXClient {...mdxSource} components={components} />,
  );
}

type Options = SerializeOptions & EvaluateOptions;

type Outcome = { html: string; toc?: TocItem[]; error?: Error };

/**
 * The same source and options, in the "pages" router (serialize + MDXClient)
 * and in the "app" router (evaluate).
 */
export const routers: Record<
  string,
  (source: string, options?: Options, components?: MDXComponents) => Promise<Outcome>
> = {
  pages: async (source, options, components) => {
    const result = await serialize<Record<string, unknown>>({ source, options });

    if ("error" in result) return { html: "", error: result.error };

    const html = ReactDOMServer.renderToStaticMarkup(
      <MDXClient {...result} components={components} />,
    );

    return { html, toc: result.scope.toc };
  },
  app: async (source, options, components) => {
    const { content, scope, error } = await evaluate({ source, options, components });

    if (error) return { html: "", error };

    return { html: ReactDOMServer.renderToStaticMarkup(content), toc: scope.toc };
  },
};
