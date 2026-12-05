"use strict";

{
const SOUND_EFFECTS = {
  level:{wave:"triangle",from:523.25,to:1046.5,life:0.27,volume:0.15,gap:0.25},
  hurt:{wave:"sawtooth",from:180,to:80,life:0.17,volume:0.08,gap:0.25},
  kill:{wave:"sine",from:392,to:784,life:0.13,volume:0.14,gap:0.075},
  pickup:{wave:"triangle",from:880,to:1318.51,life:0.09,volume:0.09,gap:0.08},
  hit:{wave:"square",from:240,to:155,life:0.06,volume:0.035,gap:0.065}
};
const soundEffectNames = Object.keys(SOUND_EFFECTS);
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
// Masks repeat every eight eighth notes. Bass starts on each four-step root.
const MIX = {
  calm:   {melody:1,bass:0.06,percussion:0,sparkle:0,   kick:0,         hat:0,         chime:0},
  combat: {melody:1,bass:0.12,percussion:0.7,sparkle:0.56,kick:0b00000001,hat:0b00100010,chime:0b01010100},
  intense:{melody:1,bass:0.54,percussion:1,sparkle:0.58,kick:0b00010001,hat:0b10101010,chime:0b01010100},
  boss:   {melody:1,bass:0.93,percussion:1,sparkle:0.58,kick:0b00010001,hat:0b10101010,chime:0b01010100}
};
const LAYERS = ["percussion","bass","melody","sparkle"];
const COMBAT_INTENSITY = 0.3, INTENSE_INTENSITY = 0.8;
const HAT_LIFE = 0.045;
const jitter = range => 1 + (Math.random()*2-1)*range;

function setupSound(recordError) {
  let muted = false, musicTimer, musicIndex = 0, nextNote = 0;
  let audio, master, music, resumePending = false, unavailable = false;
  let mix = MIX.calm, hatBuffer;
  const enabled = Object.fromEntries(LAYERS.map(name => [name,true]));
  const layers = {};
  const voices = new Set(), notes = new Set(), lastEffect = new Map();

  function roomForVoice(melody) {
    return voices.size+notes.size < MAX_SOURCES-(melody ? 0 : RESERVED_MELODY_VOICES);
  }

  function playSource(source, bus, active, time, life, volume, attack = 0.008) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.001,time);
    gain.gain.exponentialRampToValueAtTime(volume,time+attack);
    gain.gain.exponentialRampToValueAtTime(0.001,time+life);
    source.connect(gain).connect(bus);
    active.add(source);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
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
    return true;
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

  function stopMusic() {
    clearInterval(musicTimer);
    musicTimer = undefined;
    for (const note of notes) note.stop();
    musicIndex = 0;
    nextNote = 0;
  }

  function toggle() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 1;
    if (muted) {
      for (const voice of voices) voice.stop();
      for (const note of notes) note.stop();
      nextNote = 0;
    } else if (audio && musicTimer !== undefined) {
      scheduleMusic();
    }
    return muted;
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
          for (const name of LAYERS) {
            const node = audio.createGain(), target = layerTarget(name);
            node.label = name;
            node.gain.value = target;
            node.connect(music);
            layers[name] = {node,from:target,target,start:audio.currentTime};
          }
        }
        if ((audio.state === "suspended" || audio.state === "interrupted") && !resumePending) {
          resumePending = true;
          void audio.resume().then(
            () => { resumePending = false; },
            error => { resumePending = false; recordError("audio.resume",error); }
          );
        }
        if (withMusic && musicTimer === undefined) {
          scheduleMusic();
          musicTimer = setInterval(() => {
            try {
              scheduleMusic();
            } catch (error) {
              clearInterval(musicTimer);
              musicTimer = undefined;
              recordError("audio.schedule",error);
            }
          },50);
        }
      } catch (error) {
        resumePending = false;
        recordError("audio.start",error);
      }
    },
    setIntensity(i, bossActive) {
      const intensity = Math.max(0,Math.min(1,i));
      const next = bossActive ? MIX.boss : intensity >= INTENSE_INTENSITY ? MIX.intense
        : intensity >= COMBAT_INTENSITY ? MIX.combat : MIX.calm;
      if (mix === next) return;
      mix = next;
      updateMix();
    },
    setLayer(name,on) {
      if (!Object.prototype.hasOwnProperty.call(enabled,name)) return;
      enabled[name] = Boolean(on);
      updateMix();
    },
    layerState() { return {...enabled}; },
    stopMusic,
    toggle,
    play(events) {
      if (!muted && audio?.state === "running") {
        const now = audio.currentTime;
        for (const name of soundEffectNames) {
          if (voices.size >= MAX_EFFECT_VOICES || !roomForVoice(false)) break;
          const effect = SOUND_EFFECTS[name];
          if (!events.has(name) || now-(lastEffect.get(name) ?? -Infinity) < effect.gap) continue;
          const pitch = jitter(SE_PITCH_JITTER);
          if (tone(master,voices,effect.wave,effect.from*pitch,effect.to*pitch,
            now,effect.life,effect.volume*jitter(SE_VOLUME_JITTER))) lastEffect.set(name,now);
        }
      }
      events.clear();
    }
  };
}

Hoshikuzu.setupSound = setupSound;
}
