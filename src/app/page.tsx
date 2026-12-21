import { catalog, enabled } from "../server/local";
import Table from "./table";
export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <header className="flex items-center justify-between gap-3">
        <strong>◆ Dungeon Party</strong>
        {enabled() && <small>Solo rehearsal</small>}
      </header>
      <div className="landscape" aria-hidden="true" />
      {enabled() ? (
        <Table catalog={catalog} />
      ) : (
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
