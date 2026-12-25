// Port of flutter_app/lib/features/categories/domain/category_search.dart.

import { CATEGORY_KEYWORDS } from "./reference-data";

export interface CategoryNode {
  id: string;
  name: string;
  icon?: string | null;
  parent_id?: string | null;
  subcategories: CategorySubNode[];
}

export interface CategorySubNode {
  id: string;
  name: string;
  icon?: string | null;
  parent_id?: string | null;
}

export interface CategoryMatch {
  node: CategoryNode;
  subcategory: CategorySubNode | null;
  score: number;
}

export function categoryTreeFromJson(raw: unknown): CategoryNode[] {
  if (!Array.isArray(raw)) return [];
  const out: CategoryNode[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const j = item as Record<string, unknown>;
    if (typeof j.id !== "string" || typeof j.name !== "string") continue;
    out.push({
      id: j.id,
      name: j.name,
      icon: typeof j.icon === "string" ? j.icon : null,
      parent_id: typeof j.parent_id === "string" ? j.parent_id : null,
      subcategories: Array.isArray(j.subcategories)
        ? j.subcategories
            .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === "object")
            .filter((s) => typeof s.id === "string" && typeof s.name === "string")
            .map((s) => ({
              id: s.id as string,
              name: s.name as string,
              icon: typeof s.icon === "string" ? s.icon : null,
              parent_id: typeof s.parent_id === "string" ? s.parent_id : typeof j.id === "string" ? j.id : null,
            }))
        : [],
    });
  }
  return out;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function nameScore(name: string, q: string): number {
  const n = norm(name);
  if (n === q) return 120;
  if (n.startsWith(q)) return 100;
  if (n.split(" ").some((w) => w.startsWith(q))) return 90;
  if (n.includes(q)) return 70;
  return 0;
}

function keywordScore(name: string, q: string): number {
  const words = CATEGORY_KEYWORDS[name];
  if (!words) return 0;
  let best = 0;
  for (const raw of words) {
    const k = norm(raw);
    if (k === q) return 95;
    if (k.startsWith(q) && q.length >= 2) best = Math.max(best, 85);
    if (` ${q} `.includes(` ${k} `) && k.length >= 3) best = Math.max(best, 88);
  }
  return best;
}

export function searchCategories(query: string, tree: CategoryNode[], limit = 12): CategoryMatch[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const matches: (CategoryMatch & { index: number })[] = [];
  tree.forEach((node, index) => {
    const top = nameScore(node.name, q);
    if (top > 0) matches.push({ node, subcategory: null, score: top - 5, index: matches.length });
    for (const sub of node.subcategories) {
      const score = Math.max(nameScore(sub.name, q), keywordScore(sub.name, q));
      if (score > 0) matches.push({ node, subcategory: sub, score, index: matches.length });
    }
    void index;
  });
  matches.sort((a, b) => b.score - a.score || a.index - b.index);
  return matches.slice(0, limit).map(({ node, subcategory, score }) => ({ node, subcategory, score }));
}

export const MTUMBA_SUBCATEGORY = "Mtumba (Second-hand Clothes)";

export function subcategoryHighlight(name?: string | null): { emoji: string; label: string } | null {
  return name === MTUMBA_SUBCATEGORY ? { emoji: "♻️", label: "Popular" } : null;
}
