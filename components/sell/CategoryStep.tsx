"use client";

import { useState } from "react";
import { Check, CheckCircle2, ChevronRight, Search, X } from "lucide-react";
import { SellCard, SellLabel } from "./SellPrimitives";
import { SellStepScaffold } from "./SellStepScaffold";
import { LandSize } from "@/lib/sell/land-size";
import {
  MTUMBA_SUBCATEGORY,
  searchCategories,
  subcategoryHighlight,
  type CategoryNode,
  type CategorySubNode,
} from "@/lib/sell/category-search";
import { resolveCategoryVisual, subcategoryArtwork } from "@/lib/sell/category-visuals";
import { isStepComplete } from "@/lib/sell/flow";
import type { SellWizardData } from "@/lib/sell/types";

/** Exact _pickCategory port: returns next data without mutating previous. */
export function pickCategoryDraft(data: SellWizardData, node: CategoryNode, sub: CategorySubNode | null): SellWizardData {
  const categoryChanged = data.categoryId !== node.id;
  const nextSubId = sub ? sub.id : null;
  const attributes =
    categoryChanged || data.subcategoryId !== nextSubId ? {} : { ...data.attributes };
  return {
    ...data,
    categoryId: node.id,
    category: node.name,
    subcategoryId: nextSubId,
    subcategoryName: sub ? sub.name : null,
    condition: sub?.name === MTUMBA_SUBCATEGORY ? "used" : node.name === "Land" ? null : data.condition,
    attributes,
  };
}

export function stripLandFieldsIfNotLand(data: SellWizardData): Record<string, string> {
  if (data.category.trim().toLowerCase() === "land") return data.attributes;
  const out = { ...data.attributes };
  for (const k of LandSize.fieldNames) delete out[k];
  return out;
}

