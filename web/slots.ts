// Numbered save slots, packed small because the device gives only a few megabytes.
export const SLOTS = 5;
export interface SlotInfo { club: string; stage: string; saved: string }
interface Stored extends SlotInfo { packed: boolean; data: string }
const key = (n: number) => `bm-slot-${n}`;

async function through(bytes: BlobPart, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
export async function pack(text: string) {
  const bytes = await through(text, new CompressionStream('gzip'));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export const unpack = async (data: string) => new TextDecoder().decode(await through(Uint8Array.from(atob(data), c => c.charCodeAt(0)), new DecompressionStream('gzip')));

function read(n: number): Stored | undefined {
  try { const raw = localStorage.getItem(key(n)); return raw ? JSON.parse(raw) : undefined; } catch { return; }
}
export const list = (): (SlotInfo | undefined)[] => Array.from({ length: SLOTS }, (_, i) => read(i + 1));

/** Returns false when the device has no room for it. */
export async function write(n: number, info: SlotInfo, text: string): Promise<boolean> {
  try {
    const packed = typeof CompressionStream !== 'undefined';
    localStorage.setItem(key(n), JSON.stringify({ ...info, packed, data: packed ? await pack(text) : text }));
    return true;
  } catch { return false; }
}
export async function load(n: number): Promise<string | undefined> {
  const s = read(n);
  try { return s && (s.packed ? await unpack(s.data) : s.data); } catch { return; }
}
export function remove(n: number) { try { localStorage.removeItem(key(n)); } catch { /* nothing to remove */ } }
