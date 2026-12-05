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

function setupSound(recordError) {
  let muted = false, musicTimer, musicIndex = 0, nextNote = 0;
  let audio, master, music, resumePending = false, unavailable = false;
  const voices = new Set(), notes = new Set(), lastEffect = new Map();

  function tone(bus, active, wave, from, to, time, life, volume) {
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from,time);
    oscillator.frequency.exponentialRampToValueAtTime(to,time+life);
    gain.gain.setValueAtTime(0.001,time);
    gain.gain.exponentialRampToValueAtTime(volume,time+0.008);
    gain.gain.exponentialRampToValueAtTime(0.001,time+life);
    oscillator.connect(gain).connect(bus);
    active.add(oscillator);
    oscillator.onended = () => {
      active.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(time);
    oscillator.stop(time+life);
  }

  function scheduleMusic() {
    if (muted || audio.state !== "running") return;
    const now = audio.currentTime;
    nextNote = Math.max(nextNote,now);
    const interval = 30/MUSIC.bpm;
    while (nextNote < now+0.12) {
      const frequency = 440 * 2 ** ((MUSIC.notes[musicIndex]-69)/12);
      tone(music,notes,"triangle",frequency,frequency,nextNote,interval*0.88,0.55);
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
          musicTimer = setInterval(scheduleMusic,50);
        }
      } catch (error) {
        resumePending = false;
        recordError("audio.start",error);
      }
    },
    stopMusic,
    play(events) {
      if (!muted && audio?.state === "running") {
        const now = audio.currentTime;
        for (const name of soundEffectNames) {
          if (voices.size >= 5) break;
          const effect = SOUND_EFFECTS[name];
          if (!events.has(name) || now-(lastEffect.get(name) ?? -Infinity) < effect.gap) continue;
          lastEffect.set(name,now);
          tone(master,voices,effect.wave,effect.from,effect.to,now,effect.life,effect.volume);
        }
      }
      events.clear();
    }
  };
}

Hoshikuzu.setupSound = setupSound;
}
