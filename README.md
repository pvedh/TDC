# Telugu Dumb Charades

A realtime 2–4 team Telugu movie dumb-charades game.

## Features

- 2, 3 or 4 teams
- Team PINs: 111, 222, 333, 444
- Six-digit game code for a shared game room
- Realtime Socket.IO synchronization
- First opposing team to press the guess button gets +1
- Telugu movie poster and title for the acting player
- Live scoreboard
- Skip and next-round controls
- Responsive cinematic UI
- TMDB integration with server-side Bearer token

## Requirements

- Node.js 18+ recommended
- A TMDB API Read Access Token

TMDB API documentation:
https://developer.themoviedb.org/docs/getting-started

## Run locally

1. Install dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env`.

3. Put your TMDB API Read Access Token in `.env`:

```env
TMDB_ACCESS_TOKEN=your_token_here
PORT=3000

# Or, if you only have the TMDB API Key:
# TMDB_API_KEY=your_api_key_here
```

4. Start:

```bash
npm start
```

5. Open:

http://localhost:3000

## Multiplayer

The host creates a game and gets a six-digit game code.

Each team uses that same game code with its team PIN:

- Team 1 → 111
- Team 2 → 222
- Team 3 → 333
- Team 4 → 444

The actor can enter the acting team's PIN to start/reveal a round. The other teams use the guess buttons. Socket.IO ensures the first accepted guess is the only scoring guess for that round.

## TMDB attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.

If you use TMDB data/images, follow the current TMDB API terms and attribution requirements.


## Poster troubleshooting

The server now accepts either a TMDB API Read Access Token (`TMDB_ACCESS_TOKEN`) or the TMDB API Key (`TMDB_API_KEY`). The read access token is preferred.

Open `http://localhost:3000/api/tmdb-test` while the server is running. A successful response includes both `matchedTitle` and `posterUrl`.

When a round starts, the terminal also logs `TMDB OK: ... | poster_path=...`. If `poster_path=NONE`, TMDB found the movie but that particular result has no poster. If the lookup fails, the terminal shows the HTTP status and TMDB response.
