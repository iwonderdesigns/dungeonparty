"use client";
import { BackpackIcon } from "@phosphor-icons/react/dist/csr/Backpack";
import { AdventureImage, ArtworkSlot } from "./adventure-image";
import {
  LiveAtlas,
  MapArtwork,
  useAtlasImage,
  type LiveMap,
} from "./live-atlas";
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DiscoveryNotice } from "./discovery-notice";
import { TabControl, TabPanel } from "./tab-control";
import { DetailDialog, useDetailDialog } from "./detail-dialog";
import { Art } from "./map-art";
import { SceneMap } from "./scene-map";
import { TurnGuide } from "./turn-guide";
import { ItemDetails } from "./item-details";
import { RichText } from "./rich-text";
import type { Intent } from "./table";
import labels from "./item-labels.json";
import type { HeroSheet, View } from "../contracts/game";

export function Journey({
  route,
  thumbnail,
}: Pick<View, "route"> & { thumbnail?: boolean }) {
  const id = useId();
  const points = route.map((p) => [p.x * 6, p.y * 3]);
  const path = points
    .map(([x, y], i) => {
      if (!i) return "M" + x + "," + y;
      const [a, b] = points[i - 1];
      return `Q ${(a + x) / 2 + (b - y) * 0.18} ${(b + y) / 2 + (x - a) * 0.18} ${x} ${y}`;
    })
    .join(" ");
  return (
    <>
      <svg
        className="journey"
        aria-hidden={thumbnail}
        viewBox="0 0 600 300"
        role="img"
        aria-label={"Visited route ending at " + route.at(-1)?.name}
      >
        <defs>
          <pattern
            id={id + "chart"}
            width="30"
            height="30"
            patternUnits="userSpaceOnUse"
          >
            <path d="M30 0H0V30" fill="none" stroke="#857baf" opacity=".17" />
          </pattern>
          <g id={id + "fir"}>
            <path fill="#706897" d="M0 0l-7 12h4l-7 12h8v5h4v-5h8L3 12h4z" />
          </g>
          <g id={id + "ridge"}>
            <path d="M0 40L24 0l24 40" fill="#534a79" />
            <path d="M14 17L24 0l10 17-10-5z" fill="#aea2cf" />
          </g>
        </defs>
        <rect width="600" height="300" fill="#211f39" />
        <rect width="600" height="300" fill={"url(#" + id + "chart)"} />
        <path
          d="M265 -20 C360 68 150 142 278 208 S280 250 305 330"
          stroke="#305672"
          strokeWidth="19"
          fill="none"
        />
        <path
          d="M265 -20 C360 68 150 142 278 208 S280 250 305 330"
          stroke="#66a4b1"
          strokeWidth="2"
          fill="none"
        />
        {[
          [24, 28],
          [62, 19],
          [89, 38],
          [400, 213],
          [435, 197],
          [468, 220],
        ].map(([x, y]) => (
          <use key={x} href={"#" + id + "ridge"} x={x} y={y} />
        ))}
        {[
          [160, 162],
          [174, 179],
          [190, 149],
          [205, 168],
          [392, 122],
          [410, 140],
          [420, 108],
          [445, 122],
          [542, 176],
          [559, 187],
          [342, 247],
          [365, 240],
          [33, 220],
          [50, 236],
        ].map(([x, y]) => (
          <use key={x} href={"#" + id + "fir"} x={x} y={y} />
        ))}
        <path d={path} stroke="#141323" strokeWidth="9" fill="none" />
        <path
          d={path}
          stroke="#ffcf79"
          strokeWidth="4"
          strokeDasharray="8 5"
          fill="none"
        />
        {points.map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            {i === points.length - 1 && (
              <circle r="24" fill="none" stroke="#8ee3cc" strokeWidth="3" />
            )}
            <circle
              r="17"
              fill={i === points.length - 1 ? "#8ee3cc" : "#ffcf79"}
              stroke="#17152a"
              strokeWidth="3"
            />
            <text
              y="6"
              textAnchor="middle"
              fontWeight="800"
              fill="#17152a"
              fontSize="18"
            >
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      {!thumbnail && (
        <>
          <ol className="stops">
            {route.map((p, i) => (
              <li
                key={i}
                aria-current={i === route.length - 1 ? "location" : undefined}
              >
                <b>{i + 1}</b>
                {p.name}
                {i === route.length - 1 && <strong> · Here</strong>}
              </li>
            ))}
          </ol>
          <p className="text-sm">
            Only places you’ve reached are marked. The route is schematic.
          </p>
        </>
      )}
    </>
  );
}
export function Sheet({
  hero,
  index,
  party,
}: {
  hero: HeroSheet;
  index: number;
  party: NonNullable<View["party"]>;
}) {
  return (
    <article className="sheet">
      <small className="eyebrow">
        Hero {index + 1}
        {party.seat === index ? " · You" : ""}
        {party.lead === index ? " · Lead" : ""}
      </small>
      <h3>{hero.name}</h3>
      {hero.detail && <p className="hero-detail">{hero.detail}</p>}
      <div className="vitals">
        <b>
          {hero.hp} / {hero.maximum} HP
        </b>{" "}
        <span>Armor class {hero.ac}</span>
      </div>
      <meter
        min={0}
        max={hero.maximum}
        value={hero.hp}
        aria-label="Hit points"
      />
      <dl>
        {Object.entries(hero.stats).map(([stat, v]) => (
          <div key={stat}>
            <dt>{stat.toUpperCase()}</dt>
            <dd>
              {v >= 0 ? "+" : ""}
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <small className="eyebrow">Training · +2</small>
      <p>
        {hero.trained
          .map((t) => t.replace(/([a-z])([A-Z])/g, "$1 $2"))
          .join(" · ")}
      </p>
      <small className="eyebrow">Primary action</small>
      <p>
        <strong>{hero.attack}</strong> · {hero.range}
        <br />
        {hero.damage} damage
      </p>
      <small className="eyebrow">Supplies and status</small>
      <p>
        {hero.potion ? "One potion · restores up to 5 HP" : "Potion used"}
        {hero.position && " · " + hero.position}
        {hero.guard && " · Defending"}
        {!hero.hp && " · Downed"}
      </p>
    </article>
  );
}
const itemNames = new Map(Object.entries(labels));
export function Inventory({
  found = false,
  pack,
  itemImages,
  itemDescriptions,
}: Pick<View, "pack" | "itemImages" | "itemDescriptions"> & {
  found?: boolean;
}) {
  const heading = found
    ? pack.length === 1
      ? "Item found"
      : "Items found"
    : "Party inventory";
  const hasArt = pack.some((id) => itemImages?.[id]);
  return (
    <div
      className="inventory"
      role="region"
      aria-label={heading}
      aria-live="polite"
    >
      <small className="eyebrow">
        <BackpackIcon aria-hidden="true" size={20} />
        {heading}
      </small>
      {pack.length ? (
        <ul>
          {pack.map((item) => {
            const description = itemDescriptions?.[item];
            const label = (
              <>
                {itemImages?.[item] ? (
                  <AdventureImage
                    asset={itemImages[item]}
                    alt=""
                    className="item-art"
                  />
                ) : hasArt ? (
                  <ArtworkSlot className="item-art" failed />
                ) : null}
                {itemNames.get(item) ??
                  item
                    .replace(/([a-z])([A-Z])/g, "$1 $2")
                    .replace(/[-_]/g, " ")}
              </>
            );
            return (
              <li key={item}>
                {description ? (
                  <details open={found}>
                    <summary>{label}</summary>
                    <ItemDetails {...description} />
                  </details>
                ) : (
                  label
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="text-sm text-(--muted)">Empty</div>
      )}
    </div>
  );
}
export function Roster({ party }: Pick<View, "party">) {
  const [selected, select] = useState(party?.seat ?? 0);
  const index = party?.sheets[selected]
    ? selected
    : (party?.sheets.findIndex(Boolean) ?? -1);
  const hero = party?.sheets[index];
  return (
    <>
      {party && hero ? (
        <>
          <div className="flex flex-wrap gap-x-2">
            {party.sheets.map(
              (h, i) =>
                h && (
                  <button
                    key={i}
                    aria-pressed={index === i}
                    onClick={() => select(i)}
                  >
                    {i + 1} · {h.name}
                  </button>
                ),
            )}
          </div>
          <Sheet hero={hero} index={index} party={party} />
        </>
      ) : (
        <p>
          {party
            ? "Choose a hero in the player view to open their sheet here."
            : "This short adventure has no individual character sheets."}
        </p>
      )}
    </>
  );
}
const trailTabs = ["All actions", "Discoveries"] as const;
export type TrailTab = (typeof trailTabs)[number];

/** Which inspections this screen has read or dismissed. */
export function useInspections(view: Pick<View, "observedSeq">) {
  const [dismissed, dismiss] = useState<string>();
  const [readThrough, markRead] = useState(view.observedSeq);
  return { dismissed, dismiss, readThrough, markRead };
}

export function useDiscoveries(
  view: Pick<View, "history" | "observedSeq">,
  {
    dismissed,
    dismiss,
    readThrough,
    markRead,
  }: ReturnType<typeof useInspections>,
  reading: boolean,
  showDiscoveries: (trigger: HTMLButtonElement | null) => void,
) {
  const discoveryButton = useRef<HTMLButtonElement>(null);
  const discoveries = view.history.flatMap((e) =>
    e.inspection ? [e.inspection] : [],
  );
  const latestInspection = discoveries.at(-1);
  const unread = discoveries.filter(
    (e) => BigInt(e.seq) >= BigInt(readThrough),
  ).length;
  if (reading && unread) markRead(view.observedSeq);
  const notice =
    unread > 0 &&
    latestInspection &&
    latestInspection.seq !== dismissed &&
    !reading ? (
      <DiscoveryNotice
        key={latestInspection.seq}
        inspection={latestInspection}
        open={() => showDiscoveries(discoveryButton.current)}
        dismiss={() => dismiss(latestInspection.seq)}
      />
    ) : null;
  const button = latestInspection && (
    <button
      ref={discoveryButton}
      aria-haspopup="dialog"
      onClick={(event) => showDiscoveries(event.currentTarget)}
    >
      Discoveries {unread > 0 && <span>{unread} new</span>}
    </button>
  );
  return { button, notice, unread };
}

/** The action trail, with a tab for discoveries once there are any. */
export function TrailTabs({
  view,
  tab,
  onSelect,
}: {
  view: View;
  tab: TrailTab;
  onSelect: (tab: TrailTab) => void;
}) {
  const group = useId();
  if (!view.history.some((event) => event.inspection))
    return <Trail view={view} />;
  return (
    <>
      <TabControl
        group={group}
        tabs={trailTabs}
        label="Party history"
        tab={tab}
        onSelect={onSelect}
      />
      {trailTabs.map((name) => (
        <TabPanel key={name} group={group} name={name} hidden={tab !== name}>
          {tab === name && (
            <Trail view={view} discoveries={name === "Discoveries"} />
          )}
        </TabPanel>
      ))}
    </>
  );
}

export function Trail({
  view,
  discoveries = false,
}: {
  view: Pick<View, "history" | "pending" | "earlierOmitted">;
  discoveries?: boolean;
}) {
  const entries = discoveries
    ? view.history.filter((e) => e.inspection)
    : view.history;
  return (
    <>
      {!discoveries && view.pending && (
        <p>Awaiting a decision · {view.pending.label}</p>
      )}
      {!view.history.length && (
        <p>Decisions and results will appear here as you play.</p>
      )}
      <ol className="trail">
        {[...entries].reverse().map((event, i) => (
          <li key={entries.length - i} data-passed={event.inspection?.passed}>
            <small className="eyebrow">
              {event.place} · {event.actor}
            </small>
            {discoveries && event.inspection ? (
              <>
                <strong>
                  {event.inspection.followUp
                    ? event.action
                    : event.inspection.object}
                </strong>
                <small>
                  {event.inspection.followUp
                    ? event.inspection.passed
                      ? "Follow-up"
                      : "Follow-up failed"
                    : event.inspection.passed
                      ? "Discovered"
                      : "Inspection failed"}{" "}
                  ·{" "}
                  {event.inspection.followUp
                    ? event.inspection.object
                    : event.action}
                </small>
                <RichText>
                  {event.inspection.narration ||
                    event.rolls?.find((r) => r.kind === "check")?.text ||
                    event.result}
                </RichText>
                {event.inspection.unlocked.map((label, index) => (
                  <p key={index}>
                    <b>Unlocked</b> · {label}
                  </p>
                ))}
              </>
            ) : (
              <>
                <strong>{event.action}</strong>
                <RichText>{event.result}</RichText>
              </>
            )}
            {(event.successImage || event.failureImage) && (
              <AdventureImage
                asset={event.successImage ?? event.failureImage!}
                alt={
                  (event.successImage ? "Success · " : "Failure · ") +
                  event.action
                }
                className="action-art"
              />
            )}
          </li>
        ))}
      </ol>
      {view.earlierOmitted && <p>Showing the latest 256 events.</p>}
    </>
  );
}
/** The GM’s reference tools. Players have tabs on their game screen. */
export function FieldGuide({
  inspections,
  atlas,
  view,
  act,
  children,
}: {
  inspections?: ReturnType<typeof useInspections>;
  atlas?: LiveMap;
  children?: React.ReactNode;
  view: View;
  act: (intent: Intent) => void;
}) {
  const localInspections = useInspections(view);
  const sceneMap = useDetailDialog("Scene map");
  const image = useAtlasImage(atlas);
  const journey = useDetailDialog("Journey");
  const characters = useDetailDialog("Characters");
  const actions = useDetailDialog("Action trail");
  const [tab, setTab] = useState<TrailTab>("All actions");
  const { notice, button } = useDiscoveries(
    view,
    inspections ?? localInspections,
    actions.visible && tab === "Discoveries",
    (trigger) => {
      setTab("Discoveries");
      actions.showFrom(trigger);
    },
  );
  const gmStatus =
    view.party &&
    (view.party.seat !== undefined ||
      (view.party.ready &&
        !view.terminal &&
        !view.party.combat &&
        !view.pending &&
        !view.leadMoves?.length &&
        !view.actions.length &&
        !view.exits.length));
  const latest = view.history.at(-1);
  return (
    <div className="guide">
      <nav
        className="reference-tools gm-guide"
        tabIndex={-1}
        aria-label="Adventure tools"
      >
        <div className="guide-block guide-gm">
          {children || <small className="eyebrow">GM</small>}
          {view.party?.sheets[view.party.lead] && (
            <p>
              Party lead · <strong>{view.party.leadName}</strong>
            </p>
          )}
          <button aria-haspopup="dialog" onClick={characters.show}>
            Characters <span aria-hidden="true">›</span>
          </button>
        </div>
        {(view.goal || gmStatus) && (
          <div
            className="guide-block guide-goal"
            role="region"
            aria-label="Current Goal"
          >
            <small className="eyebrow">Current Goal</small>
            {view.goal && <RichText>{view.goal}</RichText>}
            {gmStatus && <TurnGuide view={view} />}
          </div>
        )}
        <div
          className="guide-block guide-location"
          role="region"
          aria-label="Party Location"
        >
          <small className="eyebrow">Party Location</small>
          <strong>{view.location}</strong>
          {view.sceneMap && (
            <button
              className="mini-map"
              aria-label="Scene map"
              aria-haspopup="dialog"
              onClick={sceneMap.show}
            >
              <svg
                viewBox={`0 0 ${view.sceneMap.width * 16} ${view.sceneMap.height * 16}`}
                shapeRendering="crispEdges"
              >
                <Art
                  map={view.sceneMap}
                  showLocks
                  hoverLabels
                  grid
                  coords={false}
                />
              </svg>
            </button>
          )}
        </div>
        <div
          className="guide-block guide-journey"
          role="region"
          aria-label="Journey Map"
        >
          <small className="eyebrow">Journey Map</small>
          <button
            className="journey-preview"
            aria-label="Journey"
            aria-haspopup="dialog"
            onClick={journey.show}
          >
            {atlas ? (
              image.url ? (
                <svg
                  className="journey"
                  viewBox={`0 0 ${atlas.map.width} ${atlas.map.height}`}
                >
                  <MapArtwork map={atlas.map} url={image.url} thumbnail />
                </svg>
              ) : image.loading ? (
                "Loading map…"
              ) : (
                "Open to retry map"
              )
            ) : (
              <Journey route={view.route} thumbnail />
            )}
          </button>
        </div>
        <div
          className="guide-block guide-actions"
          role="region"
          aria-label="Party Actions"
        >
          <small className="eyebrow">Party Actions</small>
          {latest && (
            <p>
              <strong>{latest.actor}</strong> · {latest.action}
            </p>
          )}
          {button}
          <button
            data-trail
            aria-haspopup="dialog"
            onClick={(event) => {
              setTab("All actions");
              actions.show(event);
            }}
          >
            Action trail <span aria-hidden="true">{view.history.length}</span>
          </button>
        </div>
        <Inventory
          pack={view.pack}
          itemImages={view.itemImages}
          itemDescriptions={view.itemDescriptions}
        />
      </nav>
      {notice && !sceneMap.visible && createPortal(notice, document.body)}
      {view.sceneMap && (
        <DetailDialog dialog={sceneMap} subtitle={view.location}>
          {notice}
          <SceneMap
            key={view.sceneVisit}
            map={view.sceneMap}
            act={!view.terminal ? act : undefined}
          />
        </DetailDialog>
      )}
      <DetailDialog dialog={journey} subtitle={view.location}>
        {atlas ? (
          <LiveAtlas {...atlas} image={image} />
        ) : (
          <Journey route={view.route} />
        )}
      </DetailDialog>
      <DetailDialog dialog={characters}>
        <Roster party={view.party} />
      </DetailDialog>
      <DetailDialog dialog={actions}>
        <TrailTabs view={view} tab={tab} onSelect={setTab} />
      </DetailDialog>
    </div>
  );
}
