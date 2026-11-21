# Table121 · Classic Card Room sound pack

Created November 20, 2026 with the connected ElevenLabs Creative Studio / Sound Effects tools. Eight distinct cues were generated with four takes each (32 originals). The generator was `eleven_text_to_sound_v2`, which the connector's creation tools accept; its capabilities endpoint also advertises v3. No separate API key was required.

## Deliverables

- Final candidate WAV files: `src/assets/audio/classic-v1/` (repository root).
- Portable audition player, selected cues, all 32 leveled alternates and 32 original MP3s: `artifacts/sound-pack/Table121-Classic-Sound-Pack/`.
- Downloadable ZIP: `artifacts/Table121-Classic-Sound-Pack-v1.zip`.
- Quick preview: `artifacts/sound-pack/Table121-Classic-Sound-Pack/audition-reel.wav`.
- Prompt and source records: `generation-spec.json` and `manifest.json` beside this file. The manifest preserves source generation IDs and hashes, selected takes, trim windows, gain and fades. Raw MP3s remain unchanged.

Open `index.html` in the portable folder after extracting the ZIP. It works offline. Play the pack in sequence, play one cue, or compare takes 1–4. Highlighted takes are provisional technical selections. Preview volume starts at 70%; no audio autoplays. Stop, switching cues, or hiding the page stops the current sequence.

## Cue map

| Cue | Character requested | Selected take | Prepared duration | Suggested trigger |
|---|---|---:|---:|---|
| Shuffle | Gentle paper riffle | 2 | 0.82 s | Once before a new deal |
| Deal | Card slide onto felt | 4 | 0.32 s | A card arrives; avoid excessive overlap during rapid deals |
| Flip | Delicate paper flick | 4 | 0.34 s | Starter or other card turns face up |
| Peg | Small wooden click | 1 | 0.13 s | Peg settles at a new score |
| Your turn | Warm damped brass bell | 2 | 0.66 s | Transition to the local player's turn |
| Turn reminder | Two quiet wooden taps | 1 | 0.43 s | Once near a real turn deadline, or an explicitly defined idle reminder |
| Win | Brief felt-piano cadence | 1 | 1.48 s | Local victory, once per completed game |
| Message/invitation | Soft plucked acoustic note | 3 | 0.52 s | A relevant incoming message or invitation |

The audition reel uses the table order above, with 0.65 seconds of silence between cues. Total length is 9.9 seconds. Prepared files are 44.1 kHz, 16-bit PCM WAV; preparation preserves the decoded channel layout.

## Critique and preparation

An independent critique agent reviewed all 32 decoded files. The raw set scored **7.5/10 for technical readiness**, chiefly because levels varied by about 30 dB and several takes contained substantial trailing silence. It selected takes using transient/decay structure and signal measurements. The reminder selection has two strong events; the win selection has three distinct bursts. These are structural observations, not identification by listening.

Preparation applied the reviewer's per-cue gains and tail-aware trims, with a 2 ms onset fade and a 15 ms final fade for Foley/reminder, or 35 ms for bell/piano/message cues. Quieter bell and piano decays were retained. Alternate takes were leveled using short-window energy with a peak ceiling; exceptionally weak takes have a gain cap so noise is not raised excessively.

The final independent technical assessment is **9.2/10**: no clipping, clean zero-amplitude endings, at least 9.7 dB peak headroom, and less than 0.42 dB mono fold-down loss. The eight final files total 829,432 bytes. See `REVIEW.md` for evidence. Neither agent had a supported way to hear local files during this run. **Realism, tonal character, musical content and repetition comfort are not certified by these measurements.** Audition on the S10e speaker and headphones before accepting the sound direction.

The audition player was checked at 390 and 1100 pixel widths with no horizontal overflow or browser errors. Sequential playback of all eight cues, an alternate take and the Stop control passed. This checks playback mechanics, not audible taste.

## Integration status

All eight local WAV cues are integrated into offline practice and the connected app runtime, replacing the synthesized effects. The first pointer or keyboard interaction unlocks audio and preloads/decodes the pack. The existing shared sound toggle controls both table effects and alerts; separate table-sound and alert controls remain future work.

Playback is capped at three simultaneous voices, with per-cue throttling and stale-start suppression. Muting or backgrounding stops active voices and invalidates pending playback. Initial game/chat/invitation history stays quiet, and the first recovered online snapshot establishes a silent baseline. Incoming chat excludes the local member's own messages. Existing visual cues remain in place.

The reminder is one idle nudge after 30 seconds on an unchanged local action, canceled when the action changes, the table is left or the app becomes inactive. It is not a countdown, forfeit or enforced turn deadline; the connected protocol still has no turn-deadline field.

Subjective listening acceptance on the S10e speaker and headphones remains pending. The technical critique above does not certify realism or repetition comfort, and this integration status does not claim APK installation. A minor follow-up remains: an unrelated table update during a delayed turn cue can cancel that cue.

ElevenLabs workspace: https://elevenlabs.io/app/flows/qUzqWVgSjpyOpk8V85WB
