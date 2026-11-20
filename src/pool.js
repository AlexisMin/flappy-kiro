/*
 * pool.js - fixed-capacity pools: PipePool (ring buffer) and EventBuffer.
 * Pure core: takes cfg as the first argument where it needs tuning values.
 * Allocation happens only in createPipePool / createEventBuffer (setup).
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  function createPipeSlot() {
    return { x: 0, gapTop: 0, passed: false, live: false };
  }

  // Setup only: allocates every slot once.
  function createPipePool(cfg) {
    var capacity = cfg.perf.pipePool.capacity;
    var items = new Array(capacity);
    for (var i = 0; i < capacity; i++) {
      items[i] = createPipeSlot();
    }
    return { items: items, head: 0, count: 0, capacity: capacity, exhausted: 0 };
  }

  // @hot
  // Returns the next free slot (live = true) or null when the pool is full.
  // The caller initialises x, gapTop and passed.
  function acquire(pool) {
    if (pool.count === pool.capacity) {
      return null;
    }
    var slot = pool.items[(pool.head + pool.count) % pool.capacity];
    pool.count += 1;
    slot.live = true;
    return slot;
  }

  // @hot
  // Fully resets the oldest slot and advances the head. No-op on an empty pool.
  function releaseOldest(pool) {
    if (pool.count === 0) {
      return;
    }
    var slot = pool.items[pool.head];
    slot.x = 0;
    slot.gapTop = 0;
    slot.passed = false;
    slot.live = false;
    pool.head = (pool.head + 1) % pool.capacity;
    pool.count -= 1;
  }

  // Releases every live pipe in place, then rewinds the ring.
  function resetPool(pool) {
    while (pool.count > 0) {
      releaseOldest(pool);
    }
    pool.head = 0;
    pool.count = 0;
  }

  // @hot
  // i-th oldest live pipe, 0 <= i < count.
  function at(pool, i) {
    return pool.items[(pool.head + i) % pool.capacity];
  }

  // Setup only: one fixed array, reused for the whole session.
  function createEventBuffer(cfg) {
    return { items: new Array(cfg.perf.eventCapacity), count: 0 };
  }

  // @hot
  // Appends an event name. Returns false (and drops the event) when full.
  function pushEvent(buffer, name) {
    if (buffer.count >= buffer.items.length) {
      return false;
    }
    buffer.items[buffer.count] = name;
    buffer.count += 1;
    return true;
  }

  // @hot
  function clearEvents(buffer) {
    buffer.count = 0;
  }

  var api = {
    createPipePool: createPipePool,
    acquire: acquire,
    releaseOldest: releaseOldest,
    resetPool: resetPool,
    at: at,
    createEventBuffer: createEventBuffer,
    pushEvent: pushEvent,
    clearEvents: clearEvents
  };

  for (var key in api) {
    if (Object.prototype.hasOwnProperty.call(api, key)) {
      FlappyKiro[key] = api[key];
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
