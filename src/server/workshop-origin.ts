import { isStaffTunnel, isTunnel } from "../contracts/origin";
import { headers } from "next/headers";
import { roomsEnabled } from "./rooms";

export async function workshopOrigin() {
  if (!roomsEnabled()) return null;
  const origin = new URL(process.env.APP_ORIGIN!);
  const host = (await headers()).get("host");
  if (isTunnel(host))
    return {
      origin: "https://" + host,
      alias: false,
      staff: isStaffTunnel(host),
    };
  if (host === origin.host)
    return { origin: origin.origin, alias: false, staff: true };
  if (host === "localhost:" + origin.port)
    return { origin: origin.origin, alias: true, staff: true };
  return null;
}
