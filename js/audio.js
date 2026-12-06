"use strict";

{
const SOUND_EFFECTS = {
  level:{wave:"triangle",from:523.25,to:1046.5,life:0.27,volume:0.15,gap:0.25,
    noise:{from:2400,to:3600,life:0.09},sub:{from:130,to:165,life:0.14}},
  hurt:{wave:"sawtooth",from:180,to:80,life:0.17,volume:0.08,gap:0.25,
    noise:{from:1050,to:380,life:0.13},sub:{from:100,to:45,life:0.16}},
  kill:{wave:"sine",from:392,to:784,life:0.13,volume:0.14,gap:0.075,
    noise:{from:1900,to:1100,life:0.06},sub:{from:155,to:75,life:0.10}},
  pickup:{wave:"triangle",from:880,to:1318.51,life:0.09,volume:0.09,gap:0.08},
  hit:{wave:"square",from:240,to:155,life:0.06,volume:0.035,gap:0.065},
  bomb:{volume:0.15,gap:0.7,sample:true,
    noise:{from:600,to:65,life:0.7},sub:{from:120,to:30,life:0.7}},
  warn:{wave:"square",from:880,to:880,life:0.07,volume:0.035,gap:0.25,repeatAt:0.12},
  split:{wave:"sine",from:300,to:500,life:0.06,volume:0.09,gap:0.075}
};
const soundEffectNames = ["bomb","warn",
  ...Object.keys(SOUND_EFFECTS).filter(name => name !== "bomb" && name !== "warn")];
const MUSIC = {
  bpm:112, volume:0.11,
  notes:[60,64,67,72,67,64,67,64,57,60,64,69,64,60,64,60,
    53,57,60,65,60,57,60,57,55,59,62,67,62,59,62,59]
};
const MAX_SOURCES = 24, MAX_EFFECT_VOICES = 5;
// Leave a slot for the melody when admitting any other sound.
const RESERVED_MELODY_VOICES = 1;
const SE_PITCH_JITTER = 0.03, SE_VOLUME_JITTER = 0.15;
const MIX_FADE = 0.075;
const PHASE_FADE = 2.5;
const TENSION_SECONDS = 150, TENSION_INTENSITY = 0.55;
const PHASES = ["normal","tension","boss"];
// Masks repeat every eight eighth notes. Bass starts on each four-step root.
const MIX = {
  calm:   {melody:1,bass:0.06,percussion:0,sparkle:0,   kick:0,         hat:0,         chime:0},
  combat: {melody:1,bass:0.12,percussion:0.7,sparkle:0.56,kick:0b00000001,hat:0b00100010,chime:0b01010100},
  intense:{melody:1,bass:0.54,percussion:1,sparkle:0.58,kick:0b00010001,hat:0b10101010,chime:0b01010100},
  boss:   {melody:1,bass:0.93,percussion:1,sparkle:0.58,kick:0b00010001,hat:0b10101010,chime:0b01010100}
};
const PHASE_MIX = {normal:MIX.calm,tension:MIX.intense,boss:MIX.boss};
const LAYERS = ["percussion","bass","melody","sparkle"];
const COMBAT_INTENSITY = 0.3, INTENSE_INTENSITY = 0.8;
const HAT_LIFE = 0.045;
const jitter = range => 1 + (Math.random()*2-1)*range;

function setupSound(recordError) {
  let muted = false, musicTimer, musicIndex = 0, nextNote = 0;
  let audio, master, music, resumePending = false, unavailable = false;
  let mix = MIX.calm, automaticMix = MIX.calm, hatBuffer, noiseBuffer;
  let musicRequested = false, fileLoad, fileBuffers, bombLoad, bombBuffer;
  let automaticPhase = "normal", forcedPhase = null;
  const pickupConfig = Hoshikuzu.DATA?.juice?.pickup ?? {ladderWindow:1,ladderMaxStep:8};
  const vignettePeriod = Hoshikuzu.DATA?.presentation?.vignettePeriod ?? 1.2;
  const heartbeat = Hoshikuzu.DATA?.juice?.heartbeat ??
    {freq:55,firstLife:0.11,firstVolume:0.045,secondDelay:0.17,secondLife:0.09,secondVolume:0.032};
  let pickupStep = 0, lastPickupAt = -Infinity, heartbeatCycle;
  const heartbeatVoices = [];
  const voiceConfig = Hoshikuzu.DATA?.voice;
  const voiceIds = Object.keys(voiceConfig?.lines ?? {});
  const voiceBuffers = new Map(), voiceLoads = new Map(), lastVoice = new Map();
  let voiceBus, spoken, voiceEnabled = true, voiceRequest = 0, latestVoice = 0, resume;
  const fileTracks = new Map();
  const phaseState = () => forcedPhase ?? automaticPhase;
  const enabled = Object.fromEntries(LAYERS.map(name => [name,true]));
  const layers = {};
  const voices = new Set(), notes = new Set(), lastEffect = new Map();

  function roomForVoice(melody,count = 1) {
    return voices.size+notes.size+fileTracks.size+Number(Boolean(spoken))+count <= MAX_SOURCES-(melody ? 0 : RESERVED_MELODY_VOICES);
  }

  function playSource(source, bus, active, time, life, volume, attack = 0.008, filter) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.001,time);
    gain.gain.exponentialRampToValueAtTime(volume,time+attack);
    gain.gain.exponentialRampToValueAtTime(0.001,time+life);
    source.connect(filter ?? gain);
    if (filter) filter.connect(gain);
    gain.connect(bus);
    active.add(source);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      filter?.disconnect();
      gain.disconnect();
    };
    source.start(time);
    source.stop(time+life);
  }

  function tone(bus, active, wave, from, to, time, life, volume) {
    if (!roomForVoice(bus === layers.melody?.node)) return false;
    const oscillator = audio.createOscillator();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from,time);
    oscillator.frequency.exponentialRampToValueAtTime(to,time+life);
    playSource(oscillator,bus,active,time,life,volume);
    return oscillator;
  }

  function hat(time) {
    // The oscillator-only analyzer does not implement buffer sources.
    if (!audio.createBufferSource || !roomForVoice(false)) return;
    if (!hatBuffer) {
      hatBuffer = audio.createBuffer(1,Math.ceil(audio.sampleRate*HAT_LIFE),audio.sampleRate);
      const samples = hatBuffer.getChannelData(0);
      let previous = 0;
      for (let i = 0; i < samples.length; i++) {
        const noise = Math.random()*2-1;
        samples[i] = (noise-previous)*0.5;
        previous = noise;
      }
    }
    const source = audio.createBufferSource();
    source.buffer = hatBuffer;
    playSource(source,layers.percussion.node,notes,time,HAT_LIFE,0.15,0.002);
  }

  function layerTarget(name) {
    return enabled[name] ? mix[name] : 0;
  }

  function updateMix() {
    if (!music) return;
    const now = audio.currentTime;
    for (const name of LAYERS) {
      const layer = layers[name], target = layerTarget(name);
      if (layer.target === target) continue;
      const progress = Math.min(1,(now-layer.start)/MIX_FADE);
      const current = layer.from+(layer.target-layer.from)*progress;
      const gain = layer.node.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current,now);
      gain.linearRampToValueAtTime(target,now+MIX_FADE);
      Object.assign(layer,{from:current,target,start:now});
    }
  }

  function updateSynthMix() {
    const next = forcedPhase === null ? automaticMix : PHASE_MIX[forcedPhase];
    if (mix === next) return;
    mix = next;
    updateMix();
  }

  function scheduleMusic() {
    if (muted || audio.state !== "running") return;
    const now = audio.currentTime;
    nextNote = Math.max(nextNote,now);
    const interval = 30/MUSIC.bpm;
    while (nextNote < now+0.12) {
      const frequency = 440 * 2 ** ((MUSIC.notes[musicIndex]-69)/12);
      const beat = 1 << (musicIndex%8);
      if (layerTarget("melody"))
        tone(layers.melody.node,notes,"triangle",frequency,frequency,nextNote,interval*0.88,0.55);
      if (layerTarget("bass") && musicIndex%4 === 0)
        tone(layers.bass.node,notes,"sine",frequency/4,frequency/4,nextNote,interval*3.6,0.55);
      if (layerTarget("percussion")) {
        if (mix.kick & beat)
          tone(layers.percussion.node,notes,"sine",120,40,nextNote,0.16,0.19);
        if (mix.hat & beat) hat(nextNote);
      }
      if (layerTarget("sparkle") && (mix.chime & beat))
        tone(layers.sparkle.node,notes,"sine",frequency*8,frequency*8,nextNote,0.12,0.55);
      musicIndex = (musicIndex+1)%MUSIC.notes.length;
      nextNote += interval;
    }
  }

  async function loadBuffer(name) {
    const response = await fetch("./assets/audio/"+name+".ogg");
    if (!response.ok) throw new Error(name+": HTTP "+response.status);
    return audio.decodeAudioData(await response.arrayBuffer());
  }

  function stopFileTrack(phase, track) {
    track.source.stop();
    track.source.disconnect();
    track.gain.disconnect();
    fileTracks.delete(phase);
  }

  function updateFileMusic() {
    if (!musicRequested || muted || !fileBuffers || audio.state !== "running") return;
    const now = audio.currentTime, phase = phaseState();
    for (const [name, track] of fileTracks) {
      if (track.target === 0 && now >= track.end) stopFileTrack(name,track);
    }
    if (!fileTracks.has(phase) && roomForVoice(true)) {
      const source = audio.createBufferSource(), gain = audio.createGain();
      source.buffer = fileBuffers[phase];
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(music);
      source.start();
      fileTracks.set(phase,{source,gain,from:0,target:0,start:now,end:now});
    }
    if (!fileTracks.has(phase) || fileTracks.get(phase).target === 1) return;
    for (const [name, track] of fileTracks) {
      const target = Number(name === phase);
      const progress = Math.min(1,(now-track.start)/PHASE_FADE);
      const from = track.from+(track.target-track.from)*progress;
      track.gain.gain.cancelScheduledValues(now);
      track.gain.gain.setValueAtTime(from,now);
      track.gain.gain.linearRampToValueAtTime(target,now+PHASE_FADE);
      Object.assign(track,{from,target,start:now,end:now+PHASE_FADE});
    }
  }

  function schedulePlayback() {
    if (!musicRequested) return;
    if (fileBuffers) updateFileMusic();
    else scheduleMusic();
  }

  function stopSynthMusic() {
    for (const note of notes) note.stop();
    notes.clear();
    nextNote = 0;
  }

  function stopPlayback() {
    stopSynthMusic();
    for (const [phase, track] of fileTracks) stopFileTrack(phase,track);
  }

  function stopMusic() {
    musicRequested = false;
    clearInterval(musicTimer);
    musicTimer = undefined;
    stopPlayback();
    musicIndex = 0;
  }

  function stopVoice() {
    if (!spoken) return;
    const source = spoken;
    spoken = null;
    source.onended = null;
    source.stop();
    source.disconnect();
    music.gain.value = MUSIC.volume;
  }

  async function playVoice(name) {
    if (!voiceEnabled || muted || !voiceIds.includes(name)) return false;
    const cooldown = voiceConfig.lines[name].cooldown;
    if (audio && audio.currentTime-(lastVoice.get(name) ?? -Infinity) < cooldown) return false;
    const request = ++voiceRequest;
    try {
      const buffer = voiceBuffers.get(name) ?? await voiceLoads.get(name);
      if (resumePending) await resume;
      if (!buffer || request <= latestVoice || !voiceEnabled || muted || audio.state !== "running") return false;
      const now = audio.currentTime;
      if (now-(lastVoice.get(name) ?? -Infinity) < cooldown) return false;
      stopVoice();
      if (!roomForVoice(false)) return false;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(voiceBus);
      source.onended = () => {
        source.disconnect();
        if (spoken !== source) return;
        spoken = null;
        music.gain.value = MUSIC.volume;
      };
      source.start();
      spoken = source;
      latestVoice = request;
      lastVoice.set(name,now);
      music.gain.value = MUSIC.volume*voiceConfig.duck;
      return true;
    } catch (error) {
      recordError("audio.voice",error);
      return false;
    }
  }

  function toggle() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 1;
    if (muted) {
      latestVoice = voiceRequest;
      stopVoice();
      for (const voice of voices) voice.stop();
      heartbeatVoices.length = 0;
      heartbeatCycle = undefined;
      stopPlayback();
    } else {
      schedulePlayback();
    }
    return muted;
  }

  function effectRoom(count = 1) {
    return voices.size+count <= MAX_EFFECT_VOICES && roomForVoice(false,count);
  }

  function playNoise(layer,time,pitch,volume) {
    if (!noiseBuffer) {
      noiseBuffer = audio.createBuffer(1,Math.ceil(audio.sampleRate*SOUND_EFFECTS.bomb.noise.life),audio.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random()*2-1;
    }
    const source = audio.createBufferSource(), filter = audio.createBiquadFilter();
    source.buffer = noiseBuffer;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(layer.from*pitch,time);
    filter.frequency.exponentialRampToValueAtTime(layer.to*pitch,time+layer.life);
    playSource(source,master,voices,time,layer.life,volume,0.008,filter);
  }

  function playEffect(effect,time) {
    let pitch = jitter(SE_PITCH_JITTER);
    const volume = effect.volume*jitter(SE_VOLUME_JITTER);
    if (effect === SOUND_EFFECTS.pickup) pitch *= 2**(pickupStep/12);
    if (effect.wave) {
      tone(master,voices,effect.wave,effect.from*pitch,effect.to*pitch,time,effect.life,volume);
    }
    if (effect.repeatAt && effectRoom()) {
      tone(master,voices,effect.wave,effect.from*pitch,effect.to*pitch,time+effect.repeatAt,effect.life,volume);
    }
    if (effect.noise && effectRoom()) playNoise(effect.noise,time,pitch,volume);
    if (effect.sub && effectRoom()) {
      const {from,to,life} = effect.sub;
      tone(master,voices,"sine",from*pitch,to*pitch,time,life,volume);
    }
    if (effect.sample && bombBuffer && effectRoom()) {
      const source = audio.createBufferSource();
      source.buffer = bombBuffer;
      source.playbackRate.value = pitch;
      playSource(source,master,voices,time,bombBuffer.duration/pitch,volume);
    }
  }

  return {
    start(withMusic) {
      if (unavailable) return;
      try {
        if (!audio) {
          const Context = window.AudioContext || window.webkitAudioContext;
          if (!Context) {
            unavailable = true;
            recordError("audio.start","Web Audio を利用できません。");
            return;
          }
          audio = new Context();
          master = audio.createGain();
          master.gain.value = muted ? 0 : 1;
          master.connect(audio.destination);
          music = audio.createGain();
          music.gain.value = MUSIC.volume;
          music.connect(master);
          if (voiceConfig) {
            voiceBus = audio.createGain();
            voiceBus.gain.value = voiceConfig.gain;
            voiceBus.connect(master);
          }
          for (const name of LAYERS) {
            const node = audio.createGain(), target = layerTarget(name);
            node.label = name;
            node.gain.value = target;
            node.connect(music);
            layers[name] = {node,from:target,target,start:audio.currentTime};
          }
        }
        if (!voiceLoads.size && typeof fetch === "function" && audio.decodeAudioData) {
          for (const id of voiceIds) {
            voiceLoads.set(id,loadBuffer("voice-"+id).then(buffer => {
              voiceBuffers.set(id,buffer);
              return buffer;
            },error => { recordError("audio.voice."+id,error); }));
          }
        }
        if (!bombLoad && typeof fetch === "function" && audio.decodeAudioData) {
          bombLoad = loadBuffer("sfx-bomb").then(buffer => { bombBuffer = buffer; },
            error => recordError("audio.sample",error));
        }
        if ((audio.state === "suspended" || audio.state === "interrupted") && !resumePending) {
          resumePending = true;
          resume = audio.resume().then(
            () => { resumePending = false; },
            error => { resumePending = false; recordError("audio.resume",error); }
          );
        }
        if (withMusic && musicTimer === undefined) {
          musicRequested = true;
          if (!fileLoad && typeof fetch === "function" && audio.decodeAudioData) {
            fileLoad = Promise.all(PHASES.map(async phase => [phase,await loadBuffer("bgm-"+phase)]))
              .then(entries => {
                stopSynthMusic();
                fileBuffers = Object.fromEntries(entries);
              }, error => recordError("audio.music",error));
          }
          schedulePlayback();
          musicTimer = setInterval(() => {
            try {
              schedulePlayback();
            } catch (error) {
              stopMusic();
              recordError("audio.schedule",error);
            }
          },50);
        }
      } catch (error) {
        resumePending = false;
        recordError("audio.start",error);
      }
    },
    async whenLoadsSettled() {
      await Promise.all([fileLoad,bombLoad,...voiceLoads.values()]);
    },
    setIntensity(i, bossActive, timeSeconds = 0) {
      const intensity = Math.max(0,Math.min(1,i));
      automaticMix = bossActive ? MIX.boss : intensity >= INTENSE_INTENSITY ? MIX.intense
        : intensity >= COMBAT_INTENSITY ? MIX.combat : MIX.calm;
      automaticPhase = bossActive ? "boss"
        : timeSeconds >= TENSION_SECONDS || intensity >= TENSION_INTENSITY ? "tension" : "normal";
      if (!fileBuffers) updateSynthMix();
      updateFileMusic();
    },
    setPhase(name) {
      if (name !== null && !PHASES.includes(name)) return;
      forcedPhase = name;
      if (!fileBuffers) updateSynthMix();
      updateFileMusic();
    },
    phaseState,
    setLayer(name,on) {
      if (!Object.prototype.hasOwnProperty.call(enabled,name)) return;
      enabled[name] = Boolean(on);
      updateMix();
    },
    layerState() { return {...enabled}; },
    notePickups(count,worldTime) {
      if (count <= 0) return;
      const elapsed = worldTime-lastPickupAt;
      const {ladderWindow,ladderMaxStep} = pickupConfig;
      const step = elapsed >= 0 && elapsed <= ladderWindow ? pickupStep+count : count-1;
      pickupStep = Math.min(step,ladderMaxStep);
      lastPickupAt = worldTime;
    },
    setLowHp(active,worldTime) {
      if (!active || muted || audio?.state !== "running") {
        for (const source of heartbeatVoices) {
          if (source && voices.has(source)) source.stop();
        }
        heartbeatVoices.length = 0;
        heartbeatCycle = undefined;
        return;
      }
      const cycle = Math.floor(worldTime/vignettePeriod);
      const previous = heartbeatCycle;
      heartbeatCycle = cycle;
      if (previous === undefined || cycle <= previous || !effectRoom(2)) return;
      const now = audio.currentTime;
      const {freq,firstLife,firstVolume,secondDelay,secondLife,secondVolume} = heartbeat;
      heartbeatVoices.splice(0,heartbeatVoices.length,
        tone(master,voices,"sine",freq,freq,now,firstLife,firstVolume),
        tone(master,voices,"sine",freq,freq,now+secondDelay,secondLife,secondVolume)
      );
    },
    stopMusic,
    toggle,
    playVoice,
    stopVoice() {
      latestVoice = voiceRequest;
      stopVoice();
    },
    setVoiceEnabled(on) {
      voiceEnabled = Boolean(on);
      if (!voiceEnabled) {
        latestVoice = voiceRequest;
        stopVoice();
      }
    },
    voiceState() {
      return {enabled:voiceEnabled,muted,playing:Boolean(spoken),
        loaded:Object.fromEntries(voiceIds.map(id => [id,voiceBuffers.has(id)]))};
    },
    play(events) {
      if (!muted && audio?.state === "running") {
        const now = audio.currentTime;
        for (const name of soundEffectNames) {
          if (!effectRoom()) break;
          const effect = SOUND_EFFECTS[name];
          if (!events.has(name) || now-(lastEffect.get(name) ?? -Infinity) < effect.gap) continue;
          if (effect.repeatAt && !effectRoom(2)) continue;
          playEffect(effect,now);
          lastEffect.set(name,now);
        }
      }
      events.clear();
    }
  };
}

Hoshikuzu.setupSound = setupSound;
}
