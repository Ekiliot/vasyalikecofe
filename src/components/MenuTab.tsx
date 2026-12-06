"use client";

import { useEffect, useMemo, useState } from "react";
import {
  RECIPES,
  LocalizedRecipeContent,
  Recipe,
  RecipeCategory,
  getLocalizedRecipe,
} from "@/data/recipes";
import { fuzzyScore } from "@/lib/fuzzy";
import { useCloud } from "@/lib/cloud";
import { useI18n } from "@/lib/i18n";
import { buzz } from "@/lib/utils";

type FilterKey = "all" | "favs" | RecipeCategory;

function CategoryIcon({ category }: { category: RecipeCategory }) {
  if (category === "coffee") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V8Z" />
        <path d="M16 9h2a2.2 2.2 0 0 1 0 4.4h-2" />
      </svg>
    );
  }
  if (category === "tea") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 20c6 0 11-4 12-12-8 1-12 6-12 12Z" />
        <path d="M6 20c3-4 6-7 10-9" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l2.2 5.3L20 9l-4.3 3.8 1.2 5.7L12 15.6 7.1 18.5l1.2-5.7L4 9l5.8-.7L12 3Z" />
    </svg>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={filled ? "star-svg filled" : "star-svg"}
    >
      <path d="M12 2.8l2.8 5.7 6.3.9-4.55 4.43 1.08 6.27L12 17.14 6.37 20.1l1.08-6.27L2.9 9.4l6.3-.9L12 2.8Z" />
    </svg>
  );
}

export default function MenuTab() {
  const { lang, t } = useI18n();
  const { bundle, authenticated, syncCloud } = useCloud();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [favs, setFavs] = useState<string[]>([]);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("recipe_favs_v1") || "null");
      if (Array.isArray(saved)) {
        setFavs(saved.filter((x) => typeof x === "string"));
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!authenticated || !bundle) return;
    setFavs(bundle.barista.favoriteRecipes);
  }, [authenticated, bundle]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("recipe_favs_v1", JSON.stringify(favs));
    } catch {
      // Ignore storage errors
    }
  }, [favs, hydrated]);

  const favSet = useMemo(() => new Set(favs), [favs]);

  const toggleFav = (id: string) => {
    buzz();
    setFavs((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [id, ...prev];
      void syncCloud({ action: "updateProfile", favoriteRecipes: next });
      return next;
    });
  };

  const toggleOpen = (id: string) => {
    buzz();
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filtered = useMemo(() => {
    const q = query.trim();
    const scored = RECIPES.reduce<{ r: Recipe; score: number }[]>((acc, r) => {
      if (filter === "favs" && !favSet.has(r.id)) return acc;
      if (
        (filter === "coffee" || filter === "tea" || filter === "special") &&
        r.category !== filter
      ) {
        return acc;
      }
      if (!q) {
        acc.push({ r, score: 0 });
        return acc;
      }
      const active = getLocalizedRecipe(r, lang);
      const other = getLocalizedRecipe(r, lang === "ru" ? "ro" : "ru");
      const s = fuzzyScore(q, [
        active.name,
        other.name,
        ...active.ingredients.map((i) => i.name),
        ...other.ingredients.map((i) => i.name),
      ]);
      if (s !== null) acc.push({ r, score: s });
      return acc;
    }, []);

    return scored
      .sort((a, b) => {
        if (q && Math.abs(a.score - b.score) > 0.05) {
          return a.score - b.score;
        }
        const fa = favSet.has(a.r.id) ? 1 : 0;
        const fb = favSet.has(b.r.id) ? 1 : 0;
        return fb - fa;
      })
      .map((x) => x.r);
  }, [query, filter, favSet, lang]);

  const filters: { id: FilterKey; label: string; count?: number }[] = [
    { id: "all", label: t.menu.filterAll },
    { id: "favs", label: `★ ${t.menu.filterFavs}`, count: favs.length },
    { id: "coffee", label: t.menu.filterCoffee },
    { id: "tea", label: t.menu.filterTea },
    { id: "special", label: t.menu.filterSpecial },
  ];

  const splitServing = (content: LocalizedRecipeContent) => {
    const cupRow = content.ingredients.find((i) => {
      const lower = i.name.toLowerCase();
      return lower.startsWith("стакан") || lower.startsWith("pahar");
    });
    const core = content.ingredients.filter((i) => i !== cupRow);
    return { cupRow, core };
  };

  return (
    <>
      <div className="rec-top">
        <h2>{t.menu.title}</h2>
        <span className="rec-count">{filtered.length}</span>
      </div>

      <div className="search-box" style={{ marginTop: 10 }}>
        <input
          type="text"
          placeholder={t.menu.searchPlaceholder}
          aria-label={t.menu.searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            type="button"
            className="search-clr"
            aria-label={t.picker.clearSearch}
            onClick={() => setQuery("")}
          >
            ×
          </button>
        )}
      </div>

      <div className="rec-filters" role="tablist">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            className={`rec-fchip${filter === f.id ? " active" : ""}`}
            aria-selected={filter === f.id}
            onClick={() => {
              buzz();
              setFilter(f.id);
            }}
          >
            <span>{f.label}</span>
            {typeof f.count === "number" && f.count > 0 && (
              <b className="rec-fbadge">{f.count}</b>
            )}
          </button>
        ))}
      </div>

      {filtered.length > 0 ? (
        <div className="rec-list">
          {filtered.map((recipe) => {
            const content = getLocalizedRecipe(recipe, lang);
            const isFav = favSet.has(recipe.id);
            const isOpen = Boolean(openIds[recipe.id]);
            const { cupRow, core } = splitServing(content);

            return (
              <article
                key={recipe.id}
                className={`card rec-card${isFav ? " is-fav" : ""}${
                  isOpen ? " is-open" : ""
                }`}
              >
                <div className="rec-head">
                  <button
                    type="button"
                    className="rec-toggle"
                    aria-expanded={isOpen}
                    onClick={() => toggleOpen(recipe.id)}
                  >
                    <span className={`rec-badge cat-${recipe.category}`}>
                      <CategoryIcon category={recipe.category} />
                    </span>
                    <span className="rec-title-wrap">
                      <span className="rec-title">{content.name}</span>
                      <span className="rec-sub">
                        <span className="rec-vol">{content.volume}</span>
                        <span>·</span>
                        <span>{t.menu.ingCount(core.length)}</span>
                      </span>
                    </span>
                    <span className="rec-chev" aria-hidden="true">
                      ›
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`rec-star${isFav ? " active" : ""}`}
                    aria-pressed={isFav}
                    aria-label={t.menu.favAria}
                    onClick={() => toggleFav(recipe.id)}
                  >
                    <StarIcon filled={isFav} />
                  </button>
                </div>

                {isOpen && (
                  <div className="rec-body">
                    {cupRow && (
                      <div className="rec-cup-bar">
                        <span>{cupRow.name}</span>
                        <b>{cupRow.amount}</b>
                      </div>
                    )}

                    <ul className="rec-ings">
                      {core.map((ing) => (
                        <li key={ing.name}>
                          <span className="rec-ing-name">{ing.name}</span>
                          <b className="rec-ing-amt">{ing.amount}</b>
                        </li>
                      ))}
                    </ul>

                    <div className="rec-how">
                      <span className="rec-how-lbl">{t.menu.methodLabel}</span>
                      <p>{content.how}</p>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="empty-msg">
          {filter === "favs" && !query ? t.menu.emptyFavs : t.menu.empty}
        </p>
      )}
    </>
  );
}
