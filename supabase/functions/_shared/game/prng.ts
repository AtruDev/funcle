/** Gerador pseudoaleatório com semente: mesma semente, mesma sequência, em qualquer máquina. */
export type Rng = {
  /** Número em [0, 1). */
  next(): number;
  /** Inteiro em [min, max], incluindo as pontas. */
  int(min: number, max: number): number;
  /** Um item da lista. */
  pick<T>(items: readonly T[]): T;
};

/** mulberry32: 32 bits de estado, rápido e bom o bastante para sortear funções. */
export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;

  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(items) {
      if (items.length === 0) throw new Error('lista vazia');
      return items[Math.floor(next() * items.length)] as (typeof items)[number];
    },
  };
}

/** Transforma um texto (por exemplo, a data "2026-12-08") numa semente de 32 bits (FNV-1a). */
export function seedFromString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Semente aleatória para rodadas comuns (clássico, infinito). */
export function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] ?? 0;
}
