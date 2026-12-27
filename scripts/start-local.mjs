import { existsSync } from "node:fs";

if (!Bun.which("supabase")) {
  console.error("Install the Supabase CLI before running dev:full.");
  process.exit(1);
}

const env = { ...process.env };
// macOS Podman can provide the Docker API without a /var/run/docker.sock link.
if (
  process.platform === "darwin" &&
  !env.DOCKER_HOST &&
  !existsSync("/var/run/docker.sock") &&
  !Bun.which("docker") &&
  Bun.which("podman")
) {
  const { $ } = Bun;
  const state = await $`podman machine inspect --format "{{.State}}"`.text();
  if (state.trim() === "stopped") await $`podman machine start`;
  const socket =
    await $`podman machine inspect --format "{{.ConnectionInfo.PodmanSocket.Path}}"`.text();
  env.DOCKER_HOST = `unix://${socket.trim()}`;
}

console.log("Starting local Supabase…");
// The CLI prints local credentials on stdout. Keep progress and errors on stderr.
const result = Bun.spawnSync(["supabase", "start"], {
  env,
  stdout: "ignore",
  stderr: "inherit",
});
process.exit(result.exitCode ?? 1);
