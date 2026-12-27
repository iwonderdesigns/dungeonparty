"use client";
import { BackpackIcon } from "@phosphor-icons/react/dist/csr/Backpack";
import { BookOpenIcon } from "@phosphor-icons/react/dist/csr/BookOpen";
import { ListBulletsIcon } from "@phosphor-icons/react/dist/csr/ListBullets";
import { MapTrifoldIcon } from "@phosphor-icons/react/dist/csr/MapTrifold";
import { UserIcon } from "@phosphor-icons/react/dist/csr/User";
import { UsersIcon } from "@phosphor-icons/react/dist/csr/Users";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { View } from "../contracts/game";
import { CloseButton } from "./dialog";
import { DetailDialog, useDetailDialog } from "./detail-dialog";
import {
  Inventory,
  Journey,
  Roster,
  TrailTabs,
  useDiscoveries,
  type TrailTab,
  type useInspections,
} from "./field-guide";
import { LiveAtlas, useAtlasImage, type LiveMap } from "./live-atlas";
import { PlayersPanel } from "./players-panel";
import { RichText } from "./rich-text";
import { RollRequest } from "./roll-request";
import { SceneMap } from "./scene-map";
import { Outcome, Story } from "./story";
import type { Intent } from "./table";
import { ProposedMove, TurnPanel } from "./turn-panel";

/** The game screen opens once a player's party can play. */
export const playsGame = (view: View) =>
  view.role === "guest" && (!view.party || view.party.ready);

const tabIcons = {
  Story: BookOpenIcon,
  Hero: UserIcon,
  Party: UsersIcon,
  Items: BackpackIcon,
  Journey: MapTrifoldIcon,
  Log: ListBulletsIcon,
};
type Tab = keyof typeof tabIcons;

function latestResult(view: View) {
  const { place, actor, action, result } = view.history.at(-1) ?? {};
  return [view.history.length, place, actor, action, result].join("\n");
}

/** What this player has open and has already seen. It lives above the screen
 * because a rehearsal swaps the screen out while its GM view is open. */
export function usePlayerScreen(view: View) {
  const updates = view.updates?.join("\n") ?? "";
  const result = latestResult(view);
  const [seen, setSeen] = useState({
    visit: view.sceneVisit,
    // The story opens by itself on arrival, then stays as the player left it.
    tab: "Story" as Tab | undefined,
    updates,
    result,
    dismissed: "",
  });
  const next = { ...seen };
  if (view.role === "guest") {
    if (seen.visit !== view.sceneVisit) {
      next.visit = view.sceneVisit;
      next.tab = "Story";
    }
    if (next.tab === "Story") next.updates = updates;
    if (next.tab === "Log") next.result = result;
    if (
      next.visit !== seen.visit ||
      next.updates !== seen.updates ||
      next.result !== seen.result
    )
      setSeen(next);
  }
  return {
    tab: next.tab,
    open: (tab?: Tab) => setSeen({ ...next, tab }),
    storyChanged: next.updates !== updates,
    // Joining the party leaves no result to read.
    logChanged: next.result !== result && (!view.party || !!view.party.log),
    showResult: next.dismissed !== result,
    dismissResult: () => setSeen({ ...next, dismissed: result }),
  };
}

