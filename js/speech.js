/**
 * Curio German Web Speech API Controller
 * Chunked sentence playback with Play/Pause, live progress %,
 * and dynamic reading speed (1.0x, 1.25x, 1.5x).
 */

export class SpeechController {
  constructor(onUpdate) {
    this.onUpdate = onUpdate || (() => {});
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    this.segments = [];
    this.currentIndex = 0;
    this.rate = 1.0;
    this.state = 'idle'; // 'idle' | 'playing' | 'paused'
    this.voice = null;
    this._runToken = 0;

    if (this.supported) {
      this._pickGermanVoice();
      window.speechSynthesis.onvoiceschanged = () => this._pickGermanVoice();
    }
  }

  _pickGermanVoice() {
    if (!this.supported) return;
    const voices = window.speechSynthesis.getVoices() || [];
    const deVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('de'));
    if (deVoices.length === 0) {
      this.voice = null;
      return;
    }
    // Prefer high-quality natural / local German voices
    const preferred =
      deVoices.find((v) => /natural|premium|enhanced|anna|helena|katja|conrad|markus|google deutsch/i.test(v.name)) ||
      deVoices.find((v) => v.lang.toLowerCase() === 'de-de') ||
      deVoices[0];
    this.voice = preferred;
  }

  load(segments = []) {
    this.stop(false);
    this.segments = segments.filter((s) => typeof s === 'string' && s.trim().length > 0);
    this.currentIndex = 0;
    this.state = 'idle';
    this._emit();
  }

  getProgress() {
    if (!this.segments.length) return 0;
    if (this.state === 'idle' && this.currentIndex === 0) return 0;
    return Math.min(100, Math.round((this.currentIndex / this.segments.length) * 100));
  }

  setRate(newRate) {
    const allowed = [1.0, 1.25, 1.5];
    if (!allowed.includes(newRate)) return;
    this.rate = newRate;
    if (this.state === 'playing') {
      // Restart current sentence cleanly at new speed
      this._runToken += 1;
      window.speechSynthesis.cancel();
      this._speakCurrent(this._runToken);
    }
    this._emit();
  }

  togglePlayPause() {
    if (!this.supported || !this.segments.length) return;

    if (this.state === 'playing') {
      this.pause();
    } else if (this.state === 'paused') {
      this.resume();
    } else {
      this.play();
    }
  }

  play() {
    if (!this.supported || !this.segments.length) return;
    if (this.currentIndex >= this.segments.length) {
      this.currentIndex = 0;
    }
    this._runToken += 1;
    window.speechSynthesis.cancel();
    this.state = 'playing';
    this._emit();
    this._speakCurrent(this._runToken);
  }

  pause() {
    if (!this.supported || this.state !== 'playing') return;
    // Cancel and hold currentIndex so pause/resume works reliably across iOS Safari, Chrome & Edge
    this._runToken += 1;
    window.speechSynthesis.cancel();
    this.state = 'paused';
    this._emit();
  }

  resume() {
    if (!this.supported || this.state !== 'paused') return;
    this.play();
  }

  stop(emit = true) {
    this._runToken += 1;
    if (this.supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.currentIndex = 0;
    this.state = 'idle';
    if (emit) this._emit();
  }

  _speakCurrent(token) {
    if (token !== this._runToken) return;
    if (this.currentIndex >= this.segments.length) {
      this.state = 'idle';
      this.currentIndex = 0;
      this._emit({ finished: true });
      return;
    }

    const text = this.segments[this.currentIndex];
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.voice?.lang || 'de-DE';
    if (this.voice) utterance.voice = this.voice;
    utterance.rate = this.rate;
    utterance.pitch = 1.0;

    utterance.onend = () => {
      if (token !== this._runToken || this.state !== 'playing') return;
      this.currentIndex += 1;
      this._emit();
      this._speakCurrent(token);
    };

    utterance.onerror = (err) => {
      if (token !== this._runToken) return;
      if (err?.error === 'interrupted' || err?.error === 'canceled') return;
      // Skip problematic segment or stop gracefully
      this.currentIndex += 1;
      if (this.currentIndex < this.segments.length && this.state === 'playing') {
        this._speakCurrent(token);
      } else {
        this.state = 'idle';
        this._emit();
      }
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      this.state = 'idle';
      this._emit();
    }
  }

  _emit(extra = {}) {
    this.onUpdate({
      supported: this.supported,
      state: this.state,
      rate: this.rate,
      progress: extra.finished ? 100 : this.getProgress(),
      currentIndex: this.currentIndex,
      totalSegments: this.segments.length,
      voiceName: this.voice?.name || 'Deutsch (System)',
      finished: Boolean(extra.finished),
    });
  }
}
