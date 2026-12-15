const handlers = new Map();

export const bus = {
  on(type, fn) {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type).add(fn);
    return () => handlers.get(type)?.delete(fn);
  },
  emit(type, detail) {
    handlers.get(type)?.forEach((fn) => {
      try { fn(detail); } catch (err) { console.error(`[bus] ${type}`, err); }
    });
    handlers.get('*')?.forEach((fn) => fn({ type, detail }));
  },
};
