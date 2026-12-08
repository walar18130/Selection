
import { api, requireRole, bindLogout } from "./api.js";

const session = requireRole("selection");

if (session) {
    start();
}

function start() {
    bindLogout();

    document.getElementById("welcomeUser").textContent =
        session.username;

    const form = document.getElementById("selectionForm");
    const message = document.getElementById("selectionMessage");

    async function loadSelections() {
        try {
            const result = await api("mySelections", {
                token: session.token
            });

            const host = document.getElementById("mySelections");

            document.getElementById("myCount").textContent =
                result.items.length;

            if (!result.items.length) {
                host.innerHTML =
                    '<div class="empty">No selections recorded.</div>';
                return;
            }

            host.innerHTML = result.items.map(item => `
                <div class="record-item">
                    <div>
                        <div class="record-name">
                            ${escapeHtml(item.name)}
                        </div>
                        <div class="record-meta">
                            Room ${escapeHtml(item.room)}
                            · ${escapeHtml(item.createdAt)}
                        </div>
                    </div>

                    <span class="tag ${item.kind === "Queen" ? "queen" : ""}">
                        ${escapeHtml(item.kind)}
                    </span>

                    <button class="delete-btn"
                        data-id="${escapeHtml(item.selectionId)}">
                        Remove
                    </button>
                </div>
            `).join("");

            host.querySelectorAll("[data-id]").forEach(button => {
                button.addEventListener("click", async () => {
                    if (!confirm("Remove this selection?")) return;

                    try {
                        await api("removeSelection", {
                            token: session.token,
                            selectionId: button.dataset.id
                        });

                        await loadSelections();

                    } catch (error) {
                        message.textContent = error.message;
                    }
                });
            });

        } catch (error) {
            message.textContent = error.message;
        }
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();

        message.textContent = "Saving...";

        try {
            await api("addSelection", {
                token: session.token,
                kind: document.getElementById("kind").value,
                room: document.getElementById("room").value,
                name: document.getElementById("candidateName").value.trim()
            });

            document.getElementById("candidateName").value = "";

            message.textContent = "Selection saved successfully.";

            await loadSelections();

        } catch (error) {
            message.textContent = error.message;
        }
    });

    loadSelections();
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
