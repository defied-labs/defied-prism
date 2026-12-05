import type { Item } from "fumadocs-core/page-tree";

import { Badge } from "@/components/ui/Badge";

const COMPONENT_PAGE = /^\/docs\/components\/([^/]+)$/;

/**
 * Page-tree transformer that appends a "New" badge to component pages whose
 * slug is in `newComponents` (components whose manifest `metadata.since` is
 * in the current CLI minor release). Structurally a fumadocs
 * `PageTreeTransformer`: it only needs the `file` hook.
 */
export function newComponentBadges(newComponents: readonly string[]): {
  file: (node: Item) => Item;
} {
  const fresh = new Set(newComponents);
  return {
    file(node: Item): Item {
      const slug = COMPONENT_PAGE.exec(node.url)?.[1];
      if (!slug || !fresh.has(slug)) return node;
      return {
        ...node,
        // Keyed: fumadocs renders `[icon, name]` as an array inside its sidebar Link.
        name: (
          <span key={node.url} className="inline-flex items-center gap-2">
            {node.name}
            <Badge status="primary" size="sm">
              New
            </Badge>
          </span>
        ),
      };
    },
  };
}
