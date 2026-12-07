/*
  Runs one drill, step by step:

    One-foot drill:   get ready → right foot set → switch feet → left foot set → done
    Both-feet drill:  get ready → set → done

  In a routine, every drill after the first starts with a rest. During the
  rest the coach says "Rest. Next up." and reads out the next drill.

  Timed sets count down. Rep sets count reps out loud at a steady pace
  (settings.repSeconds per rep). Drills with "calls" get random voice calls
  (or on-screen words, for "show") during the set.

  Time is measured with the clock, so it stays right even if the screen
  updates late. This file doesn't draw anything: js/main.js does that.
*/

const SIDE_NAMES = { right: 'Right foot', left: 'Left foot', both: 'Both feet' };

// options.firstSide: 'right' or 'left' (one-foot drills only). options.rest: start with a rest.
function buildSteps(drill, settings, options) {
  const first = options.firstSide || (drill.footMode === 'left' ? 'left' : 'right');
  const sides = isOneFoot(drill) ? [first, first === 'right' ? 'left' : 'right'] : ['both'];
  const steps = [];
  if (options.rest) steps.push({ kind: 'rest', side: sides[0], ms: settings.restSeconds * 1000 });
  steps.push({ kind: 'ready', side: sides[0], ms: settings.getReadySeconds * 1000 });
  sides.forEach((side, i) => {
    if (i > 0) steps.push({ kind: 'switch', side, ms: settings.switchSeconds * 1000 });
    if (drill.duration.reps) {
      const repMs = settings.repSeconds * 1000;
      steps.push({ kind: 'work', side, reps: drill.duration.reps, repMs, ms: drill.duration.reps * repMs });
    } else {
      steps.push({ kind: 'work', side, ms: drill.duration.seconds * 1000 });
    }
  });
  return steps;
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

class DrillRunner {
  /*
    drill, settings: from drills.json
    onChange(): called whenever the screen should update
    onFinish(): called once, when the last set ends
    options (all optional):
      firstSide: 'right' or 'left', which foot goes first in a one-foot drill
      rest: true to start with a rest (in a routine, between drills)
      before: a promise to wait for before the coach starts talking
  */
  constructor(drill, settings, onChange, onFinish, options) {
    this.drill = drill;
    this.settings = settings;
    this.options = options || {};

    this.steps = buildSteps(drill, settings, this.options);
    this.onChange = onChange;
    this.onFinish = onFinish;
    this.stepIndex = 0;
    this.stepElapsed = 0;     // ms into the current step
    this.activeMs = 0;        // total ms the drill has been running (not paused)
    this.paused = true;
    this.resumeCountdown = 0; // ms of "get ready" after a pause
    this.finished = false;
    this.nextCallAt = null;   // ms into the set when the next call happens
    this.call = null;         // the call being shown/said right now
    this.timer = null;
  }

  step() { return this.steps[this.stepIndex]; }

  // Timed voice cues start this many ms early, so they're heard right when the
  // screen changes: the delay this device takes to start a clip (measured,
  // see js/sound.js) plus voiceLeadMs from drills.json.
  get lead() { return voiceDelayMs() + (this.settings.voiceLeadMs || 0); }

  /* ----- Controls ----- */

  // Start: first the coach reads the drill out loud ("briefing"), because
  // the screen faces away from him. Then get ready, 3-2-1, go.
  // With a rest first, the drill is read out during the rest instead.
  start() {
    this.paused = false;
    if (this.step().kind === 'rest') {
      this.enterStep();
      this.startClock();
      this.onChange();
      return;
    }
    this.briefing = true;
    Promise.resolve(this.options.before).catch(() => {})
      .then(() => this.briefing && !this.stopped ? speak(this.introText()) : null)
      .catch(() => {}).then(() => {
      if (!this.briefing || this.stopped) return;
      this.briefing = false;
      if (this.paused) { this.needsEnter = true; return; }   // paused during the briefing
      this.enterStep();
      this.startClock();
    });
    this.onChange();
  }

  introText() { return this.drill.name + '. ' + this.drill.cues.join(' '); }

  pause() {
    if (this.finished || this.paused) return;
    this.paused = true;
    if (this.briefing) { this.briefing = false; this.needsEnter = true; }   // skip the rest of the briefing
    stopSpeaking();
    this.onChange();
  }

  resume() {
    if (this.finished) return;
    this.paused = false;
    this.lastTick = Date.now();
    if (this.needsEnter) {            // paused before the drill really began
      this.needsEnter = false;
      this.enterStep();
      this.startClock();
      this.onChange();
      return;
    }
    // Paused during a rest: start the rest again, so he hears the next drill.
    if (this.step().kind === 'rest') this.enterStep();
    // After a pause in a set, give 3 seconds to get set again.
    if (this.step().kind === 'work') {
      this.resumeCountdown = 3000;
      say('Ready.');
    }
    if (!this.timer) this.startClock();
    this.onChange();
  }

  // Stop the clock. keepSpeaking: let the last cue finish (used at the end of a drill).
  stop(keepSpeaking) {
    this.stopped = true;
    clearInterval(this.timer);
    this.timer = null;
    if (!keepSpeaking) stopSpeaking();
  }

  /* ----- Saving and restoring (so an iPadOS restart doesn't lose his place) ----- */

  snapshot() {
    return { drillId: this.drill.id, stepIndex: this.stepIndex, stepElapsed: this.stepElapsed, activeMs: this.activeMs };
  }

  restore(saved) {
    this.stepIndex = Math.min(saved.stepIndex, this.steps.length - 1);
    this.stepElapsed = saved.stepElapsed;
    this.activeMs = saved.activeMs;
    this.paused = true;
    this.startClock();
  }

  /* ----- The clock ----- */

  startClock() {
    clearInterval(this.timer);
    this.lastTick = Date.now();
    this.timer = setInterval(() => this.tick(), 100);
  }

  tick() {
    const now = Date.now();
    const dt = now - this.lastTick;
    this.lastTick = now;
    if (this.paused || this.finished) return;

    if (this.resumeCountdown > 0) {
      this.resumeCountdown -= dt;
      if (this.resumeCountdown <= this.lead && !this.goSaid) {
        this.goSaid = true;
        this.goSound();
      }
      if (this.resumeCountdown <= 0) {
        this.resumeCountdown = 0;
        this.goSaid = false;
      }
      this.onChange();
      return;
    }

    const step = this.step();
    const before = this.stepElapsed;
    this.stepElapsed += dt;
    if (step.kind !== 'rest') this.activeMs += dt;
    if (step.kind === 'work') this.workCues(step, before, this.stepElapsed);
    else if (step.kind !== 'rest') this.countdownCues(step, before, this.stepElapsed);
    // A rest lasts until the coach has finished reading out the next drill.
    if (step.kind === 'rest' && this.restTalking) this.stepElapsed = Math.min(this.stepElapsed, step.ms);
    else if (this.stepElapsed >= step.ms) this.nextStep();
    this.onChange();
  }

  enterStep() {
    const step = this.step();
    this.stepElapsed = 0;
    this.call = null;
    this.nextCallAt = null;
    if (step.kind === 'rest') {
      this.restTalking = true;
      say('Rest. Next up.');
      speak(this.introText()).catch(() => {}).then(() => { this.restTalking = false; });
    }
    if (step.kind === 'ready') say(SIDE_NAMES[step.side] + '. Get ready.');
    if (step.kind === 'switch') say('Switch feet. ' + SIDE_NAMES[step.side] + ' next.');
    if (step.kind === 'work' && !this.goSaid) this.goSound();
    this.goSaid = false;
  }

  // "Go" and "time's up" sounds: the whistle, or spoken words if the
  // whistle is turned off in drills.json ("whistle": false).
  goSound() {
    if (this.settings.whistle) playWhistle().catch(() => sayNow('Go!'));
    else sayNow('Go!');
  }

  // He can't see the screen from the mat, so count the last 3 seconds out
  // loud, then "Go!" (0). Each is said a little early (this.lead).
  countdownCues(step, before, after) {
    [3, 2, 1, 0].forEach((n) => {
      const at = step.ms - n * 1000 - this.lead;
      if (at > 0 && before < at && after >= at) {
        if (n > 0) sayNow(String(n));
        else { this.goSaid = true; this.goSound(); }
      }
    });
  }

  nextStep() {
    if (this.stepIndex >= this.steps.length - 1) {
      this.finished = true;
      this.stop(true);
      if (this.settings.whistle) playWhistle().catch(() => {});
      this.doneSaid = speak('Done.').catch(() => {});   // so a routine can say more after it
      this.onFinish();
      return;
    }
    this.stepIndex += 1;
    this.enterStep();
  }

  // Cues during a set: "ten seconds left", rep counts, and random calls.
  workCues(step, before, after) {
    if (step.reps) {
      // Count each finished rep out loud, a little early (see this.lead).
      const repsDone = Math.floor((after + this.lead) / step.repMs);
      if (repsDone > Math.floor((before + this.lead) / step.repMs) && repsDone >= 1 && repsDone <= step.reps) {
        sayNow(String(repsDone));
      }
    } else if (step.ms >= 25000 && before < step.ms - 10000 - this.lead && after >= step.ms - 10000 - this.lead) {
      say('Ten seconds left.');
      return;
    }

    const calls = this.drill.calls;
    if (!calls) return;
    const [min, max] = calls.everySeconds;
    // First call soon after "Go!" (1 second unless the drill says otherwise).
    const first = calls.firstAfterSeconds !== undefined ? calls.firstAfterSeconds : 1;
    if (this.nextCallAt === null) this.nextCallAt = first * 1000;
    if (after >= this.nextCallAt && step.ms - after > 2000) {
      const list = calls.say || calls.show;
      const options = list.filter((c) => c !== this.call);   // never the same call twice in a row
      this.call = options[Math.floor(Math.random() * options.length)] || list[0];
      if (calls.say) say(this.call);
      this.nextCallAt = after + randomBetween(min, max) * 1000;
    }
  }

  /* ----- What the screen should show ----- */

  view() {
    const step = this.step();
    const remainingMs = Math.max(0, step.ms - this.stepElapsed);
    return {
      kind: step.kind,
      side: step.side,
      sideName: SIDE_NAMES[step.side],
      remainingMs,
      // Reps finished so far: the same number the voice says.
      rep: step.reps ? Math.min(step.reps, Math.floor(this.stepElapsed / step.repMs)) : null,
      reps: step.reps || null,
      call: this.call,
      callIsShown: !!(this.drill.calls && this.drill.calls.show),
      paused: this.paused,
      resting: step.kind === 'rest',
      briefing: !!this.briefing,
      resumeCountdown: this.resumeCountdown,
      finished: this.finished
    };
  }

  // Total reps done, for the event log (rep drills only).
  totalReps() {
    return this.steps
      .filter((s, i) => s.kind === 'work' && s.reps && (i < this.stepIndex || this.finished))
      .reduce((sum, s) => sum + s.reps, 0);
  }
}
