
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getDatabase,
  ref,
  set,
  get,
  onValue
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

// ======================================
// 1. FIREBASE CONFIGURATION
// ======================================

const firebaseConfig = {
  apiKey: "AIzaSyCZgT-ZPsSqbCFNY5yKxRlNAnH0GwkbroQ",
  authDomain: "yalla-nel3ab-db16d.firebaseapp.com",
  databaseURL: "https://yalla-nel3ab-db16d-default-rtdb.firebaseio.com",
  projectId: "yalla-nel3ab-db16d",
  storageBucket: "yalla-nel3ab-db16d.firebasestorage.app",
  messagingSenderId: "303253529936",
  appId: "1:303253529936:web:a7ff03b1d1afde04d6f855",
  measurementId: "G-928RVS94EJ"
};

// ======================================
// 2. INITIALIZE FIREBASE
// ======================================

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

let currentUser = null;
let activeRoomCode = null;
let playersListener = null;

const authReady = new Promise((resolve, reject) => {
  let loginStarted = false;
  let finished = false;
  let unsubscribe = () => {};

  const complete = (user) => {
    if (finished) return;
    finished = true;
    currentUser = user;
    unsubscribe();
    resolve(user);
  };

  unsubscribe = onAuthStateChanged(auth, async (user) => {
    if (user) {
      complete(user);
      return;
    }

    if (!loginStarted && !finished) {
      loginStarted = true;

      try {
        const credential = await signInAnonymously(auth);
        complete(credential.user);
      } catch (error) {
        if (!finished) {
          finished = true;
          unsubscribe();
          reject(error);
        }
      }
    }
  });
});

// ======================================
// 3. HELPER FUNCTIONS
// ======================================

function getPlayerName() {
  const name = prompt("اكتب اسمك داخل اللعبة:");

  if (name === null) return null;

  const cleanName = name.trim();

  if (cleanName.length < 2 || cleanName.length > 20) {
    alert("الاسم يجب أن يكون من حرفين إلى 20 حرفًا.");
    return null;
  }

  return cleanName;
}

function generateRoomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function showError(error) {
  console.error("YALLA NEL3AB ERROR:", error);

  if (
    error.code === "PERMISSION_DENIED" ||
    error.code === "PERMISSION_DENIED:"
  ) {
    alert("تم رفض العملية من Firebase. راجع قواعد قاعدة البيانات.");
  } else if (error.code === "auth/network-request-failed") {
    alert("لا يوجد اتصال بالإنترنت. حاول مرة أخرى.");
  } else if (error.code === "auth/operation-not-allowed") {
    alert("يجب تفعيل Anonymous من Firebase Authentication.");
  } else {
    alert("حدث خطأ: " + error.message);
  }
}

// ======================================
// 4. ONLINE PLAYERS PANEL
// ======================================

function createPlayersPanel() {
  let panel = document.getElementById("onlinePlayers");

  if (panel) return panel;

  panel = document.createElement("section");
  panel.id = "onlinePlayers";

  panel.style.cssText = `
    margin: 25px auto;
    padding: 20px;
    max-width: 500px;
    background: #171717;
    color: white;
    border: 1px solid #444;
    border-radius: 15px;
    direction: rtl;
  `;

  const title = document.createElement("h3");
  title.textContent = "اللاعبون في الغرفة";

  const code = document.createElement("p");
  code.id = "activeRoomCode";

  const list = document.createElement("ul");
  list.id = "playersList";
  list.style.cssText = "list-style: none; padding: 0;";

  panel.append(title, code, list);

  const roomSection = document.querySelector(".room-actions");

  if (roomSection) {
    roomSection.insertAdjacentElement("afterend", panel);
  } else {
    document.body.appendChild(panel);
  }

  return panel;
}

// ======================================
// 5. LISTEN TO PLAYERS
// ======================================

function listenToPlayers(roomCode) {
  if (playersListener) {
    playersListener();
    playersListener = null;
  }

  createPlayersPanel();

  document.getElementById("activeRoomCode").textContent =
    "كود الغرفة: " + roomCode;

  const playersRef = ref(db, `rooms/${roomCode}/players`);

  playersListener = onValue(
    playersRef,
    (snapshot) => {
      const players = snapshot.val() || {};
      const list = document.getElementById("playersList");

      list.replaceChildren();

      Object.values(players).forEach((player) => {
        const item = document.createElement("li");

        item.textContent = "👤 " + player.name;
        item.style.cssText = `
          padding: 10px;
          margin: 8px 0;
          background: #292929;
          border-radius: 8px;
        `;

        list.appendChild(item);
      });

      if (Object.keys(players).length === 0) {
        list.textContent = "لا يوجد لاعبون حاليًا.";
      }
    },
    showError
  );
}