function ArtThumb({ src, emoji, size = 46, gradient }: { src: string | null; emoji: string; size?: number; gradient: readonly string[] }) {
  const [broken, setBroken] = useState(false);
  return (
    <span
      className="sl-art-thumb"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${gradient[0]}55, ${gradient[1] ?? gradient[0]}30), rgba(17,29,53,0.9)`,
      }}
      aria-hidden="true"
    >
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" onError={() => setBroken(true)} className="sl-art-img" />
      ) : (
        <span className="sl-art-emoji" style={{ fontSize: Math.round(size * 0.46) }}>{emoji}</span>
      )}
    </span>
  );
}

export function CategoryStep({
  data,
  error,
  onErrorChange,
  tree,
  loading,
  failed,
  onRetryTree,
  query,
  onQueryChange,
  onOpenSubcategories,
  onAdvanceToDetails,
  onBack,
}: {
  data: SellWizardData;
  error: string | null;
  onErrorChange: (msg: string | null) => void;
  tree: CategoryNode[];
  loading: boolean;
  failed: boolean;
  onRetryTree: () => void;
  query: string;
  onQueryChange: (q: string) => void;
  onOpenSubcategories: (node: CategoryNode | null, presetData?: SellWizardData | null) => void;
  onAdvanceToDetails: (nextData: SellWizardData) => void;
  onBack: () => void;
}) {
  const pickedNode = data.categoryId ? tree.find((n) => n.id === data.categoryId) ?? null : null;

  const openNode = (node: CategoryNode) => {
    onErrorChange(null);
    if (node.subcategories.length === 0) {
      onAdvanceToDetails(pickCategoryDraft(data, node, null));
      return;
    }
    if (data.categoryId !== node.id) {
      onOpenSubcategories(node, pickCategoryDraft(data, node, null));
    } else {
      onOpenSubcategories(node, null);
    }
  };

  const pickAndGo = (node: CategoryNode, sub: CategorySubNode | null) => {
    onErrorChange(null);
    const next = pickCategoryDraft(data, node, sub);
    next.attributes = stripLandFieldsIfNotLand(next);
    onAdvanceToDetails(next);
  };

  const handleNext = () => {
    if (isStepComplete(2, data)) {
      onAdvanceToDetails({ ...data, attributes: stripLandFieldsIfNotLand(data) });
      return;
    }
    const chosen = pickedNode ?? tree.find((n) => n.id === data.categoryId);
    if (chosen) {
      openNode(chosen);
      return;
    }
    onErrorChange("Choose the category your item belongs in.");
  };

  const matches = query.length > 0 ? searchCategories(query, tree) : [];

  return (
    <SellStepScaffold
      step={2}
      title="Category"
      subtitle="Where would a buyer look for it? Search, or tap a category to choose the type of item."
      error={error}
      onNext={handleNext}
      onBack={onBack}
    >
      <div className="sl-search-box">
        <Search size={18} color="#8A9BBF" aria-hidden="true" className="sl-search-icon" />
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search: maize, iPhone, plot, mtumba…"
          aria-label="Search categories"
          data-testid="sell-category-search"
          className="sl-search-input"
        />
        {query && (
          <button type="button" className="sl-search-clear" aria-label="Clear search" onClick={() => onQueryChange("")}>
            <X size={16} />
          </button>
        )}
      </div>

      <div className="sl-space-section" />

      {pickedNode && query.length === 0 && (
        <SellCard className="sl-picked-banner" highlight>
          <ArtThumb
            src={subcategoryArtwork(pickedNode.name, data.subcategoryName)}
            emoji={resolveCategoryVisual(pickedNode.name).emoji}
            size={40}
            gradient={resolveCategoryVisual(pickedNode.name).gradient}
          />
          <div className="sl-picked-text">
            <div className="sl-mini-kicker">FILED UNDER</div>
            <div className="sl-picked-name">
              {data.subcategoryName ? `${pickedNode.name} › ${data.subcategoryName}` : pickedNode.name}
            </div>
          </div>
          <CheckCircle2 size={20} color="#A78BFA" aria-label="Category chosen" />
        </SellCard>
      )}

      {loading ? (
        <div className="sl-skeleton-list" aria-label="Loading categories">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="sl-skeleton-row" />)}
        </div>
      ) : failed ? (
        <SellCard>
          <div className="sl-fail-row">
            <span>Couldn&apos;t load the categories. Check your connection.</span>
            <button type="button" className="sl-link-btn" onClick={onRetryTree}>Retry</button>
          </div>
        </SellCard>
      ) : query.length > 0 ? (
        matches.length === 0 ? (
          <div className="sl-empty-results" role="status">
            <div className="sl-empty-emoji" aria-hidden="true">🔎</div>
            <div className="sl-empty-title">Nothing called &quot;{query}&quot; yet.</div>
            <div className="sl-empty-sub">Try another word, or clear the search and browse the categories.</div>
          </div>
        ) : (
          <div className="sl-cat-list" data-testid="category-search-results">
            {matches.map((m, idx) => {
              const visual = resolveCategoryVisual(m.node.name);
              const chosen = m.subcategory
                ? data.subcategoryId === m.subcategory.id
                : data.categoryId === m.node.id && data.subcategoryId == null;
              return (
                <button
                  key={`${m.node.id}-${m.subcategory?.id ?? "top"}-${idx}`}
                  type="button"
                  className={`sl-cat-row${chosen ? " sl-cat-row-chosen" : ""}`}
                  onClick={() => {
                    if (m.subcategory) {
                      pickAndGo(m.node, m.subcategory);
                    } else if (m.node.subcategories.length === 0) {
                      pickAndGo(m.node, null);
                    } else {
                      onQueryChange("");
                      openNode(m.node);
                    }
                  }}
                >
                  <ArtThumb
                    src={m.subcategory ? subcategoryArtwork(m.node.name, m.subcategory.name) : visual.assetPath}
                    emoji={visual.emoji}
                    gradient={visual.gradient}
                  />
                  <span className="sl-cat-row-text">
                    <span className="sl-cat-name">{m.subcategory ? m.subcategory.name : m.node.name}</span>
                    <span className="sl-cat-sample">{m.subcategory ? `in ${m.node.name}` : "Category"}</span>
                  </span>
                  {chosen ? <Check size={20} color="#A78BFA" /> : <ChevronRight size={20} color="#8A9BBF" />}
                </button>
              );
            })}
          </div>
        )
      ) : (
        <>
          <SellLabel>ALL CATEGORIES</SellLabel>
          <div className="sl-space-label" />
          <div className="sl-cat-list" data-testid="category-all-list">
            {tree.map((node) => {
              const visual = resolveCategoryVisual(node.name);
              const chosen = data.categoryId === node.id && (data.subcategoryId != null || node.subcategories.length === 0);
              const sample = data.categoryId === node.id && data.subcategoryName
                ? data.subcategoryName
                : node.subcategories.slice(0, 3).map((s) => s.name).join(" · ");
              return (
                <button
                  key={node.id}
                  type="button"
                  className={`sl-cat-row${chosen ? " sl-cat-row-chosen" : ""}`}
                  style={chosen ? { borderColor: visual.gradient[0] } : undefined}
                  onClick={() => openNode(node)}
                >
                  <ArtThumb src={visual.assetPath} emoji={visual.emoji} gradient={visual.gradient} />
                  <span className="sl-cat-row-text">
                    <span className="sl-cat-name">{node.name}</span>
                    <span className="sl-cat-sample">{sample}</span>
                  </span>
                  {node.subcategories.length === 0 || chosen ? (
                    chosen ? <CheckCircle2 size={20} color="#A78BFA" /> : <Check size={20} color="#A78BFA" />
                  ) : (
                    <ChevronRight size={20} color="#8A9BBF" />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </SellStepScaffold>
  );
}

export function SubcategoryStep({
  data,
  node,
  onPick,
  onBack,
}: {
  data: SellWizardData;
  node: CategoryNode;
  onPick: (next: SellWizardData) => void;
  onBack: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const visual = resolveCategoryVisual(node.name);

  const pick = (sub: CategorySubNode) => {
    setError(null);
    const next = pickCategoryDraft(data, node, sub);
    onPick({ ...next, attributes: stripLandFieldsIfNotLand(next) });
  };

  const next = () => {
    if (isStepComplete(2, data) && data.categoryId === node.id && data.subcategoryId) {
      onPick({ ...data, attributes: stripLandFieldsIfNotLand(data) });
    } else {
      setError(`Choose the type of item within ${node.name}.`);
    }
  };

  return (
    <SellStepScaffold
      step={2}
      title={node.name}
      subtitle="What kind of item is it? Pick the one a buyer would look for."
      error={error}
      onNext={next}
      onBack={onBack}
    >
      <div
        className="sl-subcat-header"
        style={{
          background: `linear-gradient(135deg, ${visual.gradient[0]}52, ${visual.gradient[1] ?? visual.gradient[0]}1f)`,
          borderColor: `${visual.gradient[0]}99`,
        }}
      >
        <ArtThumb src={visual.assetPath} emoji={visual.emoji} size={46} gradient={visual.gradient} />
        <div className="sl-subcat-head-text">
          <div className="sl-subcat-kicker">CATEGORY</div>
          <div className="sl-subcat-name">{node.name}</div>
        </div>
        <button type="button" data-testid="sell-category-change" className="sl-link-underline-light" onClick={onBack}>
          Change
        </button>
      </div>

      <div className="sl-space-section" />
      <SellLabel>TYPE OF ITEM</SellLabel>
      <div className="sl-space-label" />

      <div className="sl-cat-list" data-testid="subcategory-list">
        {node.subcategories.map((sub) => {
          const chosen = data.subcategoryId === sub.id;
          const highlight = subcategoryHighlight(sub.name);
          return (
            <button
              key={sub.id}
              type="button"
              className={`sl-cat-row${chosen ? " sl-cat-row-chosen" : ""}`}
              onClick={() => pick(sub)}
            >
              <ArtThumb src={subcategoryArtwork(node.name, sub.name)} emoji={visual.emoji} size={44} gradient={visual.gradient} />
              <span className="sl-cat-row-text">
                <span className="sl-sub-row-title">
                  <span className="sl-sub-name">{sub.name}</span>
                  {highlight && <span className="sl-popular-badge">{highlight.emoji} {highlight.label.toUpperCase()}</span>}
                </span>
              </span>
              {chosen ? <Check size={20} color="#A78BFA" /> : <ChevronRight size={20} color="#8A9BBF" />}
            </button>
          );
        })}
      </div>
    </SellStepScaffold>
  );
}
