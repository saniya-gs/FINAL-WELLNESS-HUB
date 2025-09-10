window.addEventListener("DOMContentLoaded", () => {
  fetchWeeklyEntries();
  fetchAISummary();
});

function fetchWeeklyEntries() {
  fetch("http://localhost:9090/api/journal/summary/weekly")
    .then(res => res.json())
    .then(data => {
      const labels = [];
      const scores = [];

      data.forEach(entry => {
  const date = new Date(entry.createdAt).toLocaleDateString();
  let score = 0;
  if (entry.sentiment.toLowerCase() === "positive") score = 1;
  else if (entry.sentiment.toLowerCase() === "negative") score = -1;
  else score = 0;
  labels.push(date);
  scores.push(score);
});

      drawMoodChart(labels, scores);
    })
    .catch(err => console.error("Error loading mood data:", err));
}

function fetchAISummary() {
  fetch("http://localhost:9090/api/journal/summary/weekly/ai")
    .then(res => {
      if (!res.ok) throw new Error("Fetch failed");
      return res.text();
    })
    .then(summary => {
      document.getElementById("summaryText").innerText = summary;
    })
    .catch(err => {
      console.error("AI summary error:", err);
      document.getElementById("summaryText").innerText = "No insights yet. Try journaling today!";
    });
}


function drawMoodChart(labels, scores) {
  new Chart(document.getElementById("moodChart"), {
    type: "line",
    data: {
      labels: labels,
      datasets: [{
        label: "Mood Score",
        data: scores,
        borderColor: "blue",
        backgroundColor: "lightblue",
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      scales: {
        y: {
          min: -1,
          max: 1,
          title: {
            display: true,
            text: 'Mood Score (-1 = Negative, 0 = Neutral, 1 = Positive)'
          }
        }
      }
    }
  });
}
