const socket = io();

const $ = id => document.getElementById(id);
const screens = ["setup", "lobby", "game"];

let gameCode = null;
let selectedCount = 2;
let myTeamId = null;
let state = null;

function showScreen(name) {
  screens.forEach(s => $(s).classList.toggle("active", s === name));
}

function toast(message) {
  const el = $("errorToast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
}

function teamColor(id) {
  return ["#ff3b5c","#3478ff","#19c37d","#a855f7"][id] || "#fff";
}

document.querySelectorAll(".count").forEach(btn => {
  btn.addEventListener("click", () => {
    selectedCount = Number(btn.dataset.count);
    document.querySelectorAll(".count").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
  });
});

$("createBtn").onclick = () => socket.emit("createGame", { teamCount: selectedCount });

$("joinBtn").onclick = () => {
  if (!gameCode) return toast("Create a game first.");
  const pin = $("joinPin").value.trim();
  if (!pin) return toast("Enter your team PIN.");
  socket.emit("joinGame", {
    code: gameCode,
    pin,
    name: $("joinName").value.trim()
  });
};

$("startBtn").onclick = () => socket.emit("startGame", { code: gameCode });
$("resetBtn").onclick = () => socket.emit("resetGame", { code: gameCode });

$("skipBtn").onclick = () => socket.emit("skip", { code: gameCode });

$("nextBtn").onclick = () => {
  const pin = $("nextPin").value.trim();
  if (!pin) return toast("Enter the next actor's team PIN.");
  socket.emit("actorPin", { code: gameCode, pin });
  $("nextPin").value = "";
};

function renderLobby(s) {
  $("gameCode").textContent = s.code;
  const wrap = $("teamCards");
  wrap.innerHTML = s.teams.map(t => `
    <div class="team-card" style="--team:${t.color}">
      <div class="name">${t.name}</div>
      <div class="pin">${t.pin}</div>
      <div class="status">${t.connected > 0 ? "● Connected" : "○ Waiting to join"}</div>
    </div>
  `).join("");
}

function renderScoreboard(s) {
  $("scoreboard").innerHTML = s.teams.map(t => `
    <div class="score-row">
      <span class="dot" style="background:${t.color}"></span>
      <span class="score-name">${t.name}</span>
      <span class="score-value">${t.score}</span>
    </div>
  `).join("");
}

function renderGuessButtons(s) {
  const opponents = s.teams.filter(t => t.id !== s.actingTeam);
  $("guessButtons").innerHTML = opponents.map(t => `
    <button class="guess-btn" data-team="${t.id}">
      <span class="dot" style="background:${t.color}"></span>
      ${t.name} guessed it!
    </button>
  `).join("");

  document.querySelectorAll(".guess-btn").forEach(btn => {
    btn.onclick = () => {
      socket.emit("guess", { code: gameCode, teamId: Number(btn.dataset.team) });
      document.querySelectorAll(".guess-btn").forEach(b => b.disabled = true);
    };
  });
}

function renderGame(s) {
  const acting = s.teams.find(t => t.id === s.actingTeam);
  $("roundNo").textContent = s.round;
  $("actingLabel").textContent = acting ? `${acting.name} is acting` : "Act it!";
  $("phaseBadge").textContent = s.phase === "acting" ? "ACTING" : "ROUND OVER";
  $("scoreboard").innerHTML = s.teams.map(t => `
    <div class="score-row">
      <span class="dot" style="background:${t.color}"></span>
      <span class="score-name">${t.name}</span>
      <span class="score-value">${t.score}</span>
    </div>
  `).join("");

  const m = s.movie;
  if (m) {
    $("movieTitle").textContent = m.title;
    $("movieYear").textContent = m.year || "TELUGU";
    const img = $("moviePoster");
    const fallback = $("noPoster");
    if (m.poster) {
      img.src = m.poster;
      img.style.display = "block";
      fallback.style.display = "none";
    } else {
      img.style.display = "none";
      fallback.style.display = "grid";
    }
  }

  if (s.phase === "acting") {
    $("guessPanel").classList.remove("hidden");
    $("roundOver").classList.add("hidden");
    $("actorHint").textContent = "Actor view — keep this screen away from the guessing teams.";
    renderGuessButtons(s);
  } else {
    $("guessPanel").classList.add("hidden");
    $("roundOver").classList.remove("hidden");
    const winner = s.winner == null ? null : s.teams.find(t => t.id === s.winner);
    $("resultIcon").textContent = winner ? "🏆" : "⏭️";
    $("resultTitle").textContent = winner ? `${winner.name} gets the point!` : "Movie skipped";
    $("resultText").textContent = winner
      ? `${winner.name} was first to guess correctly.`
      : "No point awarded this round.";
  }
}

socket.on("connect", () => {
  $("connection").textContent = "● Connected";
  $("connection").className = "connection online";
});

socket.on("disconnect", () => {
  $("connection").textContent = "● Offline";
  $("connection").className = "connection offline";
});

socket.on("created", data => {
  gameCode = data.code;
  $("gameCode").textContent = data.code;
  showScreen("lobby");
  toast(`Game ${data.code} created!`);
});

socket.on("joined", data => {
  myTeamId = data.teamId;
  $("joinPin").value = "";
  toast(`Joined Team ${data.teamId + 1}`);
});

socket.on("state", s => {
  state = s;
  gameCode = s.code;

  if (s.phase === "lobby") {
    renderLobby(s);
    showScreen("lobby");
  } else {
    renderGame(s);
    showScreen("game");
  }
});

socket.on("errorMessage", msg => toast(msg));
