# One More Floor

Open Games → **5. One More Floor**, or `/games?challenge=one-more-floor` while signed in.

Listen and watch the violet triangle and pink circle, wait for the four-count, then repeat with **F / J** or the two touch pads. Holds do not repeat. Wrong pads, extra presses and missing notes fail the committed phrase. At the elevator, Preview is free; Bank closes the run; One More Floor commits the next phrase. Floor 8 banks automatically.

## Music and charts

“After Hours Ascent” is an original eight-layer procedural composition in A minor at **100 BPM**. The source composition, timbres, envelope scheduling and loop arrangement are in `src/lib/games/floorAudio.ts`. Visual game assets are original CSS/vector elements; MusicInsta branding uses the supplied universe logo. No third-party songs or samples are required.

Ruleset/chart version: **one-more-floor-v1**. A quarter note is 600 ms. Every chart uses a ±140 ms inclusive window, smaller than half the fastest 300 ms interval. The order is consumed exactly once, including alternating offbeat notes. Calibration is applied to each timestamp before submission, using the Piano input-offset preference. Music, cues, timing guide, and input timestamps use the same Web Audio clock.

| Floor | Pad sequence (triangle=F, circle=J) | Beat offsets | Clear | Total |
|---|---|---|---:|---:|
| Mic Check | F J F J | 0 1 2 3 |120|120|
| Brass Room | J F J F | 0 1 2 3 |120|240|
| String Room | F F J J | 0 1 2 3 |120|360|
| Mix Room | F J J F | 0 1 2 3 |120|480|
| Keys Room | F J F J | 0 1 2.5 3 |160|640|
| Guitar Room | J F J F | 0 .5 2 3 |200|840|
| Drum Room | F J F J F J | 0 .5 1 2.5 3 3.5 |240|1080|
| Rooftop | F J F J F F F J | 0 1 2 3 4 4.5 5 5.5 |320|1400|

Each teaching phrase lasts through the last note plus one beat, followed by a four-beat count-in. The response has the same duration. Muting preserves cues, flashes, shapes, count-in and timing guide. Backgrounding suspends audio and input. Resuming a committed response adds a fresh count-in and preserves the already-recorded notes and elapsed phrase position. Browser refresh restores the server phase and a per-user local partial response. Interrupted previews return to the same offer.

## Server authority and recovery

The API lives in `app/routes/games.py`; charts and judgment live in `app/services/one_more_floor.py` in the backend repository.

- `GET /games/floor/state`: restore authoritative run and retry pending settlement.
- `POST /games/floor/run`: create or recover a current run.
- `POST /games/floor/action`: reply, bank or climb with session ID, expected revision, ruleset version and unique request ID.

Firestore transactions serialize decisions. A duplicate action ID returns the saved state, while a stale competing decision is rejected. The existing transactional session ledger settles profile points and promotional milestones once. A closed run cannot reopen. A lost settlement response is recovered by loading current state. Browser pending actions are saved before sending and can be retried. Run score, profile points, and promotional credits remain separate.

The server owns floor, phase, unbanked amount, highest clear, chart version and final settlement. Floor 4 offers **480** to bank or **+160** to climb. Losing Floor 5 forfeits that run's **480**, never a prior bank. Floor 8 settles **1,400** automatically. These routes use the existing server-only game collections; no broader client Firestore permissions are needed.

## Reproduce checks

Frontend: `npm test -- --run` and `npm run build`.

Backend: `.venv/Scripts/python.exe -m pytest tests/test_one_more_floor.py tests/test_floor_routes.py tests/test_sound_sling.py tests/test_memory_heist_v2.py tests/test_flappy_v2.py tests/test_musicinsta_piano.py tests/test_release_v2.py -q`.

Focused tests cover all eight chart fixtures and timing boundaries, totals, wrong/extra/missing taps, incompatible inputs, two free Floor 5 previews, double taps, competing bank/climb revisions, repeated settlement, a lost bank response, offline retry preservation, held-key repeats, and an interrupted committed response with earlier notes intact. Route tests exercise the actual handlers with a deterministic in-memory Firestore adapter; live service tests remain distinct from those tests.

## Live verification — 29 November 2026

- Entered through the deployed Games hub and cleared all eight floors through the real keyboard controls, including muted play.
- At Floor 4, confirmed 480 unbanked and +160; played Floor 5's free preview twice; reloaded and recovered the same offer.
- Banked 480 and received the server-confirmed 148 profile points under the existing reward policy.
- In a separate run, missed committed Floor 5 and lost 480; the previous profile balance remained exactly 2,484.
- Completed the rooftop: 1,400 auto-banked, 180 profile points awarded, and the existing 2,500-point image-credit milestone triggered. Reload and subsequent losses preserved 2,664 profile points and two image credits.
- Refreshed a committed phrase after the first tap; the three remaining taps cleared it after a fresh count-in, confirming that the first tap was retained.
- Inspected the real Floor 4 layout at desktop and 390×844 portrait dimensions. Screenshots saved as `one-more-floor-floor4.jpg` and `one-more-floor-mobile.jpg` in the Research workspace.
- Final checks: 71 frontend tests, 41 backend game tests, and the production build passed. Pointer-event handling and duplicate suppression were verified in UI tests; physical touchscreen performance and headphone latency remain device checks. Automated pointer clicking was not counted as a successful live phrase clear.

Frontend deployed through Vercel. Backend revision: `musicinsta-ai-00071-dq6`. No new client Firestore rules or secrets are required.
