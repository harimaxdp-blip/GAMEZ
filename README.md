# GAMEZ — Party Games Arena

13 games, orey professional theme, ella game-kum background image,
ella game-um host panna mudiyum (room code + invite link + voice chat).
Phone + laptop + ella screen-um responsive.

## Run panna (local)
```powershell
cd C:\PROJECT\GAMES\party-games
npm install
npm run dev
```
Browser-la kaatura link open pannunga (usually http://localhost:5173).

## Deploy (Vercel)
```powershell
git add .
git commit -m "GAMEZ rework: folders, theme, backgrounds, host lobby"
git push
```
Vercel automatic-a deploy pannum. Pudhu link/UI varalana, Vercel project
GAMEZ repo-ku connect aagiruka-nu Settings > Git-la check pannunga.

## Firebase (mukkiyam)
1. Firebase Console > Firestore > Rules: indha project-la irukura
   `firestore.rules` full-a paste panni **Publish** pannunga
   (rooms + invites + voiceRooms ellaam adhuladhaan iruku).
2. Authentication > Settings > Authorized domains: unga Vercel domain add pannunga.
3. Google sign-in enable aagirukanum.

## Folder map (easy access)
```
src/
  App.jsx                  <- routing, navigation, scroll memory
  main.jsx
  platform/                <- platform shell (game illa)
    registry.js            <- ELLA GAME list-um ingadhaan (pudhu game add panna idhu)
    Home.jsx               <- home + games list (background-image cards)
    Lobby.jsx              <- host lobby (ella game-kum)
    Match.jsx              <- online party match screen
    Navbar.jsx  Social.jsx  InvitePanel.jsx  Login.jsx
    theme.css              <- orey design system / theme
  shared/                  <- ella game-um use pandra code
    firebase.js  auth.js  party.js (rooms/invites)  audio.js (sounds)
    partyGames.js          <- online logic collect pandra file
    gridGame.js            <- XOX / Connect Four shared helper
    voice/                 <- mic voice chat (WebRTC)
  games/                   <- ORU GAME = ORU FOLDER
    croc/    Snap Bite 3D (3D engine, teeth, logic ellaam inge)
    uno/     UNO Arena        rps/    RPS Arena
    runner/  Metro Runner     tug/    Tug of War
    math/    Math Duel        water/  Water Fill
    xox/     XOXO logic       four/   Connect Four logic
    memory/  Memory Match logic
    dino/    Dino Run         cards/  Colour Cards
    minis/   Mini Games (10 chinna games)
public/
  images/games/<game>-bg.jpg   <- ella game background image-um
  images/croc-forest-bg.jpg    <- croc 3D forest plate
  draco/                       <- 3D model decoder (optional GLB-kaga)
tools/
  make-backgrounds.py          <- background images marupadiyum generate panna
```

## Pudhu game add panna (future)
1. `src/games/<pudhu-id>/PudhuGame.jsx` (+ `.css`) create pannunga.
   Component props: `{ user, onHome }` — onHome = games list-ku thirumba pogum.
2. Background image: `public/images/games/<pudhu-id>-bg.jpg` (1600x900).
3. `src/platform/registry.js`-la oru entry add pannunga.
4. `src/App.jsx` ARENA_GAMES-la lazy import add pannunga.
Avlodhaan — card, lobby, host room, invite link ellaam automatic.

## Host / multiplayer — unmai nilai
- **Online gameplay sync live:** Snap Bite 3D, XOXO, Connect Four,
  Memory Match (Firestore party room, host + join + moves sync + voice).
- **Host lobby live, gameplay bot/same-device:** UNO, RPS, Tug, Math,
  Water (room code, invite link, members, voice ellaam real;
  online moves sync innum build pannala — lobby-laye clear-a sollum).
- **Host lobby live, gameplay same-device:** Metro Runner, Dino,
  Colour Cards, Mini Games.
- Game mudichu leave panna, **adhe games list, adhe scroll position**-ku
  thirumba varum. Scroll panni adutha game choose pannalam.
- Oru game host panni, leave panni, vera game host pannalam.

## Sound
UI click + game sounds ellaam synth (mp3 illa). Navbar pakkathula /
keela right-la mute button iruku, choice save aagum.

## Update (26 Dec 2026) — clean options, no emoji, full-screen
- Ella game card-layum rendu option dhaan: **Local Multiplayer**
  (same-device / vs bot) and **Online Multiplayer** (host / join room).
- Lobby-la **Start button eppovum keela fixed**; friends list-ku
  search + thani scroll iruku.
- Text / image select panna mudiyaadhu, Ctrl+A block (input-la mattum ok).
- Emoji ellaame remove — ella edathulayum Lucide icons dhaan.
- Mic: orey round button — Join voice / Live (green) / Muted (red).
- Game full-screen (100dvh), game kulla navbar varadhu.
- Click udane action, ella game-um lazy load + prefetch — delay kammi.
