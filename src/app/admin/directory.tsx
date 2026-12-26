import { useState, type ReactNode } from "react";
import { Timestamp } from "../timestamp";
import { TabControl, TabPanel } from "../tab-control";
import {
  pageSizes,
  type AdventureRow,
  type CampaignRow,
  type Directory,
  type Paging,
} from "../../contracts/admin";
import "./directory.css";

export default function DirectoryTable({
  paging,
  adventures,
  campaigns,
  navigate,
  remove,
  removeCampaign,
  publishing,
}: {
  publishing?: ReactNode;
  paging: Paging;
  adventures?: AdventureRow[];
  campaigns?: CampaignRow[];
  navigate: (view: Directory, page: number, size: number) => void;
  remove: (row: AdventureRow) => void;
  removeCampaign: (row: CampaignRow) => void;
}) {
  const { view, page, size, total } = paging;
  const running = view === "campaigns";
  const [open, setOpen] = useState(false);
  const listed = running ? "Rooms" : "Adventures";
  const pages = Math.max(1, Math.ceil(total / size));
  const first = (page - 1) * size;
  const columns = running
    ? [
        "Adventure",
        "Room",
        "Status",
        "Players",
        "Version",
        "Created",
        "Last action",
        "Actions",
      ]
    : [
        "Adventure",
        "Created by",
        "Status",
        "Scenes",
        "Revision",
        "Created",
        "Updated",
        "Actions",
      ];
  return (
    <div className="directory">
      <TabControl
        group="directory"
        label="Administration"
        tabs={
          publishing
            ? ["Adventures", "Rooms", "Publishing"]
            : ["Adventures", "Rooms"]
        }
        tab={open ? "Publishing" : listed}
        onSelect={(name) => {
          setOpen(name === "Publishing");
          if (name !== "Publishing" && name !== listed)
            navigate(name === "Rooms" ? "campaigns" : "adventures", 1, size);
        }}
      />
      <TabPanel group="directory" name={listed} hidden={open}>
        <div className="directory-heading">
          <h2 id="directory-title">
            {running ? "Rooms" : "GM adventures"}{" "}
            <span>{total.toLocaleString()}</span>
          </h2>
          <label>
            Rows per page
            <select
              value={size}
              onChange={(e) => navigate(view, 1, Number(e.target.value))}
            >
              {pageSizes.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        {running && (
          <p>
            Active and paused games and open lobbies. Player counts exclude the
            GM.
          </p>
        )}
        <div
          className="directory-scroll"
          key={view + page + "-" + size}
          tabIndex={0}
          role="region"
          aria-labelledby="directory-title"
        >
          <table aria-labelledby="directory-title">
            <thead>
              <tr>
                {columns.map((label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!total && (
                <tr>
                  <td colSpan={columns.length}>
                    {running ? "No rooms." : "No saved adventures."}
                  </td>
                </tr>
              )}
              {adventures?.map((a) => (
                <tr key={a.id}>
                  <th scope="row">{a.title || "Untitled adventure"}</th>
                  <td className="creator">{a.creator}</td>
                  <td>
                    <span className={a.archived ? "quiet" : "active"}>
                      {a.archived ? "Archived" : "Active"}
                    </span>
                  </td>
                  <td>{a.scenes}</td>
                  <td>{a.revision}</td>
                  <td>
                    <Timestamp value={a.created_at} time />
                  </td>
                  <td>
                    <Timestamp value={a.updated} time />
                  </td>
                  <td>
                    <button
                      className="danger"
                      aria-label={`Delete ${a.title || "untitled adventure"} by ${a.creator}`}
                      onClick={() => remove(a)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {campaigns?.map((c) => (
                <tr key={c.roomId}>
                  <th scope="row">{c.title}</th>
                  <td>
                    <code>{c.roomId.slice(0, 8)}</code>
                  </td>
                  <td>
                    <span className={c.phase}>
                      {c.phase === "lobby"
                        ? "Open lobby"
                        : c.phase === "active"
                          ? "Active"
                          : "Paused"}
                    </span>
                  </td>
                  <td>{c.players}</td>
                  <td>{c.version}</td>
                  <td>
                    <Timestamp value={c.created_at} time />
                  </td>
                  <td>
                    {c.last_action ? (
                      <Timestamp value={c.last_action} time />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <button
                      className="danger"
                      aria-label={`Delete room ${c.roomId.slice(0, 8)}, ${c.title}`}
                      onClick={() => removeCampaign(c)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <nav aria-label="Pagination">
          <span aria-live="polite">
            {total ? first + 1 : 0}–{Math.min(first + size, total)} of{" "}
            {total.toLocaleString()}
          </span>
          <button
            disabled={page === 1}
            onClick={() => navigate(view, page - 1, size)}
          >
            Previous
          </button>
          <form
            key={view + page}
            onSubmit={(e) => {
              e.preventDefault();
              navigate(
                view,
                Number(new FormData(e.currentTarget).get("page")),
                size,
              );
            }}
          >
            <label>
              Page{" "}
              <input
                name="page"
                type="number"
                required
                min={1}
                max={pages}
                defaultValue={page}
                aria-label="Go to page"
              />{" "}
              of {pages}
            </label>
          </form>
          <button
            disabled={page === pages}
            onClick={() => navigate(view, page + 1, size)}
          >
            Next
          </button>
        </nav>
      </TabPanel>
      {publishing && (
        <TabPanel group="directory" name="Publishing" hidden={!open}>
          {publishing}
        </TabPanel>
      )}
    </div>
  );
}
