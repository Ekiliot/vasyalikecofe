"use client";

import { useMemo, useState } from "react";
import { RECIPES } from "@/data/recipes";

export default function MenuTab() {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return RECIPES;
    return RECIPES.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
    );
  }, [query]);

  return (
    <>
      <h2>Сезонное меню</h2>
      <div className="search-box" style={{ marginTop: 10 }}>
        <input
          type="text"
          placeholder="Поиск рецепта или ингредиента..."
          aria-label="Поиск рецепта или ингредиента"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            type="button"
            className="search-clr"
            aria-label="Очистить поиск"
            onClick={() => setQuery("")}
          >
            ×
          </button>
        )}
      </div>

      {filtered.length > 0 ? (
        <div>
          {filtered.map((recipe) => (
            <details className="card rec" key={recipe.name}>
              <summary>
                <span className="t">{recipe.name}</span>
              </summary>
              <ul className="ing">
                {recipe.ingredients.map((ing) => (
                  <li key={ing.name}>
                    <span>{ing.name}</span>
                    <b>{ing.amount}</b>
                  </li>
                ))}
              </ul>
              <p className="how">
                <b>Способ.</b> {recipe.how}
              </p>
            </details>
          ))}
        </div>
      ) : (
        <p className="empty-msg">Ничего не найдено</p>
      )}
    </>
  );
}