export function PlayerScreen({
  view,
  act,
  atlas,
  screen,
  inspections,
  rehearsal,
  offline = false,
  openGm,
  recovery,
  tools,
}: {
  view: View;
  act: (intent: Intent) => void;
  atlas?: LiveMap;
  screen: ReturnType<typeof usePlayerScreen>;
  inspections: ReturnType<typeof useInspections>;
  rehearsal: boolean;
  // Reading still works while the connection is down.
  offline?: boolean;
  openGm?: () => void;
  // The private return code, until the player has saved it.
  recovery?: ReactNode;
  // Leaving and refreshing, which belong to the page around the game.
  tools?: ReactNode;
}) {
  const id = useId();
  const rail = useRef<HTMLElement>(null);
  const [trail, setTrail] = useState<TrailTab>("All actions");
  const expanded = useDetailDialog("Scene map");
  const { party, sceneMap } = view;
  const tabs = (Object.keys(tabIcons) as Tab[]).filter((name) =>
    // Without a map, the story takes the middle of the screen.
    name === "Story"
      ? sceneMap
      : name === "Hero" || name === "Party"
        ? party
        : 1,
  );
  const tab = screen.tab && tabs.includes(screen.tab) ? screen.tab : undefined;
  const { notice, unread } = useDiscoveries(
    view,
    inspections,
    tab === "Log" && trail === "Discoveries",
    () => {
      setTrail("Discoveries");
      screen.open("Log");
      // The notice can be opened from inside the full map.
      rail.current?.closest(".game")?.querySelector("dialog")?.close();
      rail.current
        ?.querySelector<HTMLElement>('[data-tab="Log"]')
        ?.focus({ preventScroll: true });
    },
  );
  const markers: Partial<Record<Tab, string | false>> = {
    Story: screen.storyChanged && "Changed",
    Hero: !!recovery && "Return code not saved",
    Log: unread
      ? unread + (unread === 1 ? " new discovery" : " new discoveries")
      : screen.logChanged && "New result",
  };
  function close() {
    rail.current
      ?.querySelector<HTMLElement>('[aria-expanded="true"]')
      ?.focus({ preventScroll: true });
    screen.open(undefined);
  }
  function escape(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented || !tab) return;
    event.preventDefault();
    close();
  }
  // Position in a battle comes from its areas, not the map.
  const walk = view.terminal || party?.combat || offline ? undefined : act;
  return (
    <div className="game" data-map={!!sceneMap}>
      <div className="game-head">
        <div>
          <small className="eyebrow">{view.title}</small>
          <h1 className="scene-title" tabIndex={-1}>
            {view.location}
          </h1>
        </div>
        {view.goal && (
          <div className="game-goal">
            <small className="eyebrow">Current goal</small>
            <RichText>{view.goal}</RichText>
          </div>
        )}
        {tools && <div className="game-tools">{tools}</div>}
      </div>
      <nav
        className="game-rail"
        aria-label="Adventure tabs"
        ref={rail}
        onKeyDown={escape}
      >
        {tabs.map((name) => {
          const Icon = tabIcons[name];
          return (
            <button
              type="button"
              key={name}
              data-tab={name}
              aria-expanded={tab === name}
              aria-controls={tab === name ? id : undefined}
              onClick={() => screen.open(tab === name ? undefined : name)}
            >
              <Icon aria-hidden="true" size={24} />
              {name}
              {markers[name] && (
                <>
                  <span className="tab-marker" aria-hidden="true" />
                  <span className="sr-only"> · {markers[name]}</span>
                </>
              )}
            </button>
          );
        })}
      </nav>
      {tab && (
        <div
          className="game-panel"
          id={id}
          role="region"
          aria-labelledby={id + "-title"}
          onKeyDown={escape}
        >
          <div className="game-panel-head">
            <h2 id={id + "-title"}>{tab}</h2>
            <CloseButton label={"Close " + tab} onClick={close} />
          </div>
          <div className="game-panel-body" key={tab}>
            {tab === "Story" && (
              <>
                <Story view={view} />
                <button type="button" className="game-to-map" onClick={close}>
                  Close and see the map
                </button>
              </>
            )}
            {tab === "Hero" && (
              <>
                {recovery}
                <Roster party={party} />
              </>
            )}
            {tab === "Party" && <PlayersPanel view={view} act={act} />}
            {tab === "Items" && (
              <Inventory
                pack={view.pack}
                itemImages={view.itemImages}
                itemDescriptions={view.itemDescriptions}
              />
            )}
            {tab === "Journey" &&
              (atlas ? (
                <JourneyAtlas atlas={atlas} />
              ) : (
                <Journey route={view.route} />
              ))}
            {tab === "Log" && (
              <TrailTabs view={view} tab={trail} onSelect={setTrail} />
            )}
          </div>
        </div>
      )}
      <div className="game-stage">
        {party?.combat && <Zones party={party} zones={party.combat.zones} />}
        {sceneMap ? (
          <div
            className="game-map"
            role="region"
            aria-label="Explore the scene"
            tabIndex={-1}
          >
            <SceneMap
              key={view.sceneVisit}
              map={sceneMap}
              player
              act={walk}
              onExpand={expanded.showFrom}
            />
          </div>
        ) : (
          <div className="game-story" tabIndex={-1}>
            <Story view={view} />
          </div>
        )}
      </div>
      {party?.log && screen.showResult && (
        <div className="game-result">
          <Outcome view={view} />
          <CloseButton label="Dismiss result" onClick={screen.dismissResult} />
        </div>
      )}
      <fieldset className="game-bar" disabled={offline}>
        <Vitals party={party} />
        {view.terminal ? (
          <h2>{rehearsal ? "Rehearsal complete" : "Adventure complete"}</h2>
        ) : (
          <TurnPanel
            key={view.sceneVisit}
            view={view}
            act={act}
            rehearsal={rehearsal}
            openGm={openGm}
          >
            <RollRequest view={view} act={act} />
            {!view.rollRequest?.mine && (
              <>
                <BattleTurn view={view} act={act} />
                <ProposedMove view={view} />
              </>
            )}
          </TurnPanel>
        )}
      </fieldset>
      {notice && !expanded.visible && createPortal(notice, document.body)}
      {sceneMap && (
        <DetailDialog dialog={expanded} subtitle={view.location}>
          {notice}
          <SceneMap key={view.sceneVisit} map={sceneMap} player act={walk} />
        </DetailDialog>
      )}
    </div>
  );
}

