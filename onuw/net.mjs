// Two interchangeable transports with the same shape:
//   host(code, { onConnect(id), onMessage(id, msg), onClose(id) }) -> Promise<{ send(id, msg), drop(id), close() }>
//       rejects with Error("taken") when someone else already hosts that room
//   guest(code, { onOpen(), onMessage(msg), onClose(reason) }) -> { send(msg), close() }
//   ready() -> Promise, rejects if the library that connects the players can't be downloaded
//
// `trystero` is the real one: WebRTC data channels, with the browsers introduced to each other
// through public Nostr relays (several at once, so one being down or blocked doesn't matter). After
// that, messages go browser to browser. This is how card-table connects. It replaced PeerJS, whose
// single broker (0.peerjs.com) some office networks block (2026-12).
// `local` uses a BroadcastChannel, so tabs of one browser can play each other (?net=local).
// It exists for tests and for trying the game alone.

const PREFIX = "onuw-v1-";

export function makeNet(kind) {
  return kind === "local" ? localNet : trysteroNet;
}

// ---------------------------------------------------------------- Trystero (Nostr relays)

const TRYSTERO = "https://cdn.jsdelivr.net/npm/trystero@0.26.0/+esm";
const APP_ID = "quasarbright-onuw";
// The same relays card-table uses: each paired two browsers on its own when picked (2026-11).
// Every player has to use the same list.
const RELAYS = [
  "wss://relay.primal.net", "wss://relay.snort.social", "wss://cdn.satellite.earth",
  "wss://relay.nostr.blockhenge.com", "wss://relay.agentry.com", "wss://nostrcity-club.fly.dev",
];
// How long a new host listens for someone already hosting the room before taking it.
const CLAIM_MS = 1500;
// How long a guest waits to find the host before giving up on this try. Some networks (an office
// wifi, 2026-12) take well over 12 seconds to connect the browsers; card-table, which waits 25
// seconds and then keeps listening, got through there when this game, giving up at 12, didn't.
const FIND_MS = 30000;
// How long a tab stays in a room after its last host or guest there ends, so a retry or a guest
// taking over as host reuses the connections it already has.
const LINGER_MS = 20000;

let lib = null;
function loadLib() {
  lib ||= import(TRYSTERO)
    .catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => import(TRYSTERO)))
    .catch((e) => { lib = null; throw e; });
  return lib;
}

// Everyone in a Trystero room is connected to everyone, but the game talks host to guest only.
// A tab joins a room once and keeps it while it retries or switches from guest to host (leaving
// and joining again with the same id confuses the other browsers). One host or guest at a time
// uses it, as `cur`. Two channels: "ctl" says who is the host and who has joined it
// ({k: "who"} asks whether anyone hosts, {k: "host"} answers, {k: "join"} and {k: "bye"}),
// "msg" carries the game's own messages.
const rooms = new Map();
async function useRoom(code) {
  const t = await loadLib();
  let r = rooms.get(code);
  if (!r) {
    const room = t.joinRoom({ appId: APP_ID, relayConfig: { urls: RELAYS } }, PREFIX + code);
    r = { room, ctl: room.makeAction("ctl"), msg: room.makeAction("msg"), selfId: t.selfId, cur: null, idle: 0 };
    r.ctl.onMessage = (m, { peerId }) => { if (m && typeof m === "object") r.cur?.ctl(m, peerId); };
    r.msg.onMessage = (d, { peerId }) => r.cur?.msg(d, peerId);
    room.onPeerJoin = (id) => r.cur?.join(id);
    room.onPeerLeave = (id) => r.cur?.leave(id);
    rooms.set(code, r);
  }
  clearTimeout(r.idle);
  return r;
}
function release(code, r, user) {
  if (r.cur !== user) return;
  r.cur = null;
  r.idle = setTimeout(() => { if (!r.cur && rooms.get(code) === r) { rooms.delete(code); r.room.leave(); } }, LINGER_MS);
}