// ======================================
// 6. CREATE ROOM
// ======================================

async function createRoom() {
  try {
    await authReady;

    const name = getPlayerName();
    if (!name) return;

    let roomCode;
    let created = false;

    for (let attempt = 0; attempt < 5; attempt++) {
      roomCode = generateRoomCode();

      const roomRef = ref(db, `rooms/${roomCode}/host`);

      try {
        await set(roomRef, currentUser.uid);
        created = true;
        break;
      } catch (error) {
        if (error.code !== "PERMISSION_DENIED") {
          throw error;
        }
      }
    }

    if (!created) {
      throw new Error("تعذر إنشاء كود غرفة متاح. حاول مرة أخرى.");
    }

    await set(
      ref(db, `rooms/${roomCode}/status`),
      "waiting"
    );

    await set(
      ref(db, `rooms/${roomCode}/createdAt`),
      Date.now()
    );

    await set(
      ref(db, `rooms/${roomCode}/players/${currentUser.uid}`),
      {
        name: name,
        joinedAt: Date.now()
      }
    );

    activeRoomCode = roomCode;

    document.getElementById("roomCode").value = roomCode;

    listenToPlayers(roomCode);

    alert(
      "تم إنشاء الغرفة بنجاح! 🎉\n\nكود الغرفة: " +
      roomCode +
      "\n\nأرسل الكود لأصدقائك."
    );

  } catch (error) {
    showError(error);
  }
}

// ======================================
// 7. JOIN ROOM
// ======================================

async function joinRoom() {
  try {
    await authReady;

    const input = document.getElementById("roomCode");
    const roomCode = input.value.trim();

    if (!/^\d{6}$/.test(roomCode)) {
      alert("من فضلك أدخل كود الغرفة المكون من 6 أرقام.");
      return;
    }

    if (activeRoomCode === roomCode) {
      alert("أنت موجود بالفعل في هذه الغرفة.");
      return;
    }

    const name = getPlayerName();
    if (!name) return;

    await set(
      ref(db, `rooms/${roomCode}/players/${currentUser.uid}`),
      {
        name: name,
        joinedAt: Date.now()
      }
    );

    // Confirm that the room can now be read.
    const roomSnapshot = await get(
      ref(db, `rooms/${roomCode}`)
    );

    if (!roomSnapshot.exists()) {
      throw new Error("الغرفة غير موجودة.");
    }

    activeRoomCode = roomCode;

    listenToPlayers(roomCode);

    alert("تم الانضمام إلى الغرفة بنجاح! 🎮");

  } catch (error) {
    if (
      error.code === "PERMISSION_DENIED" ||
      error.code === "PERMISSION_DENIED:"
    ) {
      alert(
        "تعذر الانضمام. تأكد من صحة الكود وأن الغرفة ما زالت مفتوحة."
      );
    } else {
      showError(error);
    }
  }
}

// ======================================
// 8. CONNECT BUTTONS
// ======================================

document.getElementById("createRoom")
  .addEventListener("click", createRoom);

document.getElementById("joinRoom")
  .addEventListener("click", joinRoom);

// ======================================
// 9. CONNECTION STATUS
// ======================================

authReady
  .then(() => {
    console.log("YALLA NEL3AB: Firebase connected");
    console.log("Anonymous user:", currentUser.uid);
  })
  .catch((error) => {
    console.error("Firebase login failed:", error);
    alert("تعذر تسجيل الدخول. تأكد من الإنترنت وإعدادات Firebase.");
  });

// ======================================
// 10. WHO IS MOST LIKELY GAME
// ======================================

const whoQuestions = [
  "مين فينا أكتر واحد بيتأخر؟",
  "مين فينا ممكن يضحك في وقت غلط؟",
  "مين فينا بيصرف فلوسه بسرعة؟",
  "مين فينا ممكن يبقى مشهور؟",
  "مين فينا أكتر واحد بيحب النوم؟",
  "مين فينا بيحكي أسرار أصحابه؟",
  "مين فينا ممكن ينسى عيد ميلاد صاحبه؟",
  "مين فينا أكتر واحد عصبي؟",
  "مين فينا ممكن يسافر من غير تخطيط؟",
  "مين فينا أكتر واحد بيحب الأكل؟"
];

let whoGameListener = null;
let whoPlayersListener = null;

let whoGameData = {};
let whoPlayers = {};
let whoHostUid = null;

let whoGamePanel = null;

