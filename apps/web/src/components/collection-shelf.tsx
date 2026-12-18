"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { ApiSuccess, CollectionDetail } from "@tadka/contracts";
import { createApiClient } from "../lib/api";
import { getAccessToken } from "../lib/cognito";
import { Icon } from "./icon";

const api = createApiClient(getAccessToken);

export function CollectionShelf() {
  const [collections, setCollections] = useState<CollectionDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const all: CollectionDetail[] = [];
        for (let page = 1; ; page++) {
          const response = await api<ApiSuccess<CollectionDetail[]>>(`/collections?page=${page}&pageSize=50`);
          all.push(...response.data);
          if (!response.meta || all.length >= response.meta.total || !response.data.length) break;
        }
        if (active) setCollections(all);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load collections.");
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, []);

  return <section className="collection-shelf" aria-labelledby="home-collections-title">
    <div className="section-heading"><h2 id="home-collections-title">Your Collections</h2><Link href="/cookbook">View all <Icon name="arrow" size={15} /></Link></div>
    {loading ? <p role="status">Loading collections…</p> : error ? <p role="alert">{error}</p> : collections.length === 0 ? <p>Your collections will appear here.</p> : <div className="collection-row">
      {collections.map((collection) => <Link href="/cookbook" className="collection-card" key={collection.id}>
        <img src="/images/collection-placeholder.svg" alt="" loading="lazy" decoding="async" />
        <h3>{collection.name}</h3>
        <p>{collection.description ?? "Recipe collection"}</p>
      </Link>)}
    </div>}
  </section>;
}
