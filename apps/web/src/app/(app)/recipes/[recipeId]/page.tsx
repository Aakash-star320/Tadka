"use client";

import { useParams } from "next/navigation";
import { RealRecipeReview } from "./real-recipe-review";

export default function RecipePage() {
  const recipeId = useParams<{ recipeId: string }>()?.recipeId;
  if (!recipeId) return <section className="session-check"><p role="status">Loading recipe…</p></section>;
  return <RealRecipeReview recipeId={recipeId} />;
}
