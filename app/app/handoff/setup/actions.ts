"use server";

import { notFound, redirect } from "next/navigation";

import { db } from "@/lib/db";
import {
  addItem,
  addSection,
  addShift,
  coffeeShopExample,
  deleteSection,
  deleteShift,
  loadExample,
  moveItem,
  moveSection,
  findObjectType,
  removeItem,
  SetupError,
  setClockOutLevel,
  setItemObject,
  updateItem,
  updateSection,
  updateShift,
  type Direction
} from "@/packages/closeout-core";
import { requireCurrentCustomer } from "@/packages/identity/customers";

import { isHandoffPreviewEnabled } from "../preview";

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const setupPaths = new Set(["/handoff/setup", "/app/handoff/setup"]);

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const direction = (formData: FormData): Direction => (text(formData, "direction") === "down" ? "down" : "up");
const weekdays = (formData: FormData) => formData.getAll("weekdays").map((value) => Number(value));

// Runs one setup change for the signed-in business, then returns to the setup page with a message.
async function change(formData: FormData, saved: string, run: (customerId: string) => Promise<unknown>) {
  if (!isHandoffPreviewEnabled()) notFound();
  const requested = text(formData, "redirectTo");
  const back = setupPaths.has(requested) ? requested : "/app/handoff/setup";
  const { customer } = await requireCurrentCustomer(back);
  const anchor = text(formData, "anchor").replace(/[^a-z0-9-]/gi, "");

  let outcome: string;
  try {
    await run(customer.id);
    outcome = `saved=${saved}`;
  } catch (error) {
    if (!(error instanceof SetupError)) console.error("Handoff setup change failed", error);
    outcome = `error=${error instanceof SetupError ? encodeURIComponent(error.message) : "unexpected"}`;
  }
  redirect(`${back}?${outcome}${anchor ? `#${anchor}` : ""}`);
}

export async function loadExampleAction(formData: FormData) {
  await change(formData, "example", (customerId) => loadExample(query, customerId, coffeeShopExample));
}

export async function addShiftAction(formData: FormData) {
  await change(formData, "shift_added", (customerId) =>
    addShift(query, customerId, { name: text(formData, "name"), startsAt: text(formData, "startsAt"), endsAt: text(formData, "endsAt") }));
}

export async function updateShiftAction(formData: FormData) {
  await change(formData, "shift_saved", (customerId) =>
    updateShift(query, customerId, text(formData, "shiftId"), {
      name: text(formData, "name"), startsAt: text(formData, "startsAt"), endsAt: text(formData, "endsAt")
    }));
}

export async function deleteShiftAction(formData: FormData) {
  await change(formData, "shift_deleted", (customerId) => deleteShift(query, customerId, text(formData, "shiftId")));
}

export async function addSectionAction(formData: FormData) {
  await change(formData, "section_added", (customerId) =>
    addSection(query, customerId, text(formData, "shiftId"), { name: text(formData, "name"), opensAt: text(formData, "opensAt") }));
}

export async function updateSectionAction(formData: FormData) {
  await change(formData, "section_saved", (customerId) =>
    updateSection(query, customerId, text(formData, "sectionId"), { name: text(formData, "name"), opensAt: text(formData, "opensAt") }));
}

export async function moveSectionAction(formData: FormData) {
  await change(formData, "moved", (customerId) => moveSection(query, customerId, text(formData, "sectionId"), direction(formData)));
}

export async function deleteSectionAction(formData: FormData) {
  await change(formData, "section_deleted", (customerId) => deleteSection(query, customerId, text(formData, "sectionId")));
}

export async function addItemAction(formData: FormData) {
  await change(formData, "item_added", (customerId) =>
    addItem(query, customerId, text(formData, "sectionId"), { title: text(formData, "title"), kind: text(formData, "kind"), weekdays: weekdays(formData) }));
}

export async function updateItemAction(formData: FormData) {
  await change(formData, "item_saved", (customerId) =>
    updateItem(query, customerId, text(formData, "itemId"), { title: text(formData, "title"), kind: text(formData, "kind"), weekdays: weekdays(formData) }));
}

export async function moveItemAction(formData: FormData) {
  await change(formData, "moved", (customerId) => moveItem(query, customerId, text(formData, "itemId"), direction(formData)));
}

export async function removeItemAction(formData: FormData) {
  await change(formData, "item_removed", (customerId) => removeItem(query, customerId, text(formData, "itemId")));
}

export async function setItemObjectAction(formData: FormData) {
  const objectType = text(formData, "objectType");
  const definition = findObjectType(objectType);
  // Read only the fields the object asks for. An unticked yes/no box isn't sent, so it reads as "".
  const settings: Record<string, string> = {};
  for (const field of definition?.settingFields ?? []) settings[field.name] = text(formData, field.name);
  await change(formData, objectType ? "form_linked" : "form_unlinked", (customerId) =>
    setItemObject(query, customerId, text(formData, "itemId"), objectType || null, settings));
}

export async function setClockOutLevelAction(formData: FormData) {
  await change(formData, "clock_out_saved", (customerId) => setClockOutLevel(query, customerId, text(formData, "level")));
}
