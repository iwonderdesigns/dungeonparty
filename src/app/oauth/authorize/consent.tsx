"use client";
import { useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { browserSupabase } from "../../../contracts/origin";
export default function Consent({ query }: { query: string }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const p = new URLSearchParams(query);
  const client =
    p.get("client_id") === "codex" ? "Codex on this computer" : "ChatGPT";
  return (
    <main className="work mx-auto max-w-xl p-5">
      <section>
        <small>Dungeon Party · Adventure Workshop</small>
        <h1>Connect {client}?</h1>
        <p>
          Allow {client} to read and edit all your active adventures, including
          private GM notes, create new drafts and upload or reuse artwork.
          Changes save directly.
        </p>
        <p>
          You can revoke access under My adventures → Connected agents. Sign in
          to approve a separate session for this client.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const fields = new FormData(e.currentTarget);
            try {
              const auth = createClient(
                browserSupabase(),
                process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
                {
                  auth: {
                    storageKey: "agent-consent",
                    persistSession: false,
                    autoRefreshToken: false,
                    detectSessionInUrl: false,
                  },
                },
              ).auth;
              const {
                data: { session },
              } = await auth.signInWithPassword({
                email: String(fields.get("email")),
                password: String(fields.get("password")),
              });
              if (!session) throw Error();
              const { access_token, refresh_token, expires_at } = session;
              const response = await fetch("/oauth/approve", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  query,
                  session: { access_token, refresh_token, expires_at },
                }),
              });
              if (!response.ok) throw Error();
              location.replace((await response.json()).redirect);
            } catch {
              setError(
                "Could not connect. Check your confirmed Workshop account and the server configuration.",
              );
              setBusy(false);
            }
          }}
        >
          <label>
            Email
            <input name="email" type="email" required autoComplete="username" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="gold" disabled={busy}>
            Sign in and allow
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const u = new URL(p.get("redirect_uri")!);
              u.search = new URLSearchParams({
                error: "access_denied",
                state: p.get("state")!,
                iss: location.origin,
              }).toString();
              location.replace(u.href);
            }}
          >
            Deny
          </button>
        </form>
      </section>
    </main>
  );
}
