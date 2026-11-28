# Sound Sling

Open Games → Sound Sling, or `/games?challenge=sound-sling` while signed in.

Drag from the orb, pull backward, then release. Arrow keys change the launch components; Space launches, Escape cancels, R resets. The on-screen sliders offer an alternative. Each stage allows three launches. Returning a drag to the orb spends no shot. Retry restores the authored arrangement.

Solutions: Soundcheck rewards a direct arc onto the case light. Echo Wall rewards a descending shot onto the luminous panel, reflecting upward into the raised light. Encore rewards a shot into the cabinet stack; moving cabinets can strike both lights.

Deterministic regression launch components (horizontal, vertical): Soundcheck `(38,-60)`, Echo Wall `(69,-28)`, Encore `(35,-60)`. Each clears in one shot; scores are 200, 200, 300. These are fixture values, not extra player controls. Both runtimes integrate at 120 Hz, round to 0.001 after updates, resolve panel → props → cabinet transfers → targets, and end a shot after at most 720 steps. The same bounded integer launches drive preview, play and replay.

Browser tests: `npm test -- --run src/test/soundSling.test.ts src/test/games.test.ts`.
Backend tests: `.venv/Scripts/python.exe -m pytest tests/test_sound_sling.py -q`.

Connected checks: clear each stage from the hub, confirm the server's profile-point message, return/reload and inspect unlocked stages. Repeat the same session submission and confirm profile points do not increase. Disconnect when finishing, reload, reconnect, and use Retry saving finished attempt; the per-user local record is retained before sending the request. Progress and rewards use the existing transactional game session ledger and repeat caps. Puzzle score is separate from profile reward points.

Graphics are original canvas/vector artwork; the supplied MusicInsta logo is used by the stage header. No external artwork service is required.
