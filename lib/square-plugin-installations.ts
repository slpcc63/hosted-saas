import "server-only";

import { db } from "@/lib/db";
import {
  squareConnectedProductSlugs,
  type SquareConnectedProductSlug
} from "@/lib/extension-registry";

// Products that connect to Square, from the extension registry.
export const squarePluginIds = squareConnectedProductSlugs;

export type SquarePluginId = SquareConnectedProductSlug;

export type SquarePluginInstallation = {
  config: Record<string, unknown>;
  customerId: string;
  id: string;
  installedAt: Date;
  pluginId: SquarePluginId;
  updatedAt: Date;
};

function isSquarePluginId(value: string): value is SquarePluginId {
  return squarePluginIds.includes(value as SquarePluginId);
}

function parseConfig(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function mapSquarePluginInstallation(
  row: Record<string, unknown>
): SquarePluginInstallation {
  const pluginId = String(row.plugin_id);

  if (!isSquarePluginId(pluginId)) {
    throw new Error(`Unknown Square plugin installation: ${pluginId}`);
  }

  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    pluginId,
    config: parseConfig(row.config),
    installedAt: new Date(String(row.installed_at)),
    updatedAt: new Date(String(row.updated_at))
  };
}

export async function getSquarePluginInstallationsByCustomerId(customerId: string) {

  const result = await db.query(
    `select id, customer_id, plugin_id, config, installed_at, updated_at
     from public.square_plugin_installations
     where customer_id = $1
     order by installed_at asc`,
    [customerId]
  );

  return result.rows.map((row) => mapSquarePluginInstallation(row));
}

export async function getSquarePluginInstallation(input: {
  customerId: string;
  pluginId: SquarePluginId;
}) {

  const result = await db.query(
    `select id, customer_id, plugin_id, config, installed_at, updated_at
     from public.square_plugin_installations
     where customer_id = $1 and plugin_id = $2
     limit 1`,
    [input.customerId, input.pluginId]
  );

  if (!result.rows[0]) {
    return null;
  }

  return mapSquarePluginInstallation(result.rows[0]);
}

export async function upsertSquarePluginInstallation(input: {
  config: Record<string, unknown>;
  customerId: string;
  pluginId: SquarePluginId;
}) {

  const result = await db.query(
    `insert into public.square_plugin_installations (
      customer_id,
      plugin_id,
      config
    ) values ($1, $2, $3::jsonb)
    on conflict (customer_id, plugin_id) where customer_id is not null
    do update set
      config = excluded.config,
      updated_at = now()
    returning id, customer_id, plugin_id, config, installed_at, updated_at`,
    [input.customerId, input.pluginId, JSON.stringify(input.config)]
  );

  return mapSquarePluginInstallation(result.rows[0]);
}

export async function removeSquarePluginInstallation(input: {
  customerId: string;
  pluginId: SquarePluginId;
}) {

  const result = await db.query(
    `delete from public.square_plugin_installations
     where customer_id = $1 and plugin_id = $2
     returning id, customer_id, plugin_id, config, installed_at, updated_at`,
    [input.customerId, input.pluginId]
  );

  if (!result.rows[0]) {
    return null;
  }

  return mapSquarePluginInstallation(result.rows[0]);
}

export async function removeAllSquarePluginInstallations(customerId: string) {

  await db.query(
    `delete from public.square_plugin_installations
     where customer_id = $1`,
    [customerId]
  );
}
