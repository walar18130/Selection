
import { api, requireRole, bindLogout } from "./api.js";

const session = requireRole("admin");

if (session) start();

function start() {
    bindLogout();

    let exportRows = [];

    const message = document.getElementById("dashboardMessage");

    async function loadDashboard() {
        message.textContent = "";

        try {
            const data = await api("adminDashboard", {
                token: session.token
            });

            document.getElementById("totalSelections").textContent =
                data.totalSelections;

            document.getElementById("kingCandidates").textContent =
                data.king.length;

            document.getElementById("queenCandidates").textContent =
                data.queen.length;

            document.getElementById("userCount").textContent =
                data.userCount;

            renderRanking("kingRanking", data.king);
            renderRanking("queenRanking", data.queen);

            exportRows = data.all.map(item => ({
                Type: item.kind,
                Room: item.room,
                Candidate: item.name,
                Selections: item.count
            }));

            document.getElementById("resultsBody").innerHTML =
                exportRows.length
                ? exportRows.map(item => `
                    <tr>
                        <td>${escapeHtml(item.Type)}</td>
                        <td>${escapeHtml(item.Room)}</td>
                        <td>${escapeHtml(item.Candidate)}</td>
                        <td>${item.Selections}</td>
                    </tr>
                `).join("")
                : '<tr><td colspan="4">No results yet.</td></tr>';

        } catch (error) {
            message.textContent = error.message;
        }
    }

    function renderRanking(id, rows) {
        const host = document.getElementById(id);

        host.innerHTML = rows.length
            ? rows.slice(0, 10).map((item, index) => `
                <div class="rank-item">
                    <span class="rank-number">${index + 1}</span>
                    <div>
                        <div class="rank-name">${escapeHtml(item.name)}</div>
                        <div class="rank-sub">Room ${escapeHtml(item.room)}</div>
                    </div>
                    <span class="rank-count">${item.count}</span>
                </div>
            `).join("")
            : '<div class="empty">No selections yet.</div>';
    }

    document.getElementById("refreshBtn")
        .addEventListener("click", loadDashboard);

    document.getElementById("exportBtn")
        .addEventListener("click", () => {
            if (!window.XLSX) {
                message.textContent = "Excel library could not load.";
                return;
            }

            const workbook = XLSX.utils.book_new();

            ["King", "Queen"].forEach(kind => {
                const rows = exportRows.filter(row => row.Type === kind);

                const sheet = XLSX.utils.json_to_sheet(rows);

                XLSX.utils.book_append_sheet(
                    workbook,
                    sheet,
                    kind
                );
            });

            XLSX.writeFile(
                workbook,
                "King-Queen-Selection-Results.xlsx"
            );
        });

    document.getElementById("accountForm")
        .addEventListener("submit", async event => {
            event.preventDefault();

            const msg = document.getElementById("accountMessage");
            msg.textContent = "Creating account...";

            try {
                await api("createUser", {
                    token: session.token,
                    username: document.getElementById("newUsername").value.trim(),
                    password: document.getElementById("newPassword").value
                });

                msg.textContent = "Account created successfully.";

                event.target.reset();

                await loadDashboard();

            } catch (error) {
                msg.textContent = error.message;
            }
        });

    loadDashboard();
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}
