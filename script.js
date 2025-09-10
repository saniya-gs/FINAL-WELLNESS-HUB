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
        if (entry.sentiment === "positive") score = 1;
        else if (entry.sentiment === "negative") score = -1;
        else score = 0; // neutral or unknown

        labels.push(date);
        scores.push(score);
      });

      drawMoodChart(labels, scores);
    })
    .catch(err => console.error("Error loading mood data:", err));
}

function fetchAISummary() {
  fetch("http://localhost:9090/api/journal/summary/weekly/ai")
    .then(res => res.text())
    .then(summary => {
      document.getElementById("summaryText").innerText = summary;
    })
    .catch(err => {
      document.getElementById("summaryText").innerText = "Couldn't load summary.";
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
        fill: false,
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
            text: 'Sentiment Score (-1 = Negative, 0 = Neutral, 1 = Positive)'
          }
        }
      }
    }
  });
}
