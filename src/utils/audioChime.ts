/**
 * Synthesizes a Swedish railway station announcement chime ("Plong-Plang-Pling")
 * using standard browser Web Audio API (no external audio files needed).
 */
export function playSwedishStationChime(): void {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    // Classic 3-note melodic train chime (F5 -> A5 -> C6 or similar warm bell chime)
    const notes = [
      { freq: 587.33, time: 0.0, duration: 0.45 }, // D5
      { freq: 739.99, time: 0.35, duration: 0.45 }, // F#5
      { freq: 880.00, time: 0.70, duration: 0.8 },  // A5
    ];

    notes.forEach((note) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, ctx.currentTime + note.time);

      // Warm harmonic overtone
      const oscHarmonic = ctx.createOscillator();
      const gainHarmonic = ctx.createGain();
      oscHarmonic.type = 'triangle';
      oscHarmonic.frequency.setValueAtTime(note.freq * 2, ctx.currentTime + note.time);

      gain.gain.setValueAtTime(0, ctx.currentTime + note.time);
      gain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + note.time + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + note.time + note.duration);

      gainHarmonic.gain.setValueAtTime(0, ctx.currentTime + note.time);
      gainHarmonic.gain.linearRampToValueAtTime(0.08, ctx.currentTime + note.time + 0.04);
      gainHarmonic.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + note.time + note.duration * 0.7);

      osc.connect(gain);
      oscHarmonic.connect(gainHarmonic);
      gain.connect(ctx.destination);
      gainHarmonic.connect(ctx.destination);

      osc.start(ctx.currentTime + note.time);
      osc.stop(ctx.currentTime + note.time + note.duration);
      oscHarmonic.start(ctx.currentTime + note.time);
      oscHarmonic.stop(ctx.currentTime + note.time + note.duration);
    });
  } catch (err) {
    // Audio context may be restricted before user gesture
    console.debug('Audio chime notification silenced:', err);
  }
}
