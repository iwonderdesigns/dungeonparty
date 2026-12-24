// Only direct HTTPS subdomains, with the original Host preserved by the tunnel.
export function isTunnel(host: string | null) {
  return (
    !!host && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.karim\.cloud$/.test(host)
  );
}
export function isStaffTunnel(host: string | null) {
  return host === "macmini.karim.cloud";
}
export function tunnelBrowser() {
  return (
    typeof window !== "undefined" &&
    location.protocol === "https:" &&
    isTunnel(location.host)
  );
}
export function browserSupabase() {
  return tunnelBrowser()
    ? location.origin + "/api/tunnel"
    : process.env.NEXT_PUBLIC_SUPABASE_URL!;
}
