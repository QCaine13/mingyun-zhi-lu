// Production-only: the port files bundled with the app, as lazy text loaders keyed by id.
// Imported dynamically by portStore.ts only when !import.meta.env.DEV (see the note there).
const files = import.meta.glob('../content/ports/*.json', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;

export const bundledPorts: Record<string, () => Promise<string>> = Object.fromEntries(
  Object.entries(files).map(([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -'.json'.length), load]),
);
