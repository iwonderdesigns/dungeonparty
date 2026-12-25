"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
export default function Connections({
  auth,
}: {
  auth: SupabaseClient["auth"];
}) {
  const [rows, setRows] =
      useState<
        { id: string; client: string; created: string; issuer: string }[]
      >(),
    [error, setError] = useState(false);
  async function load(revoke?: string) {
    setError(false);
    try {
      const res = await fetch("/oauth/connections", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:
            "Bearer " + (await auth.getSession()).data.session?.access_token,
        },
        body: JSON.stringify({ revoke }),
      });
      if (!res.ok) throw Error();
      setRows(await res.json());
    } catch {
      setError(true);
    }
  }
  return (
    <details
      className="my-4"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>Connected agents</summary>
      {error ? (
        <p role="alert">Cannot access connections.</p>
      ) : !rows ? (
        <p>Loading…</p>
      ) : !rows.length ? (
        <p>No agents connected.</p>
      ) : (
        rows.map((row) => (
          <article key={row.id}>
            <strong>{row.client === "codex" ? "Codex" : "ChatGPT"}</strong> ·{" "}
            {new Date(row.created).toLocaleString()} · {row.issuer}{" "}
            <button onClick={() => void load(row.id)}>Revoke</button>
          </article>
        ))
      )}
    </details>
  );
}
