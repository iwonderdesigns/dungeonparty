"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Timestamp } from "../timestamp";
import { useConfirm } from "../dialog";
import { PendingButton, usePendingAction } from "../pending-button";
import { useState } from "react";
function Revoke({
  client,
  onRevoke,
  onError,
}: {
  client: string;
  onRevoke: () => Promise<void>;
  onError: () => void;
}) {
  const { run, busy } = usePendingAction();
  const { ask, confirmation } = useConfirm();
  return (
    <>
      {confirmation}
      <PendingButton
        className="danger"
        pending={busy ? "Revoking…" : undefined}
        onClick={() => {
          ask({
            title: "Revoke access?",
            text:
              client +
              " will no longer be able to read or edit your adventures.",
            confirm: "Revoke access",
            danger: true,
            onConfirm: () => run("revoke", onRevoke, onError),
          });
        }}
      >
        Revoke
      </PendingButton>
    </>
  );
}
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
  const [notice, setNotice] = useState("");
  async function load(revoke?: string) {
    setError(false);
    setNotice("");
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
    if (revoke) setNotice("Access revoked.");
  }
  return (
    <details
      className="my-4"
      onToggle={(e) => {
        if (e.currentTarget.open) void load().catch(() => setError(true));
      }}
    >
      <summary>Connected agents</summary>
      <span role="status">{notice}</span>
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
            <Timestamp value={row.created} time /> · {row.issuer}{" "}
            <Revoke
              client={
                (row.client === "codex" ? "Codex" : "ChatGPT") +
                " · " +
                row.issuer
              }
              onError={() => setError(true)}
              onRevoke={() => load(row.id)}
            />
          </article>
        ))
      )}
    </details>
  );
}
