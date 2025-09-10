const baseUrl = "http://localhost:9090/api/journal";

// On page load
document.addEventListener("DOMContentLoaded", () => {
  fetchEntries();

  // Daily Entry
  document.querySelectorAll(".btn")[0].addEventListener("click", () => {
    const content = document.querySelectorAll(".journal-input")[0].value;
    if (content.trim()) {
      saveEntry("daily", content);
    } else {
      alert("Please write something before saving.");
    }
  });

  // Dream Entry
  document.querySelectorAll(".btn")[1].addEventListener("click", () => {
    const content = document.querySelectorAll(".journal-input")[1].value;
    if (content.trim()) {
      saveEntry("dream", content);
    } else {
      alert("Please write something before saving.");
    }
  });
});

// Save an entry
function saveEntry(type, content) {
  fetch(`${baseUrl}/add`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ type, content })
  })
    .then(res => res.json())
    .then(data => {
      console.log("Entry saved:", data);
      document.querySelectorAll(".journal-input")[type === "daily" ? 0 : 1].value = "";
      fetchEntries(); // Reload after saving
    })
    .catch(err => {
      console.error("Error saving entry:", err);
      alert("Failed to save entry.");
    });
}

// Fetch and display entries
function fetchEntries() {
  fetch(`${baseUrl}/all`)
    .then(res => res.json())
    .then(data => {
      console.log("Received entries:", data);
      const entriesDiv = document.querySelector(".journal-entries");
      entriesDiv.innerHTML = "<h2>📚 Past Entries</h2>";

      if (!data || data.length === 0) {
        entriesDiv.innerHTML += "<p>No journal entries yet.</p>";
        return;
      }

      data.reverse().forEach(entry => {
        const date = entry.createdAt
          ? new Date(entry.createdAt).toLocaleDateString()
          : "Date unknown";
        const type = entry.type ? entry.type.toUpperCase() : "UNKNOWN";
        const content = entry.content || "";

        const entryHTML = `
          <div class="entry-card">
            <h3>${date} - ${type}</h3>
            <p>${content}</p>
          </div>`;
        entriesDiv.innerHTML += entryHTML;
      });
    })
    .catch(error => {
      console.error("Error loading entries:", error);
      alert("Failed to load past entries.");
    });
    console.log("URL being fetched:", `${baseUrl}/all`);

}
