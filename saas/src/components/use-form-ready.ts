"use client";
import { useSyncExternalStore } from "react";

// Server controls stay inactive until client handlers attach; snapshots are fixed and identical during hydration.
const subscribe = () => () => {};
const client = () => true;
const server = () => false;
export function useFormReady() {
  return useSyncExternalStore(subscribe, client, server);
}
