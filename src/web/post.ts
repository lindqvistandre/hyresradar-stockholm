import { MAX_MESSAGE, pack, RELAY_HOST, type RelayMessage, topicOf } from "../shared/relay.ts";

/** Lägger ett krypterat meddelande i brevlådan. */
export async function post(message: RelayMessage, secret: string): Promise<void> {
  const body = await pack(message, secret);
  if (body.length > MAX_MESSAGE) throw new Error("För långt");
  const response = await fetch(`${RELAY_HOST}/${await topicOf(secret)}`, { method: "POST", body });
  if (!response.ok) throw new Error(String(response.status));
}
