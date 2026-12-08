
import { api, saveSession } from "./api.js";

const form = document.getElementById("loginForm");

form.addEventListener("submit", async event => {
    event.preventDefault();

    const button = form.querySelector("button");
    const error = document.getElementById("loginError");

    button.disabled = true;
    button.textContent = "Signing in...";
    error.textContent = "";

    try {
        const result = await api("login", {
            username: document.getElementById("username").value.trim(),
            password: document.getElementById("password").value
        });

        saveSession(result.session);

        if (result.session.role === "admin") {
            location.href = "admin.html";
        } else {
            location.href = "selection.html";
        }

    } catch (err) {
        error.textContent = err.message;
    } finally {
        button.disabled = false;
        button.textContent = "Sign in";
    }
});
