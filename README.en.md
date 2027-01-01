# PartyForge 🎭

A scheduling and party-matching board for murder-mystery (剧本杀) game shops: scripts, rooms, game masters (DMs), sessions and waitlisted guests in one page, with automatic conflict and shortfall alerts.

**Live**: https://jk1186439-dotcom.github.io/partyforge-studio/

## Features
- Double conflict guards: room clashes, DM double-booking (including turnover time), room capacity, overbooking, DM daily session caps
- Session status at a glance: filling (how many short) / ready / full, with a seat-dot display
- Waitlist matching: register waiting parties and get exact-fit combinations for short sessions
- Money view: expected vs full-house revenue, margin after DM fee and room cost, break-even players, deposits collected
- Free-slot hints for a chosen script/room/DM; copy-ready group announcement text; CSV export, JSON backup/import, print
- Offline-first PWA, zero dependencies, no signup; data stays in your browser

## Notes
Demo data is fictional. This tool does not process payments or connect to booking platforms. Back up via JSON export before switching devices.

## Development
`core.js` is pure logic shared by browser and Node; run `node test.js`. MIT licensed.
