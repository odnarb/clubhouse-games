# Independent sound-pack review

Reviewer: sound_pack_critique. Date: 20 November 2026.

## Scope and evidence

All 32 generated MP3 takes were independently decoded using Web Audio. Measurement results are in `measurements.json`; the read-only asset measurement script is `measure.mjs`. The original audio files were not modified. Metrics include duration, sample peak, RMS, 10ms energy envelope, leading/trailing activity, final sample boundary, and peak-region spectral energy.

This is an objective technical review, **not a listening review**. The tools available to this reviewer do not deliver perceived audio for audition. Claims about realism, pleasantness, absence of speech/music, musical taste, and subjective fatigue remain unverified. Spectral measurements and energy bursts are structural evidence, not proof of instrument/material identity.

## Final prepared pack

**9.2/10 for technical preparation and signal hygiene.** This is not an artistic-quality score. The selected eight WAVs were independently remeasured after trimming, gain adjustment and fades; final results are in `final-measurements.json`.

- All eight files decode correctly and contain 16-bit stereo PCM at **44.1kHz**. Total size: **829,432 bytes**. The Web Audio analysis decoded/resampled at 48kHz, so its `sampleRate` field describes the analysis buffer, not the WAV header.
- No full-scale clipping. Peaks span approximately **−20.4 to −9.7dBFS**, retaining at least 9.7dB of measured headroom.
- Every final sample reaches zero. The final 20ms RMS is below −68dBFS for each file, supporting clean boundaries rather than abrupt high-energy cuts.
- Mono fold-down loses **0.001–0.414dB** of RMS; stereo correlation is **0.958–1.000**. No material phase-cancellation problem was found.
- Repeated deal/flip/peg cues have closely grouped peak 10ms RMS (**−28.5 to −29.2dBFS**), while the principal attention cues are about **−22.4 to −24.9dBFS**. This deliberately keeps regular table actions below alerts.
- The reminder retains two separated energetic events; the win cue retains three. These are structural confirmations only, not audible-content claims.

| Final cue | Duration | Peak dBFS | Mono RMS loss |
|---|---:|---:|---:|
| Shuffle | 0.82s | −9.7 | 0.007dB |
| Deal | 0.32s | −16.2 | 0.026dB |
| Flip | 0.34s | −15.5 | 0.027dB |
| Peg | 0.13s | −14.4 | 0.017dB |
| Your turn | 0.66s | −14.5 | 0.414dB |
| Time reminder | 0.43s | −12.4 | 0.271dB |
| Win | 1.48s | −16.2 | 0.017dB |
| Message | 0.52s | −20.4 | 0.001dB |

No further technical asset correction is required by these measurements. Remaining acceptance is actual listening, phone-speaker/headphone balance, repeated-play fatigue and runtime overlap/trigger behavior. The pack is ready for that audition and subsequent integration; it is not claimed to be aurally approved or already wired into the APK.

## Raw-pack findings

Technical readiness before preparation: **7.5/10**. All takes decode; no full-scale clipping was found. However, raw peaks vary from approximately −30dBFS to −0.4dBFS, cues have very different energy levels, and many files contain long unused tails relative to their active sound. Per-cue gain, conservative tail trimming and short fades are warranted before app integration.

The following selections are provisional and based on signal structure. All alternate takes should remain available for the user's actual audition.

| Cue | Selected take | Raw window, seconds | Gain | Evidence |
|---|---|---|---|---|
| Shuffle | shuffle-2.mp3 | 0–0.82 | −1dB | Multiple active bursts across ~0.22–0.68s; longer activity than the near-single-transient first take. |
| Deal | deal-4.mp3 | 0–0.32 | −3dB | Immediate ~0.2s main event; less peak-region high-frequency concentration than takes 2/3. |
| Flip | flip-4.mp3 | 0–0.34 | 0dB | Quick isolated event, useful headroom; less high-frequency concentration than take 2. |
| Peg | peg-1.mp3 | 0–0.13 | −6dB | Immediate compact transient; take 3 is extremely weak, take 4 has delayed/high-frequency-heavy structure. |
| Your turn | turn-2.mp3 | 0–0.66 | +7dB | Single main event, no second strong burst; quiet measured tail extends to ~0.57s. |
| Time reminder | reminder-1.mp3 | 0.03–0.46 | −12dB | Two clearly separated energetic events (~0.06 and 0.30s), unlike the other takes. |
| Win | win-1.mp3 | 0–1.48 | +10dB | Three energetic events; quiet decay extends to ~1.32s and should be retained. |
| Message | message-3.mp3 | 0–0.52 | −2dB | Short initial event with a gradual measured tail and ample headroom. |

Use ~2ms onset fades and ~15ms terminal fades for short Foley. Bells/piano can use 25–35ms fades at the far end of their preserved decay. These windows use quiet tails down to roughly −65dBFS; trimming solely at −50dBFS would remove useful decay.

The suggested gains place frequent-cue peak 10ms energy around −29dBFS, attention cues around −22 to −24dBFS, and retain at least ~9dB of peak headroom. These are provisional mix levels; they do not replace volume-matched listening.

## Listening acceptance still needed

- Compare shuffle/deal/flip/peg for convincing paper and wood character.
- Confirm the turn cue and reminder are distinct without sounding alarm-like.
- Check that the victory cadence feels modest and pleasant rather than theatrical.
- Test repeated card/peg playback for fatigue on the S10e speaker and headphones.
- Verify the absence of unwanted voices, room music, or recognizable borrowed musical phrases.

The sound pack should ship with separate table-sound and attention-cue volume controls, no looping countdown, no playback backlog after reconnect, and no background playback by default. Timed reminders require actual timer/idle-reminder logic and should not imply a deadline that the game does not enforce.
