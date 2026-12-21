"use client";
import { useRef, useState } from "react";
import labels from "./item-labels.json";
import type { HeroSheet, View } from "../contracts/game";

const tabs = ["Map", "Characters", "Action trail"] as const;
type Tab = (typeof tabs)[number];

function Journey({ route }: Pick<View, "route">) {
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
        viewBox="0 0 600 300"
        role="img"
        aria-label={"Visited route ending at " + route.at(-1)?.name}
      >
        <defs>
          <pattern
            id="chart"
            width="30"
            height="30"
            patternUnits="userSpaceOnUse"
          >
            <path d="M30 0H0V30" fill="none" stroke="#857baf" opacity=".17" />
          </pattern>
          <g id="fir">
            <path fill="#706897" d="M0 0l-7 12h4l-7 12h8v5h4v-5h8L3 12h4z" />
          </g>
          <g id="ridge">
            <path d="M0 40L24 0l24 40" fill="#534a79" />
            <path d="M14 17L24 0l10 17-10-5z" fill="#aea2cf" />
          </g>
        </defs>
        <rect width="600" height="300" fill="#211f39" />
        <rect width="600" height="300" fill="url(#chart)" />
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
          <use key={x} href="#ridge" x={x} y={y} />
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
          <use key={x} href="#fir" x={x} y={y} />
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
      <small>
        Hero {index + 1}
        {party.seat === index ? " · You" : ""}
        {party.lead === index ? " · Lead" : ""}
      </small>
      <h3>{hero.name}</h3>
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
      <small>Training · +2</small>
      <p>
        {hero.trained
          .map((t) => t.replace(/([a-z])([A-Z])/g, "$1 $2"))
          .join(" · ")}
      </p>
      <small>Primary action</small>
      <p>
        <strong>{hero.attack}</strong> · {hero.range}
        <br />
        {hero.damage} damage
      </p>
      <small>Supplies and status</small>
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
function Inventory({ pack }: Pick<View, "pack">) {
  return (
    <div
      className="inventory"
      role="region"
      aria-label="Party inventory"
      aria-live="polite"
    >
      <small>
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        >
          <path d="M9 6V3h6v3M4 20V10l4-4h8l4 4v10H4zM8 20v-7h8v7M10 16h4" />
        </svg>
        Party inventory
      </small>
      {pack.length ? (
        <ul>
          {pack.map((item) => (
            <li key={item}>
              {itemNames.get(item) ??
                item.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ")}
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-[#cfcadd]">Empty</div>
      )}
    </div>
  );
}
function Roster({ party }: Pick<View, "party">) {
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
            ? "Choose a hero in the guest view to open their sheet here."
            : "This short adventure has no individual character sheets."}
        </p>
      )}
    </>
  );
}
function Trail({ view }: { view: View }) {
  return (
    <>
      {view.pending && <p>Awaiting a decision · {view.pending.label}</p>}
      {!view.history.length && (
        <p>Decisions and results will appear here as you play.</p>
      )}
      <ol className="trail">
        {[...view.history].reverse().map((event, i) => (
          <li key={view.history.length - i}>
            <small>
              {event.place} · {event.actor}
            </small>
            <strong>{event.action}</strong>
            <p>{event.result}</p>
          </li>
        ))}
      </ol>
      {view.earlierOmitted && <p>Showing the latest 256 events.</p>}
    </>
  );
}
export function FieldGuide({ view }: { view: View }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>("Map");
  function open(name: Tab) {
    setTab(name);
    dialog.current?.showModal();
  }
  return (
    <div className="guide">
      <nav className="reference-tools" aria-label="Adventure tools">
        <small>Field guide</small>
        {tabs.map((name) => (
          <button
            data-trail={name === "Action trail" ? true : undefined}
            key={name}
            aria-haspopup="dialog"
            onClick={() => open(name)}
          >
            {name}
            {name === "Action trail" && view.history.length > 0 && (
              <span> {view.history.length}</span>
            )}
          </button>
        ))}
        <Inventory pack={view.pack} />
      </nav>
      <dialog
        ref={dialog}
        aria-label="Adventure guide"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="guide-body">
          <div className="flex justify-between items-center">
            <small>{view.location}</small>
            <button onClick={() => dialog.current?.close()}>Close</button>
          </div>
          <nav aria-label="Guide sections">
            {tabs.map((name) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => setTab(name)}
              >
                {name}
              </button>
            ))}
          </nav>
          <div className="guide-page" key={tab}>
            {tab === "Map" ? (
              <Journey route={view.route} />
            ) : tab === "Characters" ? (
              <Roster party={view.party} />
            ) : (
              <Trail view={view} />
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
}
