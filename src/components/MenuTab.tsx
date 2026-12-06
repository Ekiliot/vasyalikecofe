"use client";

import { useEffect, useMemo, useState } from "react";
import { BottomSheet, IosSearchBar } from "./ui/IosPrimitives";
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

function splitServing(content: LocalizedRecipeContent) {
  const cupRow = content.ingredients.find((i) => {
    const lower = i.name.toLowerCase();
    return lower.startsWith("стакан") || lower.startsWith("pahar");
  });
  const core = content.ingredients.filter((i) => i !== cupRow);
  return { cupRow, core };
}

export default function MenuTab() {
  const { lang, t } = useI18n();
  const { bundle, authenticated, syncCloud } = useCloud();
  const isRo = lang === "ro";

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [favs, setFavs] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Active recipe in the animated BottomSheet
  const [activeId, setActiveId] = useState<string | null>(null);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [burstStarId, setBurstStarId] = useState<string | null>(null);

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

  const toggleFav = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    buzz();
    const adding = !favSet.has(id);
    if (adding) {
      setBurstStarId(id);
      setTimeout(() => {
        setBurstStarId((cur) => (cur === id ? null : cur));
      }, 520);
    }
    setFavs((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [id, ...prev];
      void syncCloud({ action: "updateProfile", favoriteRecipes: next });
      return next;
    });
  };

  const openRecipe = (id: string) => {
    buzz();
    setActiveId(id);
    setCheckedMap({});
  };

  const closeRecipe = () => {
    setActiveId(null);
    setCheckedMap({});
  };

  const toggleIngredient = (ingName: string) => {
    buzz();
    setCheckedMap((prev) => ({ ...prev, [ingName]: !prev[ingName] }));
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

  const filters: {
    id: FilterKey;
    label: string;
    category?: RecipeCategory;
    isFav?: boolean;
    count?: number;
  }[] = [
    { id: "all", label: t.menu.filterAll },
    { id: "favs", label: t.menu.filterFavs, isFav: true, count: favs.length },
    { id: "coffee", label: t.menu.filterCoffee, category: "coffee" },
    { id: "tea", label: t.menu.filterTea, category: "tea" },
    { id: "special", label: t.menu.filterSpecial, category: "special" },
  ];

  const activeIndex = activeId
    ? filtered.findIndex((r) => r.id === activeId)
    : -1;
  const activeRecipe =
    activeId
      ? RECIPES.find((r) => r.id === activeId) || null
      : null;
  const activeContent = activeRecipe
    ? getLocalizedRecipe(activeRecipe, lang)
    : null;
  const activeParts = activeContent ? splitServing(activeContent) : null;
  const activeFav = activeRecipe ? favSet.has(activeRecipe.id) : false;

  const totalCore = activeParts ? activeParts.core.length : 0;
  const checkedCount = activeParts
    ? activeParts.core.filter((i) => checkedMap[i.name]).length
    : 0;
  const progressPct =
    totalCore > 0 ? Math.round((checkedCount / totalCore) * 100) : 0;
  const allDone = totalCore > 0 && checkedCount === totalCore;

  const stepRecipe = (dir: -1 | 1) => {
    if (filtered.length < 2 || activeIndex < 0) return;
    buzz();
    const nextIdx = (activeIndex + dir + filtered.length) % filtered.length;
    setActiveId(filtered[nextIdx].id);
    setCheckedMap({});
  };

  return (
    <div className="rec-root">
      {/* Search Bar with Live Count Pill */}
      <div className="rec-search-bar">
        <IosSearchBar
          value={query}
          onChange={setQuery}
          placeholder={t.menu.searchPlaceholder}
          clearLabel={t.picker.clearSearch}
          className="rec-search-input"
        />
        <span
          key={filtered.length}
          className="rec-live-pill"
          aria-live="polite"
        >
          {filtered.length}
        </span>
      </div>

      {/* Animated Category Filter Pills */}
      <div className="rec-filters" role="tablist">
        {filters.map((f) => {
          const isActive = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              className={`rec-fchip${isActive ? " active" : ""}`}
              aria-selected={isActive}
              onClick={() => {
                buzz();
                setFilter(f.id);
              }}
            >
              {f.isFav && (
                <span className="rec-fchip-star" aria-hidden="true">
                  ★
                </span>
              )}
              {f.category && (
                <span className="rec-fchip-ico" aria-hidden="true">
                  <CategoryIcon category={f.category} />
                </span>
              )}
              <span>{f.label}</span>
              {typeof f.count === "number" && f.count > 0 && (
                <b key={f.count} className="rec-fbadge">
                  {f.count}
                </b>
              )}
            </button>
          );
        })}
      </div>

      {/* Staggered 2-Column Animated Bento Grid */}
      {filtered.length > 0 ? (
        <div
          key={`${filter}-${query.trim().toLowerCase()}`}
          className="rec-grid"
        >
          {filtered.map((recipe, idx) => {
            const content = getLocalizedRecipe(recipe, lang);
            const isFav = favSet.has(recipe.id);
            const isBurst = burstStarId === recipe.id;
            const { core } = splitServing(content);

            return (
              <article
                key={recipe.id}
                className={`rec-tile cat-${recipe.category}${
                  isFav ? " is-fav" : ""
                }`}
                style={
                  {
                    "--i": Math.min(idx, 12),
                  } as React.CSSProperties
                }
                onClick={() => openRecipe(recipe.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openRecipe(recipe.id);
                  }
                }}
              >
                <div className="rec-tile-top">
                  <span className={`rec-orb cat-${recipe.category}`}>
                    <CategoryIcon category={recipe.category} />
                  </span>

                  <button
                    type="button"
                    className={`rec-star${isFav ? " active" : ""}${
                      isBurst ? " burst" : ""
                    }`}
                    aria-pressed={isFav}
                    aria-label={t.menu.favAria}
                    onClick={(e) => toggleFav(recipe.id, e)}
                  >
                    <StarIcon filled={isFav} />
                  </button>
                </div>

                <h3 className="rec-tile-name">{content.name}</h3>

                <div className="rec-tile-meta">
                  <span className="rec-vol-pill">{content.volume}</span>
                  <span className="rec-ing-cnt">
                    {t.menu.ingCount(core.length)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rec-empty-box">
          <div className="rec-empty-orb" aria-hidden="true">
            {filter === "favs" && !query ? "★" : "☕"}
          </div>
          <p className="rec-empty-txt">
            {filter === "favs" && !query ? t.menu.emptyFavs : t.menu.empty}
          </p>
        </div>
      )}

      {/* Interactive iOS Recipe Detail BottomSheet */}
      <BottomSheet
        open={Boolean(activeRecipe)}
        onClose={closeRecipe}
        ariaLabel={activeContent?.name || "Recipe"}
        className="rec-sheet"
      >
        {activeRecipe && activeContent && activeParts && (
          <div key={activeRecipe.id} className="rec-sheet-inner">
            {/* Hero Header */}
            <div className="rec-sheet-head">
              <span className={`rec-sheet-orb cat-${activeRecipe.category}`}>
                <CategoryIcon category={activeRecipe.category} />
              </span>
              <div className="rec-sheet-titles">
                <h2 className="rec-sheet-name">{activeContent.name}</h2>
                <div className="rec-sheet-sub">
                  <span className="rec-vol-pill">{activeContent.volume}</span>
                  <span>·</span>
                  <span>{t.menu.ingCount(totalCore)}</span>
                </div>
              </div>
              <button
                type="button"
                className={`rec-star rec-star-lg${activeFav ? " active" : ""}${
                  burstStarId === activeRecipe.id ? " burst" : ""
                }`}
                aria-pressed={activeFav}
                aria-label={t.menu.favAria}
                onClick={(e) => toggleFav(activeRecipe.id, e)}
              >
                <StarIcon filled={activeFav} />
              </button>
            </div>

            {/* Cup Serving Pill */}
            {activeParts.cupRow && (
              <div className="rec-cup-pill">
                <span>{activeParts.cupRow.name}</span>
                <b>{activeParts.cupRow.amount}</b>
              </div>
            )}

            {/* Checkable Ingredients Card + Animated Progress Bar */}
            <div className={`rec-ing-card${allDone ? " all-done" : ""}`}>
              <div className="rec-ing-head">
                <span className="rec-ing-title">
                  {isRo ? "Ingrediente" : "Ингредиенты"}
                </span>
                <div className="rec-ing-head-right">
                  {checkedCount > 0 && (
                    <button
                      type="button"
                      className="rec-reset-pill"
                      onClick={() => {
                        buzz();
                        setCheckedMap({});
                      }}
                    >
                      {isRo ? "Resetează" : "Сбросить"}
                    </button>
                  )}
                  <span className="rec-ing-frac">
                    {checkedCount}/{totalCore}
                  </span>
                </div>
              </div>

              <div className="rec-prog-track" aria-hidden="true">
                <div
                  className="rec-prog-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <ul className="rec-check-list">
                {activeParts.core.map((ing, i) => {
                  const done = Boolean(checkedMap[ing.name]);
                  return (
                    <li
                      key={ing.name}
                      style={{ "--i": i } as React.CSSProperties}
                    >
                      <button
                        type="button"
                        className={`rec-check-row${done ? " done" : ""}`}
                        aria-pressed={done}
                        onClick={() => toggleIngredient(ing.name)}
                      >
                        <span className="rec-check-box" aria-hidden="true">
                          <svg viewBox="0 0 16 16">
                            <path d="M3.5 8.2 6.6 11.3 12.6 4.8" />
                          </svg>
                        </span>
                        <span className="rec-ing-name">{ing.name}</span>
                        <b className="rec-ing-amt">{ing.amount}</b>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Method Card */}
            <div className="rec-method-card">
              <span className="rec-how-lbl">{t.menu.methodLabel}</span>
              <p>{activeContent.how}</p>
            </div>

            {/* Bottom Navigation & Done Pill */}
            <div className="rec-sheet-foot">
              {filtered.length > 1 && activeIndex >= 0 && (
                <button
                  type="button"
                  className="rec-nav-orb"
                  aria-label={isRo ? "Anterior" : "Предыдущий"}
                  onClick={() => stepRecipe(-1)}
                >
                  ‹
                </button>
              )}
              <button
                type="button"
                className="wo-pill-cta rec-done-btn"
                onClick={() => {
                  buzz();
                  closeRecipe();
                }}
              >
                {isRo ? "Gata" : "Готово"}
              </button>
              {filtered.length > 1 && activeIndex >= 0 && (
                <button
                  type="button"
                  className="rec-nav-orb"
                  aria-label={isRo ? "Următor" : "Следующий"}
                  onClick={() => stepRecipe(1)}
                >
                  ›
                </button>
              )}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
