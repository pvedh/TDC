const path = require("path");
const crypto = require("crypto");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
require("dotenv").config();

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
const TMDB_TOKEN = (process.env.TMDB_ACCESS_TOKEN || "").trim();
const TMDB_API_KEY = (process.env.TMDB_API_KEY || "").trim();

const TEAM_COLORS = ["#ff3b5c", "#3478ff", "#19c37d", "#a855f7"];
const TEAM_NAMES = ["Team 1", "Team 2", "Team 3", "Team 4"];
const TEAM_PINS = ["111", "222", "333", "444"];

const TELUGU_MOVIES = [
  "Jersey", "Eega", "RRR", "Baahubali: The Beginning", "Baahubali 2: The Conclusion",
  "Rangasthalam", "Goodachari", "Evaru", "Dookudu", "Athadu", "Jalsa", "Kushi",
  "Mirchi", "Sita Ramam", "Pelli Choopulu", "Arjun Reddy", "Oopiri", "Magadheera",
  "Sye", "Vedam", "Manam", "Ala Vaikunthapurramuloo", "Pushpa: The Rise",
  "Karthikeya 2", "Mathu Vadalara", "Agent Sai Srinivasa Athreya", "Happy Days",
  "Dasara", "DJ: Duvvada Jagannadham", "Nenokkadine", "Fidaa", "Mahanati",
  "Pellichoopulu", "Brochevarevarura", "C/O Kancharapalem", "Khaleja", "Pokiri",
  "Leader", "Prasthanam", "Gabbar Singh", "Julayi", "Race Gurram", "Temper",
  "Rangasthalam", "Tholi Prema", "Ye Maaya Chesave", "Bommarillu", "Orange",
  "Athadu", "Nuvvostanante Nenoddantana", "Manmadhudu", "Okkadu", "Simhadri",
  "Tagore", "Indra", "Shankar Dada MBBS", "Nannaku Prematho", "A Aa", "Jai Lava Kusa",
  "Bharat Ane Nenu", "Maharshi", "Sarileru Neekevvaru", "Akhanda", "Veera Simha Reddy",
  "Waltair Veerayya", "Hi Nanna", "Tillu Square", "Devara: Part 1", "Hanu-Man",
  "Major", "Sarkaru Vaari Paata", "Virupaksha", "Kushi", "Dasara", "Agent",
  "Ante Sundaraniki", "Shyam Singha Roy", "Vikramarkudu", "Evaru", "Khaidi",
  "Jaanu", "Nani's Gang Leader", "Jersey", "V", "Tuck Jagadish", "Good Luck Sakhi"
];

const games = new Map();

function makeGameCode() {
  let code;
  do {
    code = Math.floor(100000 + Math.random() * 900000).toString();
  } while (games.has(code));
  return code;
}

function publicState(game) {
  return {
    code: game.code,
    teamCount: game.teamCount,
    teams: game.teams.map(t => ({ ...t })),
    round: game.round,
    actingTeam: game.actingTeam,
    phase: game.phase,
    winner: game.winner,
    movie: game.phase === "acting" && game.movie ? {
      title: game.movie.title,
      year: game.movie.year,
      poster: game.movie.poster,
      backdrop: game.movie.backdrop
    } : null
  };
}

function broadcast(game) {
  io.to(game.code).emit("state", publicState(game));
}

function randomMovieName(game) {
  const available = TELUGU_MOVIES.filter(m => !game.usedMovies.has(m));
  const pool = available.length ? available : TELUGU_MOVIES;
  const name = pool[Math.floor(Math.random() * pool.length)];
  game.usedMovies.add(name);
  return name;
}

