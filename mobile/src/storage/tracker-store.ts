import { openDatabaseAsync } from "expo-sqlite";
import { Directory, File, Paths } from "expo-file-system";
import { createSqliteStore } from "./sqlite-store";
import type { TrackerStore } from "./model";

let opening: Promise<TrackerStore> | undefined;

export function openTrackerStore(): Promise<TrackerStore> {
  if (!opening) {
    opening = (async () => {
      const directory = new Directory(Paths.document, "meal-photos");
      directory.create({ idempotent: true, intermediates: true });
      const photoFile = (key: string) => {
        if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(key)) throw new Error("Invalid saved photo name.");
        return new File(directory, key);
      };
      const db = await openDatabaseAsync("nutribuddy-v2.db");
      try {
        return await createSqliteStore(db, {
          async save(id, uri) {
            const source = new File(uri);
            const extension = source.extension.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
            const key = `${id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
            await source.copy(photoFile(key));
            return key;
          },
          uri: (key) => photoFile(key).uri,
          async remove(key) {
            const file = photoFile(key);
            if (file.exists) file.delete();
          },
          async cleanup(used) {
            for (const entry of directory.list()) {
              if (entry instanceof File && !used.has(entry.name)) entry.delete();
            }
          },
        });
      } catch (error) {
        await db.closeAsync();
        throw error;
      }
    })().catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}
