// Injection tokens: the controllers only know the store types, tests swap in a memory store.
export const AUTH_STORE = Symbol("AUTH_STORE");
