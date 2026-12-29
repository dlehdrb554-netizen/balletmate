import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// SecureStore has platform-dependent payload limits. Keep each encrypted
// value small and publish the chunk count last so interrupted writes fail closed.
const CHUNK_SIZE = 1500;
const META_SUFFIX = ":secure-meta";
const CHUNK_SUFFIX = ":secure-chunk:";

function splitIntoChunks(value: string): string[] {
  const chars = Array.from(value);
  const chunks: string[] = [];
  for (let index = 0; index < chars.length; index += CHUNK_SIZE) {
    chunks.push(chars.slice(index, index + CHUNK_SIZE).join(""));
  }
  return chunks;
}

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation, operation);
  writeQueue = result.then(() => undefined, () => undefined);
  return result;
}

let writeQueue: Promise<void> = Promise.resolve();

async function readSecureValue(key: string): Promise<string | null> {
  const metadata = await SecureStore.getItemAsync(key + META_SUFFIX);
  if (metadata === null) return null;

  const match = /^v1:(\d+)$/.exec(metadata);
  if (!match) throw new Error("Secure auth storage metadata is invalid.");

  const count = Number(match[1]);
  if (!Number.isSafeInteger(count) || count < 1 || count > 100) {
    throw new Error("Secure auth storage chunk count is invalid.");
  }

  const chunks = await Promise.all(
    Array.from({ length: count }, (_, index) =>
      SecureStore.getItemAsync(key + CHUNK_SUFFIX + index)
    )
  );
  if (chunks.some((chunk) => chunk === null)) {
    throw new Error("Secure auth storage is incomplete.");
  }
  return (chunks as string[]).join("");
}

async function writeSecureValue(key: string, value: string): Promise<void> {
  const chunks = splitIntoChunks(value);
  if (chunks.length > 100) throw new Error("Auth session is too large to store securely.");

  const previousMetadata = await SecureStore.getItemAsync(key + META_SUFFIX);
  const previousCount = /^v1:(\d+)$/.exec(previousMetadata || "");
  const oldCount = previousCount ? Number(previousCount[1]) : 0;

  for (let index = 0; index < chunks.length; index += 1) {
    await SecureStore.setItemAsync(key + CHUNK_SUFFIX + index, chunks[index]);
  }
  // Commit marker is written after all chunks have been stored successfully.
  await SecureStore.setItemAsync(key + META_SUFFIX, "v1:" + chunks.length);

  for (let index = chunks.length; index < oldCount; index += 1) {
    await SecureStore.deleteItemAsync(key + CHUNK_SUFFIX + index);
  }
}

async function removeSecureValue(key: string): Promise<void> {
  const metadata = await SecureStore.getItemAsync(key + META_SUFFIX);
  const match = /^v1:(\d+)$/.exec(metadata || "");
  const count = match ? Math.min(Number(match[1]), 100) : 0;
  await SecureStore.deleteItemAsync(key + META_SUFFIX);
  await Promise.all(
    Array.from({ length: count }, (_, index) =>
      SecureStore.deleteItemAsync(key + CHUNK_SUFFIX + index)
    )
  );
}

// Supabase Auth storage adapter. Existing AsyncStorage sessions are migrated
// on first read, then removed only after the secure write succeeds.
export const secureAuthStorage = {
  getItem(key: string): Promise<string | null> {
    if (Platform.OS === "web") return AsyncStorage.getItem(key);
    return serialize(async () => {
      const secureValue = await readSecureValue(key);
      if (secureValue !== null) return secureValue;

      const legacyValue = await AsyncStorage.getItem(key);
      if (legacyValue === null) return null;

      await writeSecureValue(key, legacyValue);
      await AsyncStorage.removeItem(key);
      return legacyValue;
    });
  },

  setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === "web") return AsyncStorage.setItem(key, value);
    return serialize(async () => {
      await writeSecureValue(key, value);
      await AsyncStorage.removeItem(key);
    });
  },

  removeItem(key: string): Promise<void> {
    if (Platform.OS === "web") return AsyncStorage.removeItem(key);
    return serialize(async () => {
      await removeSecureValue(key);
      await AsyncStorage.removeItem(key);
    });
  },
};
