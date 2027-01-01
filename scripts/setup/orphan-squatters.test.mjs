import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  classifyResourceHogs,
  classifySquatters,
  isInsideRoot,
  isRepoBinary,
  managedPidsFromStateFiles,
  parseNetstatListening,
} from './orphan-squatters.mjs';

const ROOT = 'C:\\Users\\byebu\\Desktop\\ByeBut Remix';
const DEBUG_EXE = `${ROOT}\\rust-sidecar\\target\\debug\\rust-sidecar-core.exe`;
const RELEASE_EXE = `${ROOT}\\target\\release\\byebut-sidecar.exe`;
const NODE_EXE = 'C:\\Program Files\\nodejs\\node.exe';

const proc = (exe, parentPid = null, rssBytes = 0) => ({ exe, parentPid, rssBytes, cmdline: null });

test('parseNetstatListening extrae solo TCP LISTENING con puerto y pid', () => {
  const text = [
    '  Proto  Local Address          Foreign Address        State           PID',
    '  TCP    0.0.0.0:8080           0.0.0.0:0              LISTENING       4321',
    '  TCP    127.0.0.1:8091         0.0.0.0:0              LISTENING       11516',
    '  TCP    [::]:3100              [::]:0                 LISTENING       777',
    '  TCP    127.0.0.1:5432         127.0.0.1:51234        ESTABLISHED     999',
    '  TCP    127.0.0.1:6379         0.0.0.0:0              LISTENING       55',
    '  UDP    0.0.0.0:5353           *:*                                    4',
  ].join('\n');
  assert.deepEqual(parseNetstatListening(text), [
    { port: 8080, pid: 4321 },
    { port: 8091, pid: 11516 },
    { port: 3100, pid: 777 },
    { port: 6379, pid: 55 },
  ]);
});

test('isInsideRoot matchea el repo case-insensitive y con slashes mixtos', () => {
  assert.equal(isInsideRoot(DEBUG_EXE, ROOT), true);
  assert.equal(isInsideRoot('c:/users/byebu/desktop/byebut remix/target/release/x.exe', ROOT), true);
  assert.equal(isInsideRoot('C:\\Users\\byebu\\Desktop\\ByeBut Remixevil\\x.exe', ROOT), false);
  assert.equal(isInsideRoot(NODE_EXE, ROOT), false);
  assert.equal(isInsideRoot(null, ROOT), false);
});

test('isRepoBinary solo target\\{debug|release}\\<bin>', () => {
  assert.equal(isRepoBinary(DEBUG_EXE), true);
  assert.equal(isRepoBinary(RELEASE_EXE), true);
  assert.equal(isRepoBinary(`${ROOT}\\scripts\\setup\\foo.mjs`), false);
  assert.equal(isRepoBinary(NODE_EXE), false);
});

