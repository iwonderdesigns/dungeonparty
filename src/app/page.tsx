import { catalog, enabled } from "../server/local";
import { roomsEnabled, publishedCatalog } from "../server/rooms";
import Rooms from "./rooms";
import Table from "./table";
export default async function Home() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <header className="flex items-center justify-between gap-3">
        <strong>◆ Dungeon Party</strong>
        {roomsEnabled() ? (
          <small>
            Practice rooms ·{" "}
            <a className="underline" href="/admin">
              Staff
            </a>
          </small>
        ) : (
          enabled() && <small>Solo rehearsal</small>
        )}
      </header>
      <div className="landscape" aria-hidden="true" />
      {roomsEnabled() && <Rooms catalog={await publishedCatalog()} />}
      {enabled() ? (
        <Table catalog={catalog} />
      ) : roomsEnabled() ? null : (
        <section>
          <h1>Gather your party</h1>
          <p>
            A cooperative tabletop adventure for remote teams. Online rooms are
            coming soon.
          </p>
        </section>
      )}
    </main>
  );
}
