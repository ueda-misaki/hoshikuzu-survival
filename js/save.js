"use strict";

((root) => {
  const {save: {key, version, recordsMax}, meta: {nodes}} = root.Hoshikuzu.DATA;
  const migrations = new Map();
  const hasOwn = (object,key) => Object.prototype.hasOwnProperty.call(object,key);
  const nodeIds = Object.keys(nodes);
  const defaults = () => ({
    version, dust:0, totalDust:0,
    nodes:Object.fromEntries(nodeIds.map(id => [id,0])),
    stats:{runs:0, clears:0, deaths:0, bestTime:0},
    endless:{unlocked:false, records:[]},
    settings:{voice:true,vibrate:true}
  });
  const nonnegative = value => Number.isFinite(value) && value >= 0;
  const count = value => Number.isSafeInteger(value) && value >= 0;
  const validRecord = rec => rec && count(rec.seconds) && count(rec.kills) &&
    count(rec.level) && rec.level > 0 && typeof rec.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.date);
  const valid = data => data?.version === version && nonnegative(data.dust) && nonnegative(data.totalDust) &&
    data.nodes && nodeIds.every(id => count(data.nodes[id]) && data.nodes[id] <= nodes[id].max) &&
    data.stats && ["runs","clears","deaths"].every(id => count(data.stats[id])) &&
    nonnegative(data.stats.bestTime) && typeof data.endless?.unlocked === "boolean" &&
    Array.isArray(data.endless.records) && data.endless.records.length <= recordsMax &&
    data.endless.records.every((rec,i,records) => validRecord(rec) && (!i || records[i-1].seconds >= rec.seconds)) &&
    typeof data.settings?.voice === "boolean" &&
    (!hasOwn(data.settings,"vibrate") || typeof data.settings.vibrate === "boolean");

  function normalizeSettings(data) {
    if (typeof data.settings.vibrate !== "boolean") data.settings.vibrate = true;
    return data;
  }

  function readOnlyView(parsed) {
    const view = valid({...parsed,version}) ? normalizeSettings(parsed) : defaults();
    for (const record of view.endless.records) Object.freeze(record);
    Object.freeze(view.endless.records);
    Object.freeze(view.endless);
    Object.freeze(view.settings);
    Object.freeze(view.nodes);
    Object.freeze(view.stats);
    return Object.freeze(view);
  }

  let data = defaults();
  let readOnly = false, pending = null;
  // Use the exact stored snapshot, including fields unknown to this build.
  let snapshot = null;
  const old = v => count(v) && v < version;
  const storage = () => api._storage ?? root.localStorage;

  function conflict() {
    readOnly = true;
    api.load();
    return false;
  }

  function write(target,expected,value) {
    const next = JSON.stringify(value);
    if (target.getItem(key) !== expected) return conflict();
    target.setItem(key,next);
    if (target.getItem(key) !== next) return conflict();
    snapshot = next;
    return true;
  }

  function insertRecord(rec) {
    if (!rec) return false;
    const record = {seconds:Math.floor(rec.seconds), kills:rec.kills, level:rec.level, date:rec.date};
    if (!validRecord(record)) return false;
    const records = data.endless.records;
    records.push(record);
    records.sort((a,b) => b.seconds-a.seconds);
    records.length = Math.min(records.length,recordsMax);
    return true;
  }

  const api = {
    _storage:undefined,
    get needsReset() { return pending !== null; },
    confirmReset() {
      const expected = pending;
      if (expected === null) return false;
      const reset = () => {
        try {
          const target = storage();
          if (pending !== expected || target.getItem(key) !== expected) return conflict();
          const clean = defaults();
          if (!write(target,expected,clean)) return false;
          data = clean;
          pending = null;
          readOnly = false;
          return true;
        } catch { return false; }
      };
      // Only a confirmed reset may replace an old save. Serialize competing confirmations.
      const locks = root.navigator?.locks;
      return locks ? locks.request(key,reset).catch(() => false) : reset();
    },
    get data() { return data; },
    get settings() { return data.settings; },
    set settings(value) {
      if (readOnly) return;
      const {voice,vibrate} = value ?? {};
      if (typeof voice !== "boolean" && typeof vibrate !== "boolean") return;
      data.settings = {
        voice:typeof voice === "boolean" ? voice : data.settings.voice,
        vibrate:typeof vibrate === "boolean" ? vibrate : data.settings.vibrate
      };
      api.save();
    },
    load() {
      let raw;
      try { raw = storage()?.getItem(key); }
      catch { return data; }
      readOnly = false;
      pending = null;
      snapshot = raw;
      if (raw == null) return data = defaults();
      try {
        let parsed = JSON.parse(raw);
        if (old(parsed?.version)) {
          pending = raw;
          readOnly = true;
          return data = defaults();
        }
        if (count(parsed?.version) && parsed.version > version) {
          readOnly = true;
          return data = readOnlyView(parsed);
        }
        while (migrations.has(parsed?.version) && parsed.version < version) {
          const before = parsed.version;
          parsed = migrations.get(before)(parsed);
          if (parsed?.version !== before+1) throw new Error("Invalid save migration");
        }
        if (!valid(parsed)) throw new Error("Invalid save data");
        return data = normalizeSettings(parsed);
      } catch {
        data = defaults();
        try {
          const target = storage();
          const suffix = String(Math.floor(Math.random()*10000)).padStart(4,"0");
          target.setItem(`${key}-corrupt-${Date.now()}-${suffix}`,raw);
          api.save();
        } catch {
          // Keep the original if the backup cannot be written.
          readOnly = true;
        }
        return data;
      }
    },
    save() {
      if (readOnly) return false;
      try {
        const target = storage();
        if (!target) return false;
        return write(target,snapshot,data);
      } catch { return false; }
    },
    earn(result) {
      if (readOnly || !nonnegative(result?.dust) || !nonnegative(result.time)) return false;
      data.dust += result.dust;
      data.totalDust += result.dust;
      data.stats.runs++;
      data.stats.bestTime = Math.max(data.stats.bestTime,result.time);
      if (result.cleared) {
        data.stats.clears++;
        data.endless.unlocked = true;
      }
      if (result.died) data.stats.deaths++;
      insertRecord(result.endlessRecord);
      return api.save();
    },
    buy(id) {
      if (readOnly || !hasOwn(nodes,id)) return false;
      const level = data.nodes[id];
      const {max,costs} = nodes[id];
      if (level >= max || data.dust < costs[level]) return false;
      data.dust -= costs[level];
      data.nodes[id]++;
      return api.save();
    },
    resetAll() {
      if (readOnly) return false;
      data = defaults();
      return api.save();
    },
    mods() {
      const level = data.nodes;
      const add = id => level[id]*nodes[id].per;
      return {
        speedMul:1+add("speed"), magnetAdd:add("magnet"), hpAdd:add("hp"),
        xpMul:1+add("xp"), armorMul:nodes.armor.per**level.armor,
        startLevel:add("startLevel"), revive:level.revive > 0, ultRateMul:1+add("ultRate")
      };
    },
    recordEndless(rec) {
      if (readOnly || !insertRecord(rec)) return false;
      return api.save();
    }
  };
  root.HoshikuzuSave = api;
})(typeof window === "undefined" ? globalThis : window);
