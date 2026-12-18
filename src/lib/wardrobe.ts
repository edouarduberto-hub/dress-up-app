import type { SQLiteDatabase } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import { fromLegacy } from './tags';

export type Garment = {
  id: string;
  name: string;
  category: string;
  color: string;
  seasons: string[];
  occasions: string[];
  /** Nom du fichier photo dans le dossier documents de l'app. */
  photo: string;
  createdAt: number;
};

type GarmentRow = Omit<Garment, 'seasons' | 'occasions'> & { seasons: string; occasions: string };

const SCHEMA_VERSION = 3;

export async function migrate(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version >= SCHEMA_VERSION) return;
  if (version === 0) {
    await db.execAsync(`
      PRAGMA journal_mode = 'wal';
      CREATE TABLE IF NOT EXISTS garments (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        color TEXT NOT NULL,
        seasons TEXT NOT NULL,
        occasions TEXT NOT NULL,
        photo TEXT NOT NULL,
        createdAt INTEGER NOT NULL
      );
    `);
  }
  if (version < 2) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS outfits (
        id TEXT PRIMARY KEY NOT NULL,
        data TEXT NOT NULL,
        createdAt INTEGER NOT NULL
      );
    `);
  }
  if (version < 3) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data TEXT NOT NULL
      );
    `);
    await migrateTagsToKeys(db);
  }
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

/** Version 3: tags were stored as French words; they become language-neutral keys. */
async function migrateTagsToKeys(db: SQLiteDatabase) {
  const garments = await db.getAllAsync<GarmentRow>('SELECT * FROM garments');
  for (const g of garments) {
    await db.runAsync('UPDATE garments SET category = ?, color = ?, seasons = ?, occasions = ? WHERE id = ?', [
      fromLegacy(g.category),
      fromLegacy(g.color),
      JSON.stringify((JSON.parse(g.seasons) as string[]).map(fromLegacy)),
      JSON.stringify((JSON.parse(g.occasions) as string[]).map(fromLegacy)),
      g.id,
    ]);
  }
  const profile = await db.getFirstAsync<{ data: string }>('SELECT data FROM profile WHERE id = 1');
  if (profile) {
    const p = JSON.parse(profile.data);
    if (p.silhouette) p.silhouette = fromLegacy(p.silhouette);
    if (p.morphology) p.morphology = fromLegacy(p.morphology);
    if (Array.isArray(p.styles)) p.styles = p.styles.map(fromLegacy);
    await db.runAsync('UPDATE profile SET data = ? WHERE id = 1', [JSON.stringify(p)]);
  }
  const outfits = await db.getAllAsync<{ id: string; data: string }>('SELECT id, data FROM outfits');
  for (const o of outfits) {
    const data = JSON.parse(o.data);
    if (data.request?.event) data.request.event = fromLegacy(data.request.event);
    await db.runAsync('UPDATE outfits SET data = ? WHERE id = ?', [JSON.stringify(data), o.id]);
  }
}

function fromRow(r: GarmentRow): Garment {
  return { ...r, seasons: JSON.parse(r.seasons), occasions: JSON.parse(r.occasions) };
}

export async function listGarments(db: SQLiteDatabase, category?: string): Promise<Garment[]> {
  const rows = category
    ? await db.getAllAsync<GarmentRow>('SELECT * FROM garments WHERE category = ? ORDER BY createdAt DESC', [category])
    : await db.getAllAsync<GarmentRow>('SELECT * FROM garments ORDER BY createdAt DESC');
  return rows.map(fromRow);
}

export async function countGarments(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM garments');
  return row?.n ?? 0;
}

/** Copie la photo choisie dans l'app (le fichier temporaire du sélecteur peut disparaître). */
export async function savePhoto(tempUri: string, id: string): Promise<string> {
  const name = `garment-${id}.jpg`;
  const destination = new File(Paths.document, name);
  await new File(tempUri).copy(destination, { overwrite: true });
  return name;
}

/** Keeps the full-length photo used for the try-on, replacing the previous one. */
export async function saveBodyPhoto(tempUri: string, previous: string): Promise<string> {
  const name = `body-${Date.now().toString(36)}.jpg`;
  await new File(tempUri).copy(new File(Paths.document, name), { overwrite: true });
  if (previous) {
    const old = new File(Paths.document, previous);
    if (old.exists) old.delete();
  }
  return name;
}

export function photoUri(photo: string): string {
  return new File(Paths.document, photo).uri;
}

export async function addGarment(db: SQLiteDatabase, g: Garment) {
  await db.runAsync(
    'INSERT INTO garments (id, name, category, color, seasons, occasions, photo, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [g.id, g.name, g.category, g.color, JSON.stringify(g.seasons), JSON.stringify(g.occasions), g.photo, g.createdAt],
  );
}

export async function deleteGarment(db: SQLiteDatabase, g: Garment) {
  await db.runAsync('DELETE FROM garments WHERE id = ?', [g.id]);
  const file = new File(Paths.document, g.photo);
  if (file.exists) file.delete();
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
