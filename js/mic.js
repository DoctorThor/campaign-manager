// Hands the microphone's sound to js/speak.js, a tenth of a second at a time.
registerProcessor('mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.some = new Float32Array(1600); this.n = 0; }
  process([[sound]]) { for (const v of sound || []) { this.some[this.n++] = v; if (this.n === this.some.length) { this.port.postMessage(this.some); this.n = 0; } } return true; }
});
