
import { auth, db } from "./firebase-config.js";

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  increment
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

// Replace with your own deployed AI Worker URL if necessary.
const WORKER_URL =
  "https://gemini-study-proxy.kalpana1983selvakumar.workers.dev/";

let currentUser = null;
let pieChart = null;
let countdownInterval = null;

// DOM references
const brandLogo = document.getElementById("brandLogo");
const loginLogoSlot = document.getElementById("loginLogoSlot");
const cornerLogoSlot = document.getElementById("cornerLogoSlot");
const authSection = document.getElementById("authSection");
const hubMain = document.getElementById("hubMain");
const topActions = document.getElementById("topActions");
const squareHub = document.getElementById("squareHub");
const backToHubBtn = document.getElementById("backToHubBtn");
const allPanels = document.querySelectorAll(".panel");

// Logo placement
function placeLogoForState(isLoggedIn) {
  if (!brandLogo || !loginLogoSlot || !cornerLogoSlot) return;

  if (isLoggedIn) {
    brandLogo.classList.remove("logo-side-mode");
    brandLogo.classList.add("logo-corner-mode");
    cornerLogoSlot.appendChild(brandLogo);
  } else {
    brandLogo.classList.remove("logo-corner-mode");
    brandLogo.classList.add("logo-side-mode");
    loginLogoSlot.appendChild(brandLogo);
  }
}

placeLogoForState(false);

// Login
document.getElementById("loginBtn").onclick = async () => {
  const email = document.getElementById("emailInput").value.trim();
  const pass = document.getElementById("passwordInput").value;

  document.getElementById("authError").textContent = "";

  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    document.getElementById("authError").textContent = err.message;
  }
};

// Registration
document.getElementById("signupBtn").onclick = async () => {
  const email = document.getElementById("emailInput").value.trim();
  const pass = document.getElementById("passwordInput").value;

  document.getElementById("authError").textContent = "";

  try {
    await createUserWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    document.getElementById("authError").textContent = err.message;
  }
};

// Logout
document.getElementById("logoutBtn").onclick = () => signOut(auth);

// Authentication state
onAuthStateChanged(auth, (user) => {
  currentUser = user;
  const loggedIn = Boolean(user);

  placeLogoForState(loggedIn);

  authSection.classList.toggle("hidden", loggedIn);
  hubMain.classList.toggle("hidden", !loggedIn);
  topActions.classList.toggle("hidden", !loggedIn);

  if (loggedIn) {
    showSquareHub();
    initRealtimeSync(user.uid);
  }
});

// Module navigation
function showSquareHub() {
  allPanels.forEach(p => p.classList.add("hidden"));
  squareHub.classList.remove("hidden");
  backToHubBtn.classList.add("hidden");
}

function openModuleView(viewId) {
  squareHub.classList.add("hidden");

  allPanels.forEach(p => p.classList.add("hidden"));

  const target = document.getElementById(viewId);

  if (target) target.classList.remove("hidden");

  backToHubBtn.classList.remove("hidden");
}

document.querySelectorAll(".square-tile").forEach(tile => {
  tile.onclick = () => openModuleView(tile.dataset.view);
});

backToHubBtn.onclick = showSquareHub;

