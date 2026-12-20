"use client";
// Anonymous per-browser id behind streaks and badges. It never leaves this site
// and is not linked to a name or phone number; clearing site data resets it.

const KEY = "fr-pid";

export function getPlayerId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
      id = crypto.randomUUID();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID(); // storage blocked: still works, just no streak
  }
}