function createWhoGamePanel() {
  let panel = document.getElementById("whoGamePanel");

  if (panel) return panel;

  panel = document.createElement("section");
  panel.id = "whoGamePanel";
  panel.className = "who-game";

  const playersPanel = document.getElementById("onlinePlayers");

  if (playersPanel) {
    playersPanel.insertAdjacentElement("afterend", panel);
  } else {
    document.querySelector(".room-actions")
      ?.insertAdjacentElement("afterend", panel);
  }

  return panel;
}

function openWhoGame() {
  if (!activeRoomCode || !currentUser) {
    alert("يجب إنشاء غرفة أو الانضمام إلى غرفة أولاً.");
    return;
  }

  whoGamePanel = createWhoGamePanel();

  whoGamePanel.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });

  if (whoGameListener) whoGameListener();
  if (whoPlayersListener) whoPlayersListener();

  const gameRef = ref(db, `rooms/${activeRoomCode}/games/who`);

  const playersRef = ref(db, `rooms/${activeRoomCode}/players`);

  get(ref(db, `rooms/${activeRoomCode}/host`))
    .then(snapshot => {
      whoHostUid = snapshot.val();

      whoPlayersListener = onValue(playersRef, snapshot => {
        whoPlayers = snapshot.val() || {};
        renderWhoGame();
      }, showError);

      whoGameListener = onValue(gameRef, snapshot => {
        whoGameData = snapshot.val() || {};
        renderWhoGame();
      }, showError);
    })
    .catch(showError);
}

function renderWhoGame() {
  if (!whoGamePanel) return;

  const state = whoGameData.state || null;
  const isHost = currentUser?.uid === whoHostUid;

  whoGamePanel.replaceChildren();

  const header = document.createElement("div");
  header.className = "who-game-header";

  const title = document.createElement("h2");
  title.textContent = "🤔 مين فينا؟";

  const badge = document.createElement("span");
  badge.className = "who-game-badge";
  badge.textContent = state?.status === "playing"
    ? "جولة مباشرة"
    : "بانتظار البداية";

  header.append(title, badge);
  whoGamePanel.appendChild(header);

  const players = Object.entries(whoPlayers);
  const playerCount = players.length;

  if (playerCount < 2) {
    const message = document.createElement("p");
    message.className = "who-empty";
    message.textContent = "نحتاج لاعبين على الأقل لبدء اللعبة.";
    whoGamePanel.appendChild(message);
    return;
  }

  if (!state || state.status === "waiting") {
    const message = document.createElement("p");
    message.className = "who-empty";
    message.textContent = "استعدوا! المضيف يستطيع بدء اللعبة الآن.";
    whoGamePanel.appendChild(message);

    if (isHost) {
      const startButton = document.createElement("button");
      startButton.className = "primary-btn";
      startButton.textContent = "ابدأ اللعبة 🎮";
      startButton.onclick = startWhoGame;
      whoGamePanel.appendChild(startButton);
    } else {
      message.textContent = "في انتظار المضيف لبدء اللعبة...";
    }

    return;
  }

  if (state.status === "finished") {
    const message = document.createElement("p");
    message.className = "who-empty";
    message.textContent = "انتهت اللعبة! 🎉";

    whoGamePanel.appendChild(message);

    if (isHost) {
      const restartButton = document.createElement("button");
      restartButton.className = "primary-btn";
      restartButton.textContent = "العب مرة أخرى 🔄";
      restartButton.onclick = startWhoGame;
      whoGamePanel.appendChild(restartButton);
    }

    return;
  }

  const questionIndex = state.questionIndex || 0;
  const question = whoQuestions[questionIndex];

  const questionBox = document.createElement("div");
  questionBox.className = "who-question";

  const questionNumber = document.createElement("small");
  questionNumber.textContent =
    `السؤال ${questionIndex + 1} من ${whoQuestions.length}`;

  const questionTitle = document.createElement("h3");
  questionTitle.textContent = question;

  questionBox.append(questionNumber, questionTitle);
  whoGamePanel.appendChild(questionBox);

  const votes = whoGameData.votes?.[state.round] || {};

  const myVote = votes[currentUser.uid];

  const votedCount = Object.keys(votes).length;
  const allVoted = votedCount >= playerCount;

  const instruction = document.createElement("p");
  instruction.className = "who-message";
  instruction.textContent = myVote
    ? "تم تسجيل تصويتك. يمكنك تغييره قبل الانتقال للسؤال التالي."
    : "اختر اللاعب الذي تراه مناسبًا للإجابة.";

  whoGamePanel.appendChild(instruction);

  const playerGrid = document.createElement("div");
  playerGrid.className = "who-players";

  players.forEach(([uid, player]) => {
    const button = document.createElement("button");
    button.className = "who-player";

    if (myVote === uid) {
      button.classList.add("selected");
    }

    button.textContent = "👤 " + player.name;

    button.disabled =
      votedCount >= playerCount ||
      uid === currentUser.uid;

    button.onclick = () => voteWhoPlayer(uid);

    playerGrid.appendChild(button);
  });

  whoGamePanel.appendChild(playerGrid);

  if (allVoted) {
    const results = document.createElement("div");
    results.className = "who-results";

    const resultsTitle = document.createElement("h3");
    resultsTitle.textContent = "📊 نتائج التصويت";

    results.appendChild(resultsTitle);

    const counts = {};

    Object.values(votes).forEach(uid => {
      counts[uid] = (counts[uid] || 0) + 1;
    });

    const sortedResults = Object.entries(counts)
      .sort((a, b) => b[1] - a[1]);

    sortedResults.forEach(([uid, count]) => {
      const player = whoPlayers[uid];
      if (!player) return;

      const percentage = Math.round(
        (count / playerCount) * 100
      );

      const row = document.createElement("div");
      row.className = "who-result-row";

      const info = document.createElement("div");
      info.className = "who-result-info";

      const name = document.createElement("span");
      name.textContent = player.name;

      const score = document.createElement("span");
      score.textContent = `${percentage}% (${count})`;

      info.append(name, score);

      const track = document.createElement("div");
      track.className = "who-result-track";

      const fill = document.createElement("div");
      fill.className = "who-result-fill";
      fill.style.width = `${percentage}%`;

      track.appendChild(fill);
      row.append(info, track);
      results.appendChild(row);
    });

    whoGamePanel.appendChild(results);
  } else {
    const waiting = document.createElement("p");
    waiting.className = "who-message";
    waiting.textContent =
      `تم التصويت من ${votedCount} من ${playerCount} لاعبين.`;
    whoGamePanel.appendChild(waiting);
  }

  if (isHost) {
    const actions = document.createElement("div");
    actions.className = "who-actions";

    const nextButton = document.createElement("button");
    nextButton.className = "primary-btn";
    nextButton.textContent =
      questionIndex === whoQuestions.length - 1
        ? "إنهاء اللعبة 🏁"
        : "السؤال التالي ➜";

    nextButton.onclick = nextWhoQuestion;

    actions.appendChild(nextButton);
    whoGamePanel.appendChild(actions);
  }
}

