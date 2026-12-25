import { workshopOrigin } from "../server/workshop-origin";
import { embeddedEnabled } from "../server/embedded";
import { catalog, enabled } from "../server/local";
import { roomsEnabled, publishedCatalog } from "../server/rooms";
import Rooms from "./rooms";
import Table from "./table";
export default async function Home() {
  const workshop = await workshopOrigin();
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <header className="flex items-center justify-between gap-3">
        <strong>◆ Dungeon Party</strong>
        {workshop ? (
          <small className="eyebrow">
            <a href={workshop.origin + "/adventures"} className="underline">
              My adventures
            </a>{" "}
            {workshop.staff && (
              <>
                ·{" "}
                <a className="underline" href={workshop.origin + "/admin"}>
                  Staff
                </a>
              </>
            )}
          </small>
        ) : (
          enabled() && (
            <small className="eyebrow">
              {embeddedEnabled() ? "Practice rooms" : "Solo rehearsal"}
            </small>
          )
        )}
      </header>
      <div className="landscape" aria-hidden="true" />
      {roomsEnabled() && <Rooms catalog={await publishedCatalog()} />}
      {embeddedEnabled() ? (
        <Rooms
          practice
          catalog={catalog
            .filter((c) => c.party)
            .map(({ id, title }) => ({ id, title, minimum: 1 }))}
          solo={
            <details className="mt-6">
              <summary className="cursor-pointer">
                Solo rehearsal · Play both roles
              </summary>
              <Table catalog={catalog} />
            </details>
          }
        />
      ) : enabled() ? (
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