test('classifySquatters: pm2-managed y dev.mjs-ancestro no son squatters', () => {
  const procs = new Map([
    [100, proc(RELEASE_EXE)],
    [200, proc(DEBUG_EXE, 300)], // hijo del cmd wrapper registrado
    [300, proc('C:\\Windows\\System32\\cmd.exe')],
  ]);
  const squatters = classifySquatters({
    listeners: [
      { port: 8080, pid: 100 }, // pid pm2 directo
      { port: 8091, pid: 200 }, // exe hijo del cmd en state file
      { port: 8090, pid: 300 }, // el cmd mismo (rarísimo pero cubierto)
    ],
    procs,
    managedPids: new Set([100, 300]),
    servicePorts: new Set([8080, 8090, 8091]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters.length, 0);
});

test('classifySquatters: debug exe huérfano en puerto de servicio es killable', () => {
  const procs = new Map([[11516, proc(DEBUG_EXE, 4)]]);
  const squatters = classifySquatters({
    listeners: [{ port: 8091, pid: 11516 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([8091]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters.length, 1);
  assert.equal(squatters[0].kind, 'repo_binary_on_service_port');
  assert.equal(squatters[0].killable, true);
});

test('classifySquatters: managedComplete=false (pm2 jlist falló) → nada es killable', () => {
  // Incidente 2026-12-31: pm2 jlist timeout bajo carga → inventario managed
  // incompleto → apps pm2 legítimas clasificadas killable → taskkill en loop.
  const procs = new Map([[11516, proc(DEBUG_EXE, 4)]]);
  const squatters = classifySquatters({
    listeners: [{ port: 8091, pid: 11516 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([8091]),
    root: ROOT,
    killEnabled: true,
    managedComplete: false,
  });
  assert.equal(squatters.length, 1);
  assert.equal(squatters[0].kind, 'repo_binary_on_service_port');
  assert.equal(squatters[0].killable, false);
});

test('classifySquatters: kill desactivado → killable=false pero sigue detectado', () => {
  const procs = new Map([[1, proc(DEBUG_EXE)]]);
  const squatters = classifySquatters({
    listeners: [{ port: 8091, pid: 1 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([8091]),
    root: ROOT,
    killEnabled: false,
  });
  assert.equal(squatters[0].killable, false);
});

test('classifySquatters: exe ajeno en puerto de servicio se escala, nunca se mata', () => {
  const procs = new Map([[55, proc(NODE_EXE)]]);
  const squatters = classifySquatters({
    listeners: [{ port: 8080, pid: 55 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([8080]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters[0].kind, 'foreign_on_service_port');
  assert.equal(squatters[0].killable, false);
});

test('classifySquatters: exe del repo fuera de target\ en puerto de servicio → warn sin kill', () => {
  const procs = new Map([[9, proc(`${ROOT}\\scripts\\server.js`)]]);
  const squatters = classifySquatters({
    listeners: [{ port: 8080, pid: 9 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([8080]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters[0].kind, 'repo_process_on_service_port');
  assert.equal(squatters[0].killable, false);
});

test('classifySquatters: exe del repo en puerto NO de servicio → solo detección', () => {
  const procs = new Map([[7, proc(DEBUG_EXE)]]);
  const squatters = classifySquatters({
    listeners: [{ port: 45678, pid: 7 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([8080]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters[0].kind, 'repo_unmanaged_listener');
  assert.equal(squatters[0].killable, false);
});

test('classifySquatters: procesos ajenos al repo fuera de servicios se ignoran', () => {
  const procs = new Map([[3, proc(NODE_EXE)]]);
  const squatters = classifySquatters({
    listeners: [{ port: 49999, pid: 3 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([8080]),
    root: ROOT,
  });
  assert.equal(squatters.length, 0);
});

test('classifySquatters: node.exe con cmdline de servicio del repo en puerto web es killable', () => {
  const procs = new Map([
    [
      100312,
      {
        exe: NODE_EXE,
        parentPid: 4,
        rssBytes: 0,
        cmdline: `"C:\\Program Files\\nodejs\\node.exe" "${ROOT}\\landing-next\\node_modules\\next\\dist\\server\\lib\\start-server.js"`,
      },
    ],
  ]);
  const squatters = classifySquatters({
    listeners: [{ port: 3100, pid: 100312 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([3100]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters.length, 1);
  assert.equal(squatters[0].kind, 'repo_process_on_service_port');
  assert.equal(squatters[0].killable, true);
});

test('classifySquatters: node.exe con cmdline de express server/index.ts en :3102 es killable', () => {
  const procs = new Map([
    [
      10384,
      {
        exe: NODE_EXE,
        parentPid: 4,
        rssBytes: 0,
        cmdline: `"node" --require "${ROOT}\\node_modules\\tsx\\dist\\preflight.cjs" server/index.ts`,
      },
    ],
  ]);
  const squatters = classifySquatters({
    listeners: [{ port: 3102, pid: 10384 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([3102]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters[0].kind, 'repo_process_on_service_port');
  assert.equal(squatters[0].killable, true);
});

test('classifySquatters: node.exe con script del repo NO-entrypoint en puerto de servicio → warn sin kill', () => {
  const procs = new Map([
    [
      55,
      {
        exe: NODE_EXE,
        parentPid: 4,
        rssBytes: 0,
        cmdline: `"node" "${ROOT}\\scripts\\probe-algo.mjs"`,
      },
    ],
  ]);
  const squatters = classifySquatters({
    listeners: [{ port: 3100, pid: 55 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([3100]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters[0].kind, 'repo_process_on_service_port');
  assert.equal(squatters[0].killable, false);
});

test('classifySquatters: node.exe ajeno al repo en puerto de servicio → foreign sin kill', () => {
  const procs = new Map([
    [
      77,
      {
        exe: NODE_EXE,
        parentPid: 4,
        rssBytes: 0,
        cmdline: '"node" "C:\\otra-app\\server.js"',
      },
    ],
  ]);
  const squatters = classifySquatters({
    listeners: [{ port: 3100, pid: 77 }],
    procs,
    managedPids: new Set(),
    servicePorts: new Set([3100]),
    root: ROOT,
    killEnabled: true,
  });
  assert.equal(squatters[0].kind, 'foreign_on_service_port');
  assert.equal(squatters[0].killable, false);
});

test('classifyResourceHogs: solo exes de target\ no-managed sobre el umbral', () => {
  const big = 2 * 1024 * 1024 * 1024;
  const procs = new Map([
    [1, proc(DEBUG_EXE, null, big)], // huérfano gordo → hog
    [2, proc(RELEASE_EXE, null, big)], // managed por pm2 → no hog
    [3, proc(DEBUG_EXE, null, 100 * 1024 * 1024)], // chico → no hog
    [4, proc(NODE_EXE, null, big)], // no es repo binary → no hog
  ]);
  const hogs = classifyResourceHogs({ procs, managedPids: new Set([2]), rssThreshold: 1024 * 1024 * 1024 });
  assert.equal(hogs.length, 1);
  assert.equal(hogs[0].pid, 1);
});

test('managedPidsFromStateFiles extrae pids de devup-*.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'orphan-test-'));
  writeFileSync(join(dir, 'devup-s1.json'), JSON.stringify({ session: 's1', services: [{ name: 'a', pid: 4321, port: 8080 }] }));
  writeFileSync(join(dir, 'random.json'), JSON.stringify({ pid: 9999 }));
  const pids = managedPidsFromStateFiles(dir);
  assert.ok(pids.has(4321));
  assert.ok(!pids.has(9999));
});
