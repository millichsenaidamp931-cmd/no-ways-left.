import type { SimEvent } from './types';

/**
 * Procedural 3D Spatial Audio & Dynamic Hybrid Industrial Chase Soundtrack Engine.
 * 100% Web Audio API synthesis — zero external MP3 dependencies.
 */
export class ChaseAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private muted = false;
  private running = false;
  private stepTimer = 0;
  private stepIndex = 0;
  private heartbeatTimer = 0;
  private breathTimer = 0;
  private alarmTimer = 0;
  private noiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.48;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.masterGain);

      const len = this.ctx.sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      const droneFilter = this.ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 115;

      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.14;

      this.droneOsc = this.ctx.createOscillator();
      this.droneOsc.type = 'sawtooth';
      this.droneOsc.frequency.value = 36.7;
      this.droneOsc.connect(droneFilter);
      droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.musicGain);
      this.droneOsc.start();
    } catch {
      this.ctx = null;
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setActive(active: boolean): void {
    this.running = active;
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(active ? 0.16 : 0.04, this.ctx.currentTime, 0.25);
    }
  }

  public update(
    dt: number,
    threatProximity: number,
    trapped: boolean,
    staminaRatio: number,
    overdrive = false,
  ): void {
    if (!this.ctx || !this.running || this.muted || this.ctx.state !== 'running') return;

    const intensity = trapped || overdrive ? 1.0 : threatProximity;
    const bpm = 124 + intensity * 32;
    const stepDur = 60 / bpm / 4;

    this.stepTimer += dt;
    while (this.stepTimer >= stepDur) {
      this.stepTimer -= stepDur;
      this.playMusicStep(this.stepIndex, intensity);
      this.stepIndex = (this.stepIndex + 1) % 32;
    }

    // Extraction OVERDRIVE alarm klaxon pulse
    if (overdrive) {
      this.alarmTimer += dt;
      if (this.alarmTimer >= 1.65) {
        this.alarmTimer = 0;
        this.playOverdriveKlaxon();
      }
    }

    if (trapped || threatProximity > 0.52) {
      const beatInterval = trapped ? 0.42 : Math.max(0.45, 0.92 - threatProximity * 0.48);
      this.heartbeatTimer += dt;
      if (this.heartbeatTimer >= beatInterval) {
        this.heartbeatTimer = 0;
        this.playHeartbeat(trapped ? 0.95 : 0.4 + threatProximity * 0.5);
      }
    }

    if (staminaRatio < 0.35 || trapped) {
      this.breathTimer += dt;
      if (this.breathTimer >= (trapped ? 0.95 : 1.35)) {
        this.breathTimer = 0;
        this.playHeavyBreath(trapped ? 0.35 : 0.22);
      }
    }
  }

  private playMusicStep(step: number, intensity: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;

    const bassNotes = [
      36.71, 36.71, 38.89, 36.71, 43.65, 36.71, 38.89, 41.2,
      36.71, 36.71, 48.99, 36.71, 43.65, 41.2, 38.89, 36.71,
    ];
    const freq = bassNotes[step % 16];

    if (step % 2 === 0 || intensity > 0.55) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(160 + intensity * 640, now);
      filter.Q.value = 3.5;

      const vol = 0.08 + intensity * 0.14;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    const isKick = step % 4 === 0 || (intensity > 0.65 && (step % 8 === 6 || step % 16 === 14));
    if (isKick && intensity > 0.12) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.12);
      g.gain.setValueAtTime(0.24 + intensity * 0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    if (step % 8 === 4 && intensity > 0.28 && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450;
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14 + intensity * 0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.musicGain);
      src.start(now);
      src.stop(now + 0.17);
    }

    if (intensity > 0.42 && (step === 0 || step === 10 || step === 16 || step === 26)) {
      const stabFreq = step === 10 || step === 26 ? 155.56 : 146.83;
      for (const detune of [-7, 0, 8]) {
        const osc = this.ctx.createOscillator();
        const f = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(stabFreq, now);
        osc.detune.value = detune;
        f.type = 'lowpass';
        f.frequency.setValueAtTime(850 + intensity * 1200, now);
        g.gain.setValueAtTime(0.055 * intensity, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(f);
        f.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.36);
      }
    }
  }

  private computeSpatialPan(
    ex: number | undefined,
    ez: number | undefined,
    px: number,
    pz: number,
    pyaw: number,
  ): { pan: number; atten: number } {
    if (ex === undefined || ez === undefined) return { pan: 0, atten: 1 };
    const dx = ex - px;
    const dz = ez - pz;
    const dist = Math.hypot(dx, dz);
    const atten = Math.max(0.08, Math.min(1, 1 - (dist - 2) / 36));
    const rightX = Math.cos(pyaw);
    const rightZ = -Math.sin(pyaw);
    const pan = dist > 0.1 ? Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / dist)) : 0;
    return { pan, atten };
  }

  public triggerEvents(
    events: readonly SimEvent[],
    playerX: number,
    playerZ: number,
    playerYaw: number,
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const sp = this.computeSpatialPan(ev.x, ev.z, playerX, playerZ, playerYaw);

      switch (ev.type) {
        case 'gunshot':
          this.playGunshot(ev.weapon);
          break;
        case 'melee_swing':
          this.playBladeSlash(ev.weapon === 'plasma_katana');
          break;
        case 'monster_parry':
          this.playMetallicParry();
          break;
        case 'monster_roar':
          this.playMonsterRoar(sp.pan, sp.atten);
          break;
        case 'monster_telegraph':
          this.playMonsterTelegraph(sp.pan, sp.atten);
          break;
        case 'monster_step':
          this.playMonsterStep(sp.pan, sp.atten * (ev.intensity ?? 1));
          break;
        case 'juggernaut_stomp':
          this.playJuggernautStomp(sp.pan, sp.atten);
          break;
        case 'phantom_blink':
          this.playPhantomBlink(sp.pan, sp.atten);
          break;
        case 'banshee_shriek':
          this.playBansheeShriek(sp.pan, sp.atten);
          break;
        case 'mimic_reveal':
          this.playMimicReveal(sp.pan, sp.atten);
          break;
        case 'weaver_trap':
          this.playTrapSnap();
          break;
        case 'flashlight_toggle':
          this.playFlashlightClick();
          break;
        case 'player_step':
          this.playPlayerStep(ev.intensity ?? 0.6);
          break;
        case 'slide_start':
          this.playSlideScuff();
          break;
        case 'barricade_trigger':
          this.playDoorSlam(sp.pan, sp.atten);
          break;
        case 'barricade_smash':
        case 'barricade_break':
          this.playBarricadeSmash(sp.pan, sp.atten, ev.type === 'barricade_break');
          break;
        case 'trap_snap':
        case 'trap_monster_snap':
          this.playTrapSnap();
          break;
        case 'trap_struggle':
          this.playChainStruggle();
          break;
        case 'trap_escape':
          this.playTrapBreakFree();
          break;
        case 'supply_pickup':
          this.playPickupChime();
          break;
        case 'breaker_activate':
        case 'extraction_open':
          this.playBreakerPowerUp(ev.type === 'extraction_open');
          break;
        case 'player_hurt':
          this.playPlayerHurt();
          break;
        case 'player_downed':
          this.playPlayerDowned();
          break;
        case 'player_eliminated':
          this.playSignalLostFlatline();
          break;
        case 'player_revived':
          this.playPlayerRevived();
          break;
        case 'skill_activate':
          this.playSkillActivate(ev.classId);
          break;
        case 'cutscene_crush':
          this.playContainmentCrush();
          break;
        case 'helicopter_liftoff':
          this.playHelicopterLiftoff();
          break;
        case 'victory':
          this.playStinger(true);
          break;
        case 'defeat':
          this.playStinger(false);
          break;
        default:
          break;
      }
    }
  }

  private routePanned(node: AudioNode, pan: number): void {
    if (!this.ctx || !this.sfxGain) return;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;
      node.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      node.connect(this.sfxGain);
    }
  }

  private playGunshot(weapon?: string): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const isShotgun = weapon === 'pulse_shotgun';
    const isCryo = weapon === 'cryo_rifle';
    const isSmg = weapon === 'arc_smg';

    if (isCryo) {
      // Crystalline pressurized cryo discharge
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.28);
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.32);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isShotgun ? 2400 : isSmg ? 3800 : 3200, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + (isShotgun ? 0.34 : 0.14));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isShotgun ? 0.78 : isSmg ? 0.32 : 0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isShotgun ? 0.36 : 0.15));
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + (isShotgun ? 0.38 : 0.17));

    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(isShotgun ? 160 : 220, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + (isShotgun ? 0.24 : 0.1));
    subG.gain.setValueAtTime(isShotgun ? 0.7 : 0.28, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + (isShotgun ? 0.26 : 0.12));
    sub.connect(subG);
    subG.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.28);
  }

  private playBladeSlash(isKatana: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isKatana ? 2800 : 3800, now);
    bp.frequency.exponentialRampToValueAtTime(620, now + (isKatana ? 0.22 : 0.13));
    bp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isKatana ? 0.24 : 0.14));
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.25);
  }

  private playMetallicParry(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const freq of [1320, 1985, 2940]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.42);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.45);
    }
  }

  private playMonsterRoar(pan: number, atten: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(118, now);
    osc1.frequency.exponentialRampToValueAtTime(52, now + 0.9);
    osc2.frequency.setValueAtTime(164, now);
    osc2.frequency.exponentialRampToValueAtTime(61, now + 0.9);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(190, now + 0.9);
    filter.Q.value = 2.4;
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.45 * atten, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    this.routePanned(g, pan);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.98);
    osc2.stop(now + 0.98);
  }

  private playMonsterTelegraph(pan: number, atten: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.36);
    g.gain.setValueAtTime(0.28 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(g);
    this.routePanned(g, pan);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  private playMonsterStep(pan: number, atten: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(76 + Math.random() * 14, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.16);
    g.gain.setValueAtTime(0.42 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    this.routePanned(g, pan);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  private playJuggernautStomp(pan: number, atten: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.exponentialRampToValueAtTime(18, now + 0.34);
    g.gain.setValueAtTime(0.75 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    this.routePanned(g, pan);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  private playPhantomBlink(pan: number, atten: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.26);
    g.gain.setValueAtTime(0.28 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    this.routePanned(g, pan);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private playBansheeShriek(pan: number, atten: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const base of [1280, 1740]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.2);
      osc.frequency.exponentialRampToValueAtTime(base * 0.55, now + 0.85);
      g.gain.setValueAtTime(0.24 * atten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(g);
      this.routePanned(g, pan);
      osc.start(now);
      osc.stop(now + 0.92);
    }
  }

  private playMimicReveal(pan: number, atten: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.45);
    g.gain.setValueAtTime(0.45 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g);
    this.routePanned(g, pan);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  private playFlashlightClick(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1950, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.03);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  private playOverdriveKlaxon(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.linearRampToValueAtTime(620, now + 0.35);
    osc.frequency.linearRampToValueAtTime(380, now + 0.72);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.78);
  }

  private playSignalLostFlatline(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Glitch shatter + chilling ECG flatline tone
    const flat = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    flat.type = 'sine';
    flat.frequency.setValueAtTime(1046, now + 0.18);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.75);
    flat.connect(g);
    g.connect(this.sfxGain);
    flat.start(now);
    flat.stop(now + 1.8);

    const drop = this.ctx.createOscillator();
    const dg = this.ctx.createGain();
    drop.type = 'sawtooth';
    drop.frequency.setValueAtTime(220, now);
    drop.frequency.exponentialRampToValueAtTime(28, now + 0.6);
    dg.gain.setValueAtTime(0.55, now);
    dg.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    drop.connect(dg);
    dg.connect(this.sfxGain);
    drop.start(now);
    drop.stop(now + 0.68);
  }

  private playContainmentCrush(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Massive slow-mo blast door hydraulic slam + crunch
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(18, now + 0.85);
    sg.gain.setValueAtTime(0.85, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 1.0);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.75);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.7, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.85);
  }

  private playHelicopterLiftoff(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // 14 rhythmic helicopter rotor blades thumping & accelerating upward
    for (let i = 0; i < 14; i++) {
      const t = now + i * 0.16;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(64 + i * 2, t);
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.12);
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  }

  private playPlayerStep(intensity: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 640 + Math.random() * 240;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.085);
  }

  private playSlideScuff(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.42);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.46);
  }

  private playDoorSlam(pan: number, atten: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.35);
    g.gain.setValueAtTime(0.62 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    this.routePanned(g, pan);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  private playBarricadeSmash(pan: number, atten: number, broken: boolean): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = broken ? 1900 : 920;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime((broken ? 0.65 : 0.42) * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (broken ? 0.55 : 0.25));
    src.connect(lp);
    lp.connect(g);
    this.routePanned(g, pan);
    src.start(now);
    src.stop(now + 0.58);
  }

  private playTrapSnap(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const freq of [960, 2150, 3400]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.16);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  }

  private playChainStruggle(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(720 + Math.random() * 380, now);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private playTrapBreakFree(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.22);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.14]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(offset === 0 ? 58 : 48, now + offset);
      osc.frequency.exponentialRampToValueAtTime(24, now + offset + 0.12);
      g.gain.setValueAtTime(volume * (offset === 0 ? 0.42 : 0.28), now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    }
  }

  private playHeavyBreath(volume: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 540;
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.58);
  }

  private playPickupChime(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const [idx, freq] of [523.25, 783.99].entries()) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.18, now + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.24);
    }
  }

  private playBreakerPowerUp(allDone: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(allDone ? 580 : 340, now + 0.55);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  private playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  private playStinger(victory: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = victory ? [293.66, 369.99, 440, 587.33] : [146.83, 138.59, 98.0];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = victory ? 'triangle' : 'sawtooth';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.24, now + idx * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.7);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.74);
    });
  }

  private playPlayerDowned(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const [idx, freq] of [260, 185, 110].entries()) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      g.gain.setValueAtTime(0.34, now + idx * 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.28);
    }
  }

  private playPlayerRevived(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const [idx, freq] of [440, 554.37, 659.25, 880].entries()) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.22, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.36);
    }
  }

  private playSkillActivate(classId?: string): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    if (classId === 'recon') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.65);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    } else if (classId === 'vanguard') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.45);
      g.gain.setValueAtTime(0.55, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    } else if (classId === 'hacker') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.45);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.35);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    }

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.72);
  }

  public dispose(): void {
    try {
      this.droneOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
