import type { VFile } from "vfile";

type Lookup = (target: VFile) => string | undefined;

/**
 * the readable base of a "sources" key, the same as the names of next-mdx-remote-client:
 * "https://example.com/parts/Avatar.mdx" gives "avatar"
 */
function baseOf(sourceId: string): string {
  const path = URL.canParse(sourceId) ? new URL(sourceId).pathname : sourceId;
  let name = path.split("/").filter(Boolean).at(-1) ?? "";

  try {
    name = decodeURIComponent(name);
  } catch {
    // a malformed escape is left as it is
  }

  return (
    name
      .replace(/\.mdx?$/i, "")
      .normalize("NFC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "source"
  );
}

/**
 * Creates the names that the IDs of a document start with, for one evaluation, with "compile-per-occurrence":
 * - a use of an imported document has the name of next-mdx-remote-client, such as "note" and "note-1",
 * - a document that is only imported, such as `Avatar` in `<Card components={{ Avatar }} />`, is compiled
 *   as a copy that is not a use; it gets "avatar.import", the next copy "avatar.import-1",
 *   since the names of next-mdx-remote-client never have a ".",
 * - the article has no name.
 */
export function createSourceNames(getSourceInstanceId: Lookup, getSourceId: Lookup): Lookup {
  const names = new WeakMap<VFile, string>();
  const counts = new Map<string, number>();

  return (file) => {
    const instanceId = getSourceInstanceId(file);
    if (instanceId !== undefined) return instanceId;

    const sourceId = getSourceId(file);
    if (sourceId === undefined) return undefined; // the article

    let name = names.get(file);
    if (name === undefined) {
      const base = `${baseOf(sourceId)}.import`;
      const count = counts.get(base) ?? 0;
      name = count === 0 ? base : `${base}-${count}`;
      counts.set(base, count + 1);
      names.set(file, name);
    }

    return name;
  };
}