async function findMovie(title) {
  if (!TMDB_TOKEN && !TMDB_API_KEY) {
    console.warn("TMDB credentials missing. Add TMDB_ACCESS_TOKEN or TMDB_API_KEY to .env");
    return { title, year: "", poster: "", backdrop: "" };
  }

  const url = new URL("https://api.themoviedb.org/3/search/movie");
  url.searchParams.set("query", title);
  url.searchParams.set("language", "en-US");
  url.searchParams.set("region", "IN");
  url.searchParams.set("include_adult", "false");
  url.searchParams.set("page", "1");

  const headers = { accept: "application/json" };
  if (TMDB_TOKEN) {
    headers.Authorization = `Bearer ${TMDB_TOKEN}`;
  } else {
    url.searchParams.set("api_key", TMDB_API_KEY);
  }

  const response = await fetch(url, { headers });
  const body = await response.text();
  if (!response.ok) throw new Error(`TMDB ${response.status}: ${body.slice(0, 300)}`);

  const data = JSON.parse(body);
  const normalized = title.toLowerCase().trim();
  const result =
    data.results?.find(m => m.original_language === "te" && (m.title || "").toLowerCase().trim() === normalized) ||
    data.results?.find(m => (m.title || "").toLowerCase().trim() === normalized) ||
    data.results?.find(m => m.original_language === "te") ||
    data.results?.[0];

  if (!result) {
    console.warn(`TMDB returned no movie for: ${title}`);
    return { title, year: "", poster: "", backdrop: "" };
  }

  console.log(`TMDB OK: ${title} -> ${result.title} | poster_path=${result.poster_path || "NONE"}`);

  return {
    title: result.title || title,
    year: result.release_date ? result.release_date.slice(0, 4) : "",
    poster: result.poster_path ? `https://image.tmdb.org/t/p/w780${result.poster_path}` : "",
    backdrop: result.backdrop_path ? `https://image.tmdb.org/t/p/w1280${result.backdrop_path}` : ""
  };
}
async function startRound(game, actingTeam) {
  game.round += 1;
  game.actingTeam = actingTeam;
  game.phase = "acting";
  game.winner = null;
  game.firstGuessAt = null;

  const title = randomMovieName(game);
  try {
    game.movie = await findMovie(title);
  } catch (err) {
    console.error("TMDB lookup failed:", err.message);
    game.movie = { title, year: "", poster: "", backdrop: "" };
  }

  broadcast(game);
}

