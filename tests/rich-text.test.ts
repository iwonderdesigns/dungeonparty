import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import Editor from "../src/app/adventures/editor";
import { RichText } from "../src/app/rich-text";
import { Scene } from "../src/app/table";
import { createDraft, narration } from "../src/contracts/adventure";
import { initial, project } from "../src/engine/game";
import { compile } from "../src/server/compile";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

it("keeps the Markdown source editable and renders the Workshop player preview", () => {
  const draft = createDraft(true);
  draft.intro = "The **inn** is quiet.\n*Too quiet.*\n\nA candle flickers.";
  draft.background = "A **hidden passage**";
  const html = renderToStaticMarkup(
    createElement(Editor, {
      draft,
      revision: 1,
      background: vi.fn(),
      id: "preview",
      api: async () => {
        throw Error("unexpected save");
      },
      copy: async () => {},
      reload: async () => {},
    }),
  );
  expect(html).toContain(draft.intro);
  const preview = html.slice(html.indexOf("Copy preview"));
  expect(preview).toContain("<strong>inn</strong>");
  expect(preview).toMatch(/<br\s*\/>\s*<em>Too quiet\.<\/em>/);
  expect(preview).toContain("<p>A candle flickers.</p>");
  expect(preview).not.toContain("hidden passage");
});

it("preserves Markdown blocks across the opening scene and respects player visibility", () => {
  const d = createDraft(true);
  const first = d.scenes[0];
  d.intro = "## At the inn\n\n> Come inside.";
  first.read = "You see **two** things.\n\n- A lamp\n- A *key*";
  first.goal = "Find the **keeper**";
  first.secret = "The **secret door** is locked.";
  const pkg = compile(d, crypto.randomUUID(), 1);
  expect(pkg.scenes[0].read).toBe(narration(d, first));
  expect(pkg.scenes[1].read).toBe(d.scenes[1].read);
  const render = (role: "guest" | "dm") =>
    renderToStaticMarkup(
      createElement(Scene, {
        view: project(pkg, initial(pkg), role, 0),
        act: () => {},
      }),
    );
  const player = render("guest");
  expect(player).toContain("<h2>At the inn</h2>");
  expect(player).toMatch(/<\/blockquote>\s*<p>You see <strong>two<\/strong>/);
  expect(player).toContain("<li>A <em>key</em></li>");
  expect(player).toContain("Find the <strong>keeper</strong>");
  expect(player).not.toContain("secret door");
  expect(render("dm")).toContain("<strong>secret door</strong>");
});

it("does not interpret authored HTML, load images or create unsafe links", () => {
  const html = renderToStaticMarkup(
    createElement(
      RichText,
      null,
      "<script>alert(1)</script>\n\n![map](https://example.org/map.png) [bad](javascript:alert) [guide](https://example.org/guide)",
    ),
  );
  expect(html).not.toMatch(/<script|<img|map\.png|javascript:/i);
  expect(html).toContain("bad");
  expect(html).toContain('href="https://example.org/guide"');
  expect(html).toContain('rel="noopener noreferrer"');
});