const trysteroNet = {
  ready: loadLib,

  host(code, { onConnect, onMessage, onClose }) {
    return useRoom(code).then((r) => new Promise((resolve, reject) => {
      const since = Date.now();
      const conns = new Set();
      let claimed = false, closed = false;
      const end = (id) => { if (conns.delete(id)) onClose(id); };
      const me = {
        ctl(m, id) {
          if (closed) return;
          if (!claimed) {
            // someone else already holds this room: the one that claimed it first keeps it
            if (m.k === "host" && (m.since < since || (m.since === since && id < r.selfId))) {
              closed = true; release(code, r, me); reject(new Error("taken"));
            }
            return;
          }
          if (m.k === "who") r.ctl.send({ k: "host", since }, { target: id });
          if (m.k === "join") { end(id); conns.add(id); onConnect(id); }
          if (m.k === "bye") end(id);
        },
        msg(d, id) { if (!closed && conns.has(id)) onMessage(id, d); },
        join(id) { if (claimed && !closed) r.ctl.send({ k: "host", since }, { target: id }); },
        leave(id) { end(id); },
      };
      r.cur = me;
      r.ctl.send({ k: "who" });
      setTimeout(() => {
        if (closed) return;
        claimed = true;
        r.ctl.send({ k: "host", since });
        resolve({
          send(id, d) { if (conns.has(id)) r.msg.send(d, { target: id }); },
          drop(id) { if (conns.delete(id)) r.ctl.send({ k: "bye" }, { target: id }); },
          close() {
            if (closed) return;
            closed = true;
            if (conns.size) r.ctl.send({ k: "bye" }, { target: [...conns] });
            conns.clear();
            release(code, r, me);
          },
        });
      }, CLAIM_MS);
    }));
  },

  guest(code, { onOpen, onMessage, onClose }) {
    let r = null, hostId = null, ended = false;
    const me = {
      ctl(m, id) {
        if (ended) return;
        if (m.k === "host" && !hostId) {
          hostId = id;
          clearTimeout(timer);
          r.ctl.send({ k: "join" }, { target: id });
          onOpen();
        }
        if (m.k === "bye" && id === hostId) end("closed");
      },
      msg(d, id) { if (!ended && id === hostId) onMessage(d); },
      join(id) { if (!hostId) r.ctl.send({ k: "who" }, { target: id }); },
      leave(id) { if (id === hostId) end("closed"); },
    };
    const end = (reason) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      if (r) release(code, r, me);
      onClose(reason);
    };
    const timer = setTimeout(() => { if (!hostId) end("unavailable"); }, FIND_MS);
    useRoom(code).then((room) => {
      if (ended) return;
      r = room;
      r.cur = me;
      r.ctl.send({ k: "who" });
    }, () => end("error"));
    return {
      send(d) { if (hostId && !ended) r.msg.send(d, { target: hostId }); },
      close() {
        if (ended) return;
        ended = true;
        clearTimeout(timer);
        if (!r) return;
        if (hostId) r.ctl.send({ k: "bye" }, { target: hostId });
        release(code, r, me);
      },
    };
  },
};

// ---------------------------------------------------------------- BroadcastChannel

const rid = () => Math.random().toString(36).slice(2, 10);

const localNet = {
  ready: () => Promise.resolve(),

  host(code, { onConnect, onMessage, onClose }) {
    return new Promise((resolve, reject) => {
      const ch = new BroadcastChannel("onuw-local-" + code);
      const me = rid();
      const conns = new Set();
      let claimed = false;
      ch.onmessage = ({ data: m }) => {
        if (m.k === "claim" && m.from !== me && claimed) ch.postMessage({ k: "taken", to: m.from });
        if (m.k === "taken" && m.to === me && !claimed) { ch.close(); reject(new Error("taken")); claimed = null; }
        if (!claimed) return;
        if (m.k === "g-open") { conns.add(m.conn); ch.postMessage({ k: "h-open", conn: m.conn }); onConnect(m.conn); }
        if (m.k === "g" && conns.has(m.conn)) onMessage(m.conn, m.d);
        if (m.k === "g-close" && conns.delete(m.conn)) onClose(m.conn);
      };
      ch.postMessage({ k: "claim", from: me });
      setTimeout(() => {
        if (claimed === null) return;
        claimed = true;
        resolve({
          send(id, d) { if (conns.has(id)) ch.postMessage({ k: "h", conn: id, d }); },
          drop(id) { if (conns.delete(id)) ch.postMessage({ k: "h-close", conn: id }); },
          close() { for (const id of conns) ch.postMessage({ k: "h-close", conn: id }); ch.close(); },
        });
      }, 300);
    });
  },

  guest(code, { onOpen, onMessage, onClose }) {
    const ch = new BroadcastChannel("onuw-local-" + code);
    const conn = rid();
    let open = false, ended = false;
    const end = (reason) => { if (ended) return; ended = true; ch.close(); onClose(reason); };
    ch.onmessage = ({ data: m }) => {
      if (m.conn !== conn) return;
      if (m.k === "h-open") { open = true; onOpen(); }
      if (m.k === "h") onMessage(m.d);
      if (m.k === "h-close") end("closed");
    };
    ch.postMessage({ k: "g-open", conn });
    setTimeout(() => { if (!open) end("unavailable"); }, 1500);
    return {
      send(d) { if (open && !ended) ch.postMessage({ k: "g", conn, d }); },
      close() { if (!ended) { ended = true; ch.postMessage({ k: "g-close", conn }); ch.close(); } },
    };
  },
};
