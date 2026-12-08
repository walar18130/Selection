
export async function api(action, payload = {}) {
    const response = await fetch("/api/index", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            action,
            ...payload
        })
    });

    const data = await response.json();

    if (!response.ok || !data.ok) {
        throw new Error(data.error || "Request failed");
    }

    return data;
}

export function getSession() {
    try {
        return JSON.parse(localStorage.getItem("kq_session") || "null");
    } catch {
        return null;
    }
}

export function saveSession(session) {
    localStorage.setItem("kq_session", JSON.stringify(session));
}

export function clearSession() {
    localStorage.removeItem("kq_session");
}

export function requireRole(role) {
    const session = getSession();

    if (!session?.token || session.role !== role) {
        location.href = "index.html";
        return null;
    }

    return session;
}

export function bindLogout() {
    document.getElementById("logoutBtn")?.addEventListener("click", () => {
        clearSession();
        location.href = "index.html";
    });
}