function JourneyAtlas({ atlas }: { atlas: LiveMap }) {
  return <LiveAtlas {...atlas} image={useAtlasImage(atlas)} />;
}

/** The player's own hero. In a rehearsal, the hero who acts next. */
function Vitals({ party }: Pick<View, "party">) {
  if (!party) return null;
  // Heroes without a profile take their turn as "Hero 2".
  const acting = party.sheets.findIndex(
    (hero, i) =>
      hero && [hero.name, "Hero " + (i + 1)].includes(party.combat?.turn ?? ""),
  );
  const seat = party.seat ?? (acting < 0 ? party.lead : acting);
  const hero = party.sheets[seat];
  if (!hero) return null;
  const status = [
    !hero.hp && "Downed",
    hero.guard && "Defending",
    party.helper === seat && "Helping",
    party.lead === seat && !party.combat && "Lead",
  ].filter(Boolean);
  return (
    <div className="game-vitals">
      <strong>
        {party.seat === undefined && seat + 1 + " · "}
        {hero.name}
      </strong>
      <span>
        {[hero.hp + "/" + hero.maximum + " HP", ...status].join(" · ")}
      </span>
      <meter
        min={0}
        max={hero.maximum}
        value={hero.hp}
        aria-label="Hit points"
      />
    </div>
  );
}

function Zones({
  party,
  zones,
}: {
  party: NonNullable<View["party"]>;
  zones: string[];
}) {
  return (
    <ul className="game-zones" aria-label="Battle areas">
      {zones.map((text, i) => {
        const [name, ...foes] = text.split(" · ");
        const heroes = party.sheets.flatMap((hero, seat) =>
          hero?.position === name
            ? [seat === party.seat ? "You" : hero.name]
            : [],
        );
        const here =
          party.seat !== undefined &&
          party.sheets[party.seat]?.position === name;
        return (
          <li key={i} data-here={here}>
            <strong>{name}</strong>
            {heroes.length > 0 && <span>{heroes.join(", ")}</span>}
            {!(heroes.length && foes.join() === "clear") && (
              <small>{foes.join(" · ")}</small>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function BattleTurn({
  view: { party },
  act,
}: {
  view: View;
  act: (intent: Intent) => void;
}) {
  if (!party?.combat && !party?.challenge) return null;
  return (
    <>
      {party.challenge && <small>{party.challenge}</small>}
      {party.combat && (
        <>
          <small data-round tabIndex={-1}>
            Round {party.combat.round} · {party.combat.pulse}
          </small>
          {party.combat.choices.length > 0 && (
            <div className="game-choices">
              {party.combat.choices.map((choice) => (
                <button
                  type="button"
                  data-battle
                  key={choice.id}
                  onClick={() => act({ type: "battle", choice: choice.id })}
                >
                  {choice.label}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
