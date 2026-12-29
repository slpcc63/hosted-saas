import { registerCount } from "./register-count.ts";
import type { ItemObjectType } from "./types.ts";

export * from "./types.ts";
export * from "./register-count.ts";

// Every object type Handoff knows. Adding a new kind = write it like register-count.ts, list it
// here, and add its screen in the app (app/app/handoff/objects).
export const objectTypes: readonly ItemObjectType<any, any, any>[] = [registerCount];

export function findObjectType(type: string | null | undefined): ItemObjectType<any, any, any> | null {
  return objectTypes.find((candidate) => candidate.type === type) ?? null;
}
