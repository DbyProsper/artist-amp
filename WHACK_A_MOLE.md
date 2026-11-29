# Whack-a-Mole

Published Games catalogue entry 7: https://artist-amp.vercel.app/games?challenge=whack-a-mole

The original Studio Socket Groove is synthesized with Web Audio: 32 bars in 4/4 at 120 BPM, lasting 64 seconds after a separate four-count. Soundcheck has 8 targets across 8 bars; In the Mix has 32 across 16 bars; Final Chorus has 24 across 8 bars and ends in a four-hit fill. The chart and seed generator are versioned as `whack-a-mole-v1`.

## Controls and scoring

Use pointer presses on the six sockets or A/S/D across the top and J/K/L across the bottom. Anticipation begins 250 ms before a beat. The active window is inclusive from -150 to +180 ms; Perfect is inclusive at ±65 ms and earns 150 total points. Other correct active presses earn 100. Empty presses and misses reset the streak without removing accumulated score. The maximum is 9,600 points, 64 hits, 64 Perfects and a 64 best streak.

Input and animation use the audio timeline. The opening target accepts its early window. Existing Piano input offset and volume preferences initialize calibration. Pause, hidden tabs and audio interruptions freeze the round; resume adds a four-count. Local active checkpoints restore the same seed and resolved inputs after a refresh. Finished submissions remain pending for retry with the same session until acknowledged.

## Implementation

- `src/lib/games/whackEngine.ts`: authored sections, seeded socket generator and replay judge.
- `src/lib/games/whackAudio.ts`: original backing and six channel accents, audio clock, pause and restoration.
- `src/components/games/WhackAMole.tsx` and `whackAMole.css`: live controller, responsive desk, controls and save lifecycle.
- `public/assets/games/whack/`: separately renderable original microphone and catalogue artwork. Desk, rims and feedback are live CSS elements.
- Backend `app/services/whack_a_mole.py` mirrors seed generation and replay. The Games routes validate player, session, ruleset, ordered integer inputs, duration and recomputed score. Existing transactional reward and idempotency rules apply, including finished zero-hit runs.

Backend deployed revision: `musicinsta-ai-00072-psp`. No new credentials or database rules are required.

## Verification

Frontend suite: 90 passing checks. Production build passes. The final targeted backend regression run passed 50 checks across Whack-a-Mole, One More Floor and Sound Sling. Matching frontend/backend fixtures cover the known seed, target counts and adjacency, all-Perfect and all-miss runs, exact timing boundaries, final target, invalid input, duplicate presses and reward replay. Controller checks cover held keys, count-in input suppression, early opening target, empty presses, pause/resume, restored rounds, lost save responses and immediate restart.

Live Chrome checks launched through the Games catalogue: a full round produced 7,150 points, 54/64 hits, 35 Perfects and best streak 36. The server acknowledged 180 profile points. Returning to the hub and refreshing preserved the 7,150 best score and 2,844 profile-point balance. Pause froze the observed timeline at 35,320 ms. A subsequent round restored after refresh and resumed successfully. Keyboard gameplay and live Perfect feedback were observed. Desktop and 390 × 844 portrait layouts were visually inspected; all six sockets and Play fit above navigation.

The perfect 9,600-point run, all-miss qualification, lost-response retry and boundary presses were tested automatically, rather than claimed as manual live runs. Physical phone touch, headphone latency, audible mix quality, reduced-motion device preferences and interruption on real mobile hardware still need device playtesting. Timing values remain the initial shared ruleset tuning pending that testing.

Screenshots saved in `C:/Users/samth/Documents/Research/`: `whack-a-mole-catalogue.jpg`, `whack-a-mole-desktop.jpg`, `whack-a-mole-mobile.jpg`, `whack-a-mole-active.jpg`, and `whack-a-mole-perfect.jpg`.
