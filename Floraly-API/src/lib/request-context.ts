import { AsyncLocalStorage } from "node:async_hooks";

const almacen = new AsyncLocalStorage<{ request: Request }>();

export function runWithRequest<T>(request: Request, fn: () => T): T {
  return almacen.run({ request }, fn);
}

export function getCurrentRequest(): Request | null {
  return almacen.getStore()?.request ?? null;
}