async function startWhoGame() {
  try {
    if (currentUser.uid !== whoHostUid) {
      alert("المضيف فقط يستطيع بدء اللعبة.");
      return;
    }

    const oldRound = whoGameData.state?.round || 0;

    await set(
      ref(db, `rooms/${activeRoomCode}/games/who/state`),
      {
        status: "playing",
        round: oldRound + 1,
        questionIndex: 0,
        startedAt: Date.now()
      }
    );

  } catch (error) {
    showError(error);
  }
}

async function voteWhoPlayer(targetUid) {
  try {
    const state = whoGameData.state;

    if (!state || state.status !== "playing") return;

    if (targetUid === currentUser.uid) {
      alert("لا يمكنك التصويت لنفسك.");
      return;
    }

    const votes = whoGameData.votes?.[state.round] || {};

    if (Object.keys(votes).length >= Object.keys(whoPlayers).length) {
      return;
    }

    await set(
      ref(
        db,
        `rooms/${activeRoomCode}/games/who/votes/${state.round}/${currentUser.uid}`
      ),
      targetUid
    );

  } catch (error) {
    showError(error);
  }
}

async function nextWhoQuestion() {
  try {
    if (currentUser.uid !== whoHostUid) {
      alert("المضيف فقط يستطيع الانتقال للسؤال التالي.");
      return;
    }

    const state = whoGameData.state;

    if (!state || state.status !== "playing") return;

    const nextIndex = state.questionIndex + 1;

    if (nextIndex >= whoQuestions.length) {
      await set(
        ref(db, `rooms/${activeRoomCode}/games/who/state/status`),
        "finished"
      );
      return;
    }

    await set(
      ref(db, `rooms/${activeRoomCode}/games/who/state`),
      {
        ...state,
        questionIndex: nextIndex,
        round: state.round + 1
      }
    );

  } catch (error) {
    showError(error);
  }
}

// Open the game from its card.
const whoGameCard = [...document.querySelectorAll(".game-card")]
  .find(card => card.textContent.includes("مين فينا"));

if (whoGameCard) {
  whoGameCard.addEventListener("click", openWhoGame);
}

