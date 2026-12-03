
import { auth, db } from "./firebase-config.js";

import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

const $ = id => document.getElementById(id);

let uid = null;
let marks = [];
let stopMarks = null;
let overallChart = null;
let subjectChart = null;
let mantraIndex = 0;

const mantras = [
  "Small progress every day adds up to remarkable results.",
  "Your marks measure a moment; your effort builds your future.",
  "Consistency beats last-minute perfection.",
  "Every mistake is feedback. Learn, adjust and try again.",
  "Focus on improvement, not comparison."
];

const average = values =>
  values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : 0;

const pct = mark =>
  Number(
    mark.percentage ??
    (Number(mark.score) / Number(mark.max) * 100)
  );

const safe = value =>
  String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

function message(text) {
  if ($("markMessage")) {
    $("markMessage").textContent = text;
  }
}

// Authentication and real-time marks synchronization
onAuthStateChanged(auth, handleAuth);

function handleAuth(user) {
  if (stopMarks) {
    stopMarks();
    stopMarks = null;
  }

  uid = user?.uid || null;
  marks = [];

  render();

  if (uid) {
    stopMarks = onSnapshot(
      query(
        collection(db, "users", uid, "marks"),
        orderBy("date", "asc")
      ),
      snap => {
        marks = snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        }));

        render();
      },
      err => message("Could not load marks: " + err.message)
    );
  }
}

// ADD MARK
$("saveMarkBtn").addEventListener("click", async () => {
  if (!uid) {
    message("Please sign in to save marks.");
    return;
  }

  const subject = $("markSubject").value.trim();
  const test = $("markTest").value.trim();
  const date = $("markDate").value;
  const score = Number($("markScore").value);
  const max = Number($("markMax").value);

  if (
    !subject ||
    !test ||
    !date ||
    !Number.isFinite(score) ||
    !Number.isFinite(max) ||
    max <= 0 ||
    score < 0 ||
    score > max
  ) {
    message(
      "Enter subject, test, date and a valid score. Score must not exceed maximum."
    );
    return;
  }

  try {
    await addDoc(
      collection(db, "users", uid, "marks"),
      {
        subject,
        test,
        date,
        score,
        max,
        percentage: +(
          score / max * 100
        ).toFixed(2),
        createdAt: Date.now()
      }
    );

    ["markTest", "markScore", "markMax"].forEach(id => {
      $(id).value = "";
    });

    message("Mark saved successfully.");

  } catch (e) {
    message("Unable to save mark: " + e.message);
  }
});

// GROUP MARKS BY SUBJECT
function grouped() {
  const map = {};

  marks.forEach(mark => {
    (map[mark.subject] ??= []).push(mark);
  });

  return map;
}

// RENDER DASHBOARD
function render() {
  const subjectMap = grouped();

  const all = marks.map(pct);
  const overall = average(all);

  const best = all.length
    ? Math.max(...all)
    : 0;

  // SUMMARY CARDS
  $("markSummary").innerHTML = [
    [marks.length, "Tests recorded"],
    [overall.toFixed(1) + "%", "Overall average"],
    [best.toFixed(1) + "%", "Personal best"],
    [Object.keys(subjectMap).length, "Subjects"]
  ].map(([value, label]) => `
    <div class="mark-stat">
      <strong>${value}</strong>
      <span>${label}</span>
    </div>
  `).join("");

  // MARKS TABLE
  $("marksRows").innerHTML =
    marks.slice().reverse().map(mark => `
      <tr>
        <td>${safe(mark.date)}</td>
        <td>${safe(mark.subject)}</td>
        <td>${safe(mark.test)}</td>
        <td>${mark.score} / ${mark.max}</td>
        <td>${pct(mark).toFixed(1)}%</td>
        <td>
          <button
            class="btn btn-danger mark-delete"
            data-id="${safe(mark.id)}"
            type="button"
          >
            Delete
          </button>
        </td>
      </tr>
    `).join("") ||
    '<tr><td colspan="6">No marks added yet.</td></tr>';

  // DELETE MARKS
  document.querySelectorAll(".mark-delete").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!uid) return;

      if (confirm("Delete this mark entry?")) {
        try {
          await deleteDoc(
            doc(db, "users", uid, "marks", btn.dataset.id)
          );
        } catch (e) {
          message(e.message);
        }
      }
    });
  });

  // SUBJECT-WISE PROGRESS
  $("subjectProgress").innerHTML =
    Object.entries(subjectMap).map(([name, rows]) => {
      const avg = average(rows.map(pct));

      return `
        <div class="subject-progress">
          <div>
            <b>${safe(name)}</b>
            <span>
              ${avg.toFixed(1)}% average ·
              ${rows.length} test(s)
            </span>
          </div>

          <div class="progress-track">
            <div style="width:${Math.max(
              0,
              Math.min(100, avg)
            )}%"></div>
          </div>
        </div>
      `;
    }).join("") ||
    '<p class="muted">Add marks to see subject-wise progress.</p>';

  drawCharts(subjectMap);

  $("studyMantra").textContent =
    mantras[mantraIndex % mantras.length];
}

// DRAW CHARTS
function drawCharts(subjectMap) {
  if (typeof Chart === "undefined") return;

  overallChart?.destroy();
  subjectChart?.destroy();

  const axis = {
    ticks: {
      color: "#aab6ce"
    },
    grid: {
      color: "rgba(148,163,184,.15)"
    }
  };

  // OVERALL MARKS LINE CHART
  overallChart = new Chart(
    $("overallMarksChart"),
    {
      type: "line",

      data: {
        labels: marks.map(mark =>
          `${mark.date} · ${mark.test}`
        ),

        datasets: [{
          label: "Percentage",
          data: marks.map(pct),
          borderColor: "#8b5cf6",
          backgroundColor: "rgba(139,92,246,.18)",
          fill: true,
          tension: .3
        }]
      },

      options: {
        responsive: true,

        scales: {
          y: {
            ...axis,
            min: 0,
            max: 100,
            ticks: {
              ...axis.ticks,
              callback: value => value + "%"
            }
          },
          x: axis
        }
      }
    }
  );

  // SUBJECT-WISE BAR CHART
  const names = Object.keys(subjectMap);

  subjectChart = new Chart(
    $("subjectMarksChart"),
    {
      type: "bar",

      data: {
        labels: names,

        datasets: [{
          label: "Average %",
          data: names.map(name =>
            average(subjectMap[name].map(pct))
          ),
          backgroundColor: "#06b6d4",
          borderRadius: 8
        }]
      },

      options: {
        responsive: true,

        scales: {
          y: {
            ...axis,
            min: 0,
            max: 100,
            ticks: {
              ...axis.ticks,
              callback: value => value + "%"
            }
          },
          x: axis
        }
      }
    }
  );
}

// NEXT STUDY MANTRA
$("nextMantraBtn").addEventListener("click", () => {
  mantraIndex++;

  $("studyMantra").textContent =
    mantras[mantraIndex % mantras.length];
});

// PRINT REPORT
$("printMarksBtn").addEventListener("click", () => {
  window.print();
});

// DEFAULT DATE
if ($("markDate")) {
  $("markDate").value =
    new Date().toISOString().slice(0, 10);
}