// Firestore real-time synchronization
function initRealtimeSync(uid) {

  // TO-DO LIST
  const todoRef = collection(db, "users", uid, "todos");

  onSnapshot(query(todoRef, orderBy("createdAt", "desc")), snap => {
    const list = document.getElementById("todoList");
    list.innerHTML = "";

    const now = Date.now();

    snap.forEach(docSnap => {
      const task = docSnap.data();

      if (
        task.completed &&
        task.completedAt &&
        now - task.completedAt >= 600000
      ) {
        deleteDoc(docSnap.ref);
        return;
      }

      const li = document.createElement("li");
      const span = document.createElement("span");

      span.textContent = task.text;

      if (task.completed) {
        span.classList.add("completed-task");
      }

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.style.width = "18px";
      checkbox.checked = Boolean(task.completed);

      checkbox.onchange = () => {
        updateDoc(docSnap.ref, {
          completed: checkbox.checked,
          completedAt: checkbox.checked ? Date.now() : null
        });
      };

      li.append(span, checkbox);
      list.appendChild(li);
    });
  });

  // SUBJECT HOURS PIE CHART
  onSnapshot(doc(db, "users", uid, "meta", "subjectHours"), docSnap => {
    const data = docSnap.exists()
      ? docSnap.data()
      : {
          Physics: 1,
          Mathematics: 1,
          Chemistry: 1,
          "Computer Science": 1
        };

    renderPieChart(data);
  });

  // EXAM COUNTDOWN
  onSnapshot(doc(db, "users", uid, "meta", "exam"), docSnap => {
    if (docSnap.exists() && docSnap.data().targetDate) {
      startCountdown(docSnap.data().targetDate);
    }
  });

  // CALENDAR
  onSnapshot(
    query(
      collection(db, "users", uid, "calendar"),
      orderBy("date")
    ),
    snap => {
      const calList = document.getElementById("calendarList");
      calList.innerHTML = "";

      snap.forEach(d => {
        const ev = d.data();

        const li = document.createElement("li");
        const span = document.createElement("span");

        span.textContent =
          `${ev.date} ${ev.time} — ${ev.title}`;

        const delBtn = document.createElement("button");
        delBtn.className = "btn btn-danger";
        delBtn.textContent = "Delete";
        delBtn.onclick = () => deleteDoc(d.ref);

        li.append(span, delBtn);
        calList.appendChild(li);
      });
    }
  );

  // FLASHCARDS
  onSnapshot(
    collection(db, "users", uid, "flashcards"),
    snap => {
      const deck = document.getElementById("flashcardDeck");
      deck.innerHTML = "";

      snap.forEach(d => {
        const card = d.data();

        const div = document.createElement("div");
        div.className = "flashcard";

        let flipped = false;
        div.textContent = card.front;

        div.onclick = () => {
          flipped = !flipped;
          div.textContent = flipped ? card.back : card.front;

          div.style.background =
            flipped ? "#065f46" : "#2e1065";
        };

        deck.appendChild(div);
      });
    }
  );

 let allNotesAndFiles = [];
let selectedSubjectFilter = "ALL";

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

function updateSubjectFilterOptions(items) {
  const filterEl = document.getElementById("noteSubjectFilter");
  if (!filterEl) return;

  const subjects = [...new Set(
    items.map(item => (item.subject || "General").trim()).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));

  const currentVal = selectedSubjectFilter;
  filterEl.innerHTML = `<option value="ALL">All Subjects</option>` +
    subjects.map(sub => `<option value="${sub.replace(/"/g, "&quot;")}">${sub}</option>`).join("");

  filterEl.value = subjects.includes(currentVal) ? currentVal : "ALL";
  selectedSubjectFilter = filterEl.value;
}

function renderNotesAndFilesList() {
  const fileList = document.getElementById("fileList");
  if (!fileList) return;

  fileList.innerHTML = "";

  const filtered = selectedSubjectFilter === "ALL"
    ? allNotesAndFiles
    : allNotesAndFiles.filter(item => (item.subject || "General") === selectedSubjectFilter);

  if (!filtered.length) {
    const emptyLi = document.createElement("li");
    emptyLi.textContent = "No subject notes or files saved yet.";
    fileList.appendChild(emptyLi);
    return;
  }

  filtered.forEach(item => {
    const f = item.data;
    const li = document.createElement("li");
    li.style.flexDirection = "column";
    li.style.alignItems = "stretch";
    li.style.gap = "8px";

    const topRow = document.createElement("div");
    topRow.style.display = "flex";
    topRow.style.justifyContent = "space-between";
    topRow.style.alignItems = "center";
    topRow.style.gap = "10px";
    topRow.style.flexWrap = "wrap";

    const subjBadge = document.createElement("strong");
    subjBadge.textContent = `Subject: ${f.subject || "General"}`;
    subjBadge.style.color = "#c4b5fd";

    const titleSpan = document.createElement("span");
    titleSpan.textContent = f.title || f.fileName || "Study Note";
    titleSpan.style.fontWeight = "600";

    const leftGroup = document.createElement("div");
    leftGroup.style.display = "flex";
    leftGroup.style.alignItems = "center";
    leftGroup.style.gap = "10px";
    leftGroup.style.flexWrap = "wrap";
    leftGroup.append(subjBadge, titleSpan);

    const actionsGroup = document.createElement("div");
    actionsGroup.style.display = "flex";
    actionsGroup.style.gap = "8px";

    if (f.fileContent || f.fileDataUrl) {
      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "btn btn-secondary";
      dlBtn.textContent = f.fileName ? `Download (${f.fileName})` : "Download File";
      dlBtn.onclick = () => {
        const href = f.fileDataUrl || URL.createObjectURL(
          new Blob([f.fileContent], { type: "text/plain;charset=utf-8" })
        );
        const a = document.createElement("a");
        a.href = href;
        a.download = f.fileName || `${f.subject || "note"}.txt`;
        a.click();
        if (!f.fileDataUrl) setTimeout(() => URL.revokeObjectURL(href), 1000);
      };
      actionsGroup.appendChild(dlBtn);
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger";
    delBtn.textContent = "Delete";
    delBtn.onclick = () => deleteDoc(item.ref);
    actionsGroup.appendChild(delBtn);

    topRow.append(leftGroup, actionsGroup);
    li.appendChild(topRow);

    if (f.noteText) {
      const noteP = document.createElement("p");
      noteP.textContent = f.noteText;
      noteP.style.margin = "0";
      noteP.style.whiteSpace = "pre-wrap";
      li.appendChild(noteP);
    }

    if (f.imageDataUrl) {
      const img = document.createElement("img");
      img.src = f.imageDataUrl;
      img.alt = f.title || f.subject || "Note image";
      img.style.maxWidth = "260px";
      img.style.borderRadius = "10px";
      img.style.border = "1px solid var(--border)";
      li.appendChild(img);
    }

    fileList.appendChild(li);
  });
}

// ADD TO-DO
document.getElementById("addTodoBtn").onclick = async () => {
  const input = document.getElementById("todoInput");

  if (!input.value.trim() || !currentUser) return;

  await addDoc(
    collection(db, "users", currentUser.uid, "todos"),
    {
      text: input.value.trim(),
      completed: false,
      completedAt: null,
      createdAt: Date.now()
    }
  );

  input.value = "";
};

// SAVE EXAM DATE
document.getElementById("saveExamBtn").onclick = async () => {
  const dateVal =
    document.getElementById("examDateInput").value;

  if (!dateVal || !currentUser) return;

  await setDoc(
    doc(db, "users", currentUser.uid, "meta", "exam"),
    { targetDate: dateVal }
  );
};

// COUNTDOWN
function startCountdown(dateStr) {
  clearInterval(countdownInterval);

  const display =
    document.getElementById("countdownDisplay");

  const target =
    new Date(`${dateStr}T00:00:00`).getTime();

  const tick = () => {
    const diff = target - Date.now();

    if (diff <= 0) {
      display.textContent = "Exam Day has arrived!";
      clearInterval(countdownInterval);
      return;
    }

    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff / 3600000) % 24);
    const m = Math.floor((diff / 60000) % 60);
    const s = Math.floor((diff / 1000) % 60);

    display.textContent =
      `${d}d ${h}h ${m}m ${s}s remaining`;
  };

  tick();
  countdownInterval = setInterval(tick, 1000);
}

