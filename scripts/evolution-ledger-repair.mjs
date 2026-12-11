// Verify/rechain del evolution ledger — réplica exacta de
// rust-shared-modules hash_chain + evolution/mod.rs trace_payload.
// serde_json sin preserve_order ⇒ Map = BTreeMap ⇒ claves ordenadas.
import { blake3 } from '@noble/hashes/blake3.js';
import fs from 'node:fs';

const DOMAIN = 'byebut-hashchain-v1';
const GENESIS_DOMAIN = 'byebut-hashchain-v1-genesis';
const CHAIN_FIELDS = ['chain_hash', 'chain_prev', 'chain_seq'];

const enc = new TextEncoder();
const dec = new TextDecoder();

function canon(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  const keys = Object.keys(v).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}

const genesisHash = blake3(enc.encode(GENESIS_DOMAIN));

function hashPayload(payloadBytes) {
  const h = blake3.create();
  // noble blake3 no expone hasher incremental portable; workaround:
  // blake3() solo toma input completo → concatenar manualmente.
  const buf = new Uint8Array(DOMAIN.length + 1 + payloadBytes.length);
  buf.set(enc.encode(DOMAIN), 0);
  buf[DOMAIN.length] = 0x01;
  buf.set(payloadBytes, DOMAIN.length + 1);
  return blake3(buf);
}

function hashEntry(seq, prevHash, payloadHash) {
  const buf = new Uint8Array(DOMAIN.length + 1 + 8 + 32 + 32);
  buf.set(enc.encode(DOMAIN), 0);
  buf[DOMAIN.length] = 0x02;
  const dv = new DataView(buf.buffer);
  dv.setBigUint64(DOMAIN.length + 1, BigInt(seq), true); // little-endian
  buf.set(prevHash, DOMAIN.length + 9);
  buf.set(payloadHash, DOMAIN.length + 41);
  return blake3(buf);
}

const hex = (b) => Buffer.from(b).toString('hex');

function payloadBytes(entry) {
  const obj = { ...entry };
  for (const k of CHAIN_FIELDS) delete obj[k];
  return enc.encode(canon(obj));
}

const isChained = (v) =>
  v && typeof v === 'object' && CHAIN_FIELDS.some((k) => k in v);

const path = process.argv[2] || '.agents/data/evolution_traces.jsonl';
const mode = process.argv[3] || 'verify'; // verify | rechain
const lines = fs.readFileSync(path, 'utf8').split(/\r?\n/).filter((l) => l.trim());

const entries = [];
for (let i = 0; i < lines.length; i++) {
  let v;
  try { v = JSON.parse(lines[i]); } catch { continue; }
  if (isChained(v)) entries.push({ line: i + 1, v });
}

// Verify pass
let prev = genesisHash;
let seq = 0;
const breaks = [];
for (const { line, v } of entries) {
  const pb = payloadBytes(v);
  const ph = hashPayload(pb);
  const eh = hashEntry(seq, prev, ph);
  const ok =
    v.chain_seq === seq &&
    v.chain_prev === hex(prev) &&
    v.chain_hash === hex(eh);
  if (!ok) {
    breaks.push({
      line,
      stored_seq: v.chain_seq,
      exp_seq: seq,
      stored_prev: (v.chain_prev || '').slice(0, 12),
      exp_prev: hex(prev).slice(0, 12),
      stored_hash: (v.chain_hash || '').slice(0, 12),
      exp_hash: hex(eh).slice(0, 12),
    });
    if (breaks.length > 5) break;
  }
  prev = eh;
  seq++;
}
console.log(`chained entries: ${entries.length}, breaks: ${breaks.length}`);
console.log(JSON.stringify(breaks.slice(0, 6), null, 1));

if (mode === 'verify') process.exit(breaks.length ? 1 : 0);

// Rechain pass: rewrite all lines, recomputing chain fields.
const stamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15) + 'Z';
const backup = path.replace(/\.jsonl$/, `.jsonl.pre-rechain-${stamp}`);
fs.copyFileSync(path, backup);
console.log('backup:', backup);

let chainPrev = genesisHash;
let chainSeq = 0;
let markerInserted = false;
const out = [];
for (const raw of lines) {
  let v;
  try { v = JSON.parse(raw); } catch { continue; }
  if (!isChained(v)) {
    out.push(canon(v));
    continue;
  }
  if (!markerInserted) {
    out.push(canon({
      at: new Date().toISOString(),
      event: 'ledger_rechain',
      note: `hash-chain reencadenada (fork/restore repair). Original en ${backup}`,
    }));
    markerInserted = true;
  }
  const obj = { ...v };
  for (const k of CHAIN_FIELDS) delete obj[k];
  const pb = enc.encode(canon(obj));
  const ph = hashPayload(pb);
  const eh = hashEntry(chainSeq, chainPrev, ph);
  const line = canon({
    ...obj,
    chain_seq: chainSeq,
    chain_prev: hex(chainPrev),
    chain_hash: hex(eh),
  });
  out.push(line);
  chainPrev = eh;
  chainSeq++;
}
fs.writeFileSync(path, out.join('\n') + '\n');
fs.writeFileSync(
  path + '.head',
  JSON.stringify({ head: hex(chainPrev), seq: chainSeq, at: new Date().toISOString() })
);
console.log(`rechain done: ${chainSeq} chained, head=${hex(chainPrev).slice(0, 16)}`);
