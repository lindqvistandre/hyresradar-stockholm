import { useEffect, useState } from "react";

/** useState som minns värdet i webbläsaren när det går. */
export function useStored<T>(key: string, initial: T, revive: (value: T) => T = (value) => value) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : revive(JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Privat läge kan blockera lagring. Sidan fungerar ändå.
    }
  }, [key, value]);
  return [value, setValue] as const;
}