// STUDY TIMER
let timerRunning = false;
let elapsedSeconds = 0;
let timerInterval = null;

document.getElementById("toggleTimerBtn").onclick = async () => {
  const btn = document.getElementById("toggleTimerBtn");
  const clock = document.getElementById("stopwatchDisplay");

  if (!timerRunning) {
    timerRunning = true;
    btn.textContent = "Stop & Log Hours";

    timerInterval = setInterval(() => {
      elapsedSeconds++;

      clock.textContent =
        new Date(elapsedSeconds * 1000)
          .toISOString()
          .slice(11, 19);
    }, 1000);

  } else {
    timerRunning = false;
    clearInterval(timerInterval);

    btn.textContent = "Start Timer";

    const hours = Math.max(
      0.01,
      +(elapsedSeconds / 3600).toFixed(3)
    );

    const subj =
      document.getElementById("subjectSelect").value;

    await setDoc(
      doc(db, "users", currentUser.uid, "meta", "subjectHours"),
      { [subj]: increment(hours) },
      { merge: true }
    );

    elapsedSeconds = 0;
    clock.textContent = "00:00:00";
  }
};

// RENDER PIE CHART
function renderPieChart(data) {
  const ctx = document.getElementById("subjectPieChart");

  if (!ctx) return;

  if (pieChart) pieChart.destroy();

  pieChart = new Chart(ctx, {
    type: "pie",
    data: {
      labels: Object.keys(data),
      datasets: [{
        data: Object.values(data),
        backgroundColor: [
          "#7c3aed",
          "#10b981",
          "#f59e0b",
          "#ec4899"
        ]
      }]
    }
  });
}

// ADD CALENDAR EVENT
document.getElementById("addCalBtn").onclick = async () => {
  const date = document.getElementById("calDate").value;
  const time =
    document.getElementById("calTime").value || "All Day";

  const title =
    document.getElementById("calTitle").value.trim();

  if (!date || !title || !currentUser) return;

  await addDoc(
    collection(db, "users", currentUser.uid, "calendar"),
    { date, time, title }
  );

  document.getElementById("calTitle").value = "";
};

// ADD FLASHCARD
document.getElementById("addFcBtn").onclick = async () => {
  const front =
    document.getElementById("fcFront").value.trim();

  const back =
    document.getElementById("fcBack").value.trim();

  if (!front || !back || !currentUser) return;

  await addDoc(
    collection(db, "users", currentUser.uid, "flashcards"),
    { front, back }
  );

  document.getElementById("fcFront").value = "";
  document.getElementById("fcBack").value = "";
};

// SAVE NOTES FILE
document.getElementById("uploadFileBtn").onclick = () => {
  const fileInput = document.getElementById("fileInput");
  const file = fileInput.files[0];

  if (!file || !currentUser) return;

  const reader = new FileReader();

  reader.onload = async e => {
    await addDoc(
      collection(db, "users", currentUser.uid, "files"),
      {
        name: file.name,
        content: e.target.result,
        createdAt: Date.now()
      }
    );

    fileInput.value = "";
  };

  reader.readAsText(file);
};

// GEMINI AI STUDY PLANNER
document.getElementById("askAiBtn").onclick = async () => {
  const promptInput =
    document.getElementById("aiPromptInput");

  const outBox =
    document.getElementById("aiResponseBox");

  if (!promptInput.value.trim()) return;

  outBox.textContent = "Thinking...";

  try {
    const res = await fetch(WORKER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt: promptInput.value.trim()
      })
    });

    const data = await res.json();

    outBox.textContent =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No response returned.";

  } catch (err) {
    outBox.textContent =
      "Could not connect to AI Worker: " + err.message;
  }
};
