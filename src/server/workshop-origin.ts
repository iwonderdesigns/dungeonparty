import { isTunnel } from "../contracts/origin";
import { headers } from "next/headers";
import { roomsEnabled } from "./rooms";

export async function workshopOrigin() {
  if (!roomsEnabled()) return null;
  const origin = new URL(process.env.APP_ORIGIN!);
  const host = (await headers()).get("host");
  if (isTunnel(host))
    return { origin: "https://" + host, alias: false, tunnel: true };
  if (host === origin.host) return { origin: origin.origin, alias: false };
  if (host === "localhost:" + origin.port)
    return { origin: origin.origin, alias: true };
  return null;
}
