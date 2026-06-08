import { loadRecruits } from "./data";
import { loadAllPlayers, nameSlug } from "./stats";
import { loadIncomingWithBpm } from "./models";

// ─────────────────────────────────────────────
// Resolve a player name → their /players/[slug] page, but ONLY when a page
// actually exists for them. The valid set is the exact union that the slug
// route's generateStaticParams builds (returning B1G players, incoming
// transfers, 2026 recruits), so a link this returns can never 404.
// ─────────────────────────────────────────────

let _slugs: Set<string> | null = null;
function pageSlugs(): Set<string> {
  if (_slugs) return _slugs;
  const s = new Set<string>();
  loadAllPlayers().forEach((p) => s.add(p.slug));
  loadIncomingWithBpm().forEach((t) => s.add(nameSlug(t.name)));
  loadRecruits().forEach((r) => s.add(nameSlug(r.name)));
  _slugs = s;
  return s;
}

// The href to a player's profile page, or null if no page exists for that name.
export function playerHref(name: string): string | null {
  if (!name) return null;
  const slug = nameSlug(name);
  return pageSlugs().has(slug) ? `/players/${slug}` : null;
}