io.on("connection", socket => {
  socket.on("createGame", ({ teamCount }) => {
    const count = Math.max(2, Math.min(4, Number(teamCount) || 3));
    const code = makeGameCode();

    const game = {
      code,
      teamCount: count,
      teams: Array.from({ length: count }, (_, i) => ({
        id: i,
        name: TEAM_NAMES[i],
        pin: TEAM_PINS[i],
        color: TEAM_COLORS[i],
        score: 0,
        connected: 0
      })),
      round: 0,
      actingTeam: null,
      phase: "lobby",
      winner: null,
      movie: null,
      usedMovies: new Set(),
      firstGuessAt: null,
      sockets: new Map()
    };

    games.set(code, game);
    socket.join(code);
    socket.emit("created", { code, teams: game.teams.map(t => ({ id: t.id, name: t.name, pin: t.pin, color: t.color })) });
    broadcast(game);
  });

  socket.on("joinGame", ({ code, pin, name }) => {
    const game = games.get(String(code || "").trim());
    if (!game) return socket.emit("errorMessage", "Game code not found.");
    const team = game.teams.find(t => t.pin === String(pin).trim());
    if (!team) return socket.emit("errorMessage", "Wrong team PIN.");

    socket.join(game.code);
    socket.data.gameCode = game.code;
    socket.data.teamId = team.id;
    socket.data.name = name || team.name;
    game.sockets.set(socket.id, team.id);
    team.connected += 1;

    socket.emit("joined", { teamId: team.id, gameCode: game.code });
    broadcast(game);
  });

  socket.on("startGame", async ({ code }) => {
    const game = games.get(String(code));
    if (!game) return;
    if (game.phase !== "lobby") return;
    await startRound(game, 0);
  });

  socket.on("actorPin", async ({ code, pin }) => {
    const game = games.get(String(code));
    if (!game) return socket.emit("errorMessage", "Game not found.");

    const team = game.teams.find(t => t.pin === String(pin).trim());
    if (!team) return socket.emit("errorMessage", "Wrong team PIN.");

    if (game.phase === "lobby") {
      await startRound(game, team.id);
      return;
    }

    if (game.phase !== "roundOver") {
      return socket.emit("errorMessage", "The current round is still active.");
    }

    await startRound(game, team.id);
  });

  socket.on("guess", ({ code, teamId }) => {
    const game = games.get(String(code));
    if (!game || game.phase !== "acting") return;

    const guessingTeam = Number(teamId);
    if (!Number.isInteger(guessingTeam)) return;
    if (guessingTeam === game.actingTeam) return;
    if (game.firstGuessAt) return;

    const team = game.teams.find(t => t.id === guessingTeam);
    if (!team) return;

    game.firstGuessAt = Date.now();
    team.score += 1;
    game.winner = guessingTeam;
    game.phase = "roundOver";
    broadcast(game);
  });

  socket.on("skip", ({ code }) => {
    const game = games.get(String(code));
    if (!game || game.phase !== "acting") return;
    game.phase = "roundOver";
    game.winner = null;
    broadcast(game);
  });

  socket.on("resetGame", ({ code }) => {
    const game = games.get(String(code));
    if (!game) return;
    game.teams.forEach(t => t.score = 0);
    game.round = 0;
    game.actingTeam = null;
    game.phase = "lobby";
    game.winner = null;
    game.movie = null;
    game.usedMovies.clear();
    broadcast(game);
  });

  socket.on("disconnect", () => {
    const code = socket.data.gameCode;
    const teamId = socket.data.teamId;
    const game = games.get(code);
    if (!game) return;
    const team = game.teams.find(t => t.id === teamId);
    if (team) team.connected = Math.max(0, team.connected - 1);
    game.sockets.delete(socket.id);
    broadcast(game);
  });
});

app.get("/health", (_, res) => res.json({ ok: true }));

// Safe TMDB diagnostic endpoint. It never returns your credentials.
app.get("/api/tmdb-test", async (_, res) => {
  if (!TMDB_TOKEN && !TMDB_API_KEY) {
    return res.status(500).json({ ok: false, error: "No TMDB_ACCESS_TOKEN or TMDB_API_KEY found in .env" });
  }
  try {
    const url = new URL("https://api.themoviedb.org/3/search/movie");
    url.searchParams.set("query", "Waltair Veerayya");
    url.searchParams.set("language", "en-US");
    url.searchParams.set("region", "IN");
    url.searchParams.set("include_adult", "false");
    url.searchParams.set("page", "1");
    const headers = { accept: "application/json" };
    const authMethod = TMDB_TOKEN ? "read_access_token" : "api_key";
    if (TMDB_TOKEN) headers.Authorization = `Bearer ${TMDB_TOKEN}`;
    else url.searchParams.set("api_key", TMDB_API_KEY);

    const response = await fetch(url, { headers });
    const body = await response.text();
    if (!response.ok) {
      return res.status(500).json({ ok: false, authMethod, tmdbStatus: response.status, tmdbResponse: body.slice(0, 500) });
    }
    const data = JSON.parse(body);
    const result = data.results?.find(m => m.original_language === "te") || data.results?.[0];
    return res.json({
      ok: true,
      authMethod,
      results: data.results?.length || 0,
      matchedTitle: result?.title || null,
      language: result?.original_language || null,
      posterPath: result?.poster_path || null,
      posterUrl: result?.poster_path ? `https://image.tmdb.org/t/p/w780${result.poster_path}` : null
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});
server.listen(PORT, () => {
  console.log(`Telugu Dumb Charades running at http://localhost:${PORT}`);
  console.log(`TMDB auth: ${TMDB_TOKEN ? "READ ACCESS TOKEN" : TMDB_API_KEY ? "API KEY" : "MISSING"}`);
});
