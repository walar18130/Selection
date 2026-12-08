
const USERS = "Users";
const CANDIDATES = "Candidates";
const SELECTIONS = "Selections";
const SESSIONS = "Sessions";

function setupSheets() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    createSheet(ss, USERS,
        ["userId", "username", "passwordHash", "salt", "role", "createdAt"]);

    createSheet(ss, CANDIDATES,
        ["candidateId", "kind", "room", "name", "normalizedName", "createdAt"]);

    createSheet(ss, SELECTIONS,
        ["selectionId", "userId", "candidateId", "createdAt"]);

    createSheet(ss, SESSIONS,
        ["token", "userId", "expiresAt"]);

    return "Sheets created successfully";
}

function createSheet(ss, name, headers) {
    let sheet = ss.getSheetByName(name);

    if (!sheet) sheet = ss.insertSheet(name);

    if (sheet.getLastRow() === 0) {
        sheet.appendRow(headers);
    }
}

function createInitialAdmin() {
    const username = "admin";
    const password = "ChangeThisAdminPassword!";

    const sheet = getSheet(USERS);

    if (findRow(sheet, 2, username)) {
        throw new Error("Admin already exists.");
    }

    const salt = Utilities.getUuid();

    const hash = passwordHash(password, salt);

    sheet.appendRow([
        Utilities.getUuid(),
        username,
        hash,
        salt,
        "admin",
        new Date().toISOString()
    ]);

    Logger.log("Admin account created.");
    Logger.log("Username: " + username);
    Logger.log("Password: " + password);
}

function doPost(e) {
    try {
        const body = JSON.parse(e.postData.contents || "{}");

        const expected = PropertiesService
            .getScriptProperties()
            .getProperty("KQ_SERVER_SECRET");

        if (!expected || body.serverSecret !== expected) {
            throw new Error("Unauthorized request.");
        }

        const result = route(body);

        return json({
            ok: true,
            ...result
        });

    } catch (error) {
        return json({
            ok: false,
            error: error.message
        });
    }
}

function route(b) {
    switch (b.action) {
        case "login":
            return login(b);

        case "createUser":
            return createUser(b);

        case "addSelection":
            return addSelection(b);

        case "mySelections":
            return mySelections(b);

        case "removeSelection":
            return removeSelection(b);

        case "adminDashboard":
            return adminDashboard(b);

        default:
            throw new Error("Unknown action.");
    }
}

/* LOGIN */

function login(b) {
    const username = cleanUsername(b.username);
    const password = String(b.password || "");

    const sheet = getSheet(USERS);
    const row = findRow(sheet, 2, username);

    if (!row) {
        throw new Error("Incorrect username or password.");
    }

    const values = sheet.getRange(row, 1, 1, 6).getValues()[0];

    const savedHash = String(values[2]);
    const salt = String(values[3]);

    if (passwordHash(password, salt) !== savedHash) {
        throw new Error("Incorrect username or password.");
    }

    const token = Utilities.getUuid() + "-" + Utilities.getUuid();

    const expires = new Date(
        Date.now() + 12 * 60 * 60 * 1000
    );

    getSheet(SESSIONS).appendRow([
        token,
        String(values[0]),
        expires.toISOString()
    ]);

    return {
        session: {
            token: token,
            username: String(values[1]),
            role: String(values[4]),
            expiresAt: expires.toISOString()
        }
    };
}

/* CREATE SELECTION USER */

function createUser(b) {
    auth(b.token, "admin");

    const username = cleanUsername(b.username);
    const password = String(b.password || "");

    if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
        throw new Error("Username must be 3–30 characters.");
    }

    if (password.length < 8) {
        throw new Error("Password must contain at least 8 characters.");
    }

    const sheet = getSheet(USERS);

    if (findRow(sheet, 2, username)) {
        throw new Error("Username already exists.");
    }

    const salt = Utilities.getUuid();

    const hash = passwordHash(password, salt);

    sheet.appendRow([
        Utilities.getUuid(),
        username,
        hash,
        salt,
        "selection",
        new Date().toISOString()
    ]);

    return {
        message: "Account created successfully."
    };
}

/* ADD SELECTION */

function addSelection(b) {
    const user = auth(b.token, "selection");

    const kind = String(b.kind);
    const room = String(b.room);
    const name = cleanName(b.name);

    if (!["King", "Queen"].includes(kind)) {
        throw new Error("Invalid selection type.");
    }

    if (!["A", "B", "C", "D"].includes(room)) {
        throw new Error("Invalid room.");
    }

    if (!name || name.length > 100) {
        throw new Error("Invalid candidate name.");
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);

    try {
        const candidateSheet = getSheet(CANDIDATES);
        const rows = candidateSheet.getDataRange().getValues();

        const normalized = normalizeName(name);

        let candidateId = null;

        for (let i = 1; i < rows.length; i++) {
            if (
                rows[i][1] === kind &&
                rows[i][2] === room &&
                rows[i][4] === normalized
            ) {
                candidateId = String(rows[i][0]);
                break;
            }
        }

        if (!candidateId) {
            candidateId = Utilities.getUuid();

            candidateSheet.appendRow([
                candidateId,
                kind,
                room,
                name,
                normalized,
                new Date().toISOString()
            ]);
        }

        const selectionSheet = getSheet(SELECTIONS);
        const selectionRows = selectionSheet.getDataRange().getValues();

        for (let i = 1; i < selectionRows.length; i++) {
            if (
                String(selectionRows[i][1]) === user.userId &&
                String(selectionRows[i][2]) === candidateId
            ) {
                throw new Error(
                    "You have already selected this candidate."
                );
            }
        }

        selectionSheet.appendRow([
            Utilities.getUuid(),
            user.userId,
            candidateId,
            new Date().toISOString()
        ]);

        return {
            message: "Selection saved successfully."
        };

    } finally {
        lock.releaseLock();
    }
}

/* PERSONAL SELECTION HISTORY */

function mySelections(b) {
    const user = auth(b.token, "selection");

    const candidates = mapCandidates();

    const rows = getSheet(SELECTIONS)
        .getDataRange()
        .getValues();

    const items = [];

    for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][1]) !== user.userId) continue;

        const candidate = candidates[String(rows[i][2])];

        if (!candidate) continue;

        items.push({
            selectionId: String(rows[i][0]),
            kind: candidate.kind,
            room: candidate.room,
            name: candidate.name,
            createdAt: formatDate(rows[i][3])
        });
    }

    items.sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
    );

    return { items };
}

/* REMOVE PERSONAL SELECTION */

function removeSelection(b) {
    const user = auth(b.token, "selection");

    const sheet = getSheet(SELECTIONS);
    const rows = sheet.getDataRange().getValues();

    for (let i = rows.length - 1; i >= 1; i--) {
        const sameId =
            String(rows[i][0]) === String(b.selectionId);

        const sameUser =
            String(rows[i][1]) === user.userId;

        if (sameId && sameUser) {
            sheet.deleteRow(i + 1);

            return {
                message: "Selection removed."
            };
        }
    }

    throw new Error("Selection not found.");
}

/* ADMIN DASHBOARD */

function adminDashboard(b) {
    auth(b.token, "admin");

    const candidates = mapCandidates();

    const selections = getSheet(SELECTIONS)
        .getDataRange()
        .getValues();

    const counts = {};
    let total = 0;

    for (let i = 1; i < selections.length; i++) {
        const id = String(selections[i][2]);

        counts[id] = (counts[id] || 0) + 1;
        total++;
    }

    const all = Object.keys(candidates).map(id => ({
        kind: candidates[id].kind,
        room: candidates[id].room,
        name: candidates[id].name,
        count: counts[id] || 0
    }));

    const sortRows = (a, b) =>
        b.count - a.count ||
        a.name.localeCompare(b.name);

    const king = all
        .filter(x => x.kind === "King")
        .sort(sortRows);

    const queen = all
        .filter(x => x.kind === "Queen")
        .sort(sortRows);

    const users = getSheet(USERS)
        .getDataRange()
        .getValues();

    return {
        totalSelections: total,
        king: king,
        queen: queen,
        all: all,
        userCount: Math.max(0, users.length - 1)
    };
}

/* AUTHENTICATION */

function auth(token, requiredRole) {
    if (!token) {
        throw new Error("Please sign in again.");
    }

    const sessionRows = getSheet(SESSIONS)
        .getDataRange()
        .getValues();

    let userId = null;

    for (let i = sessionRows.length - 1; i >= 1; i--) {
        if (String(sessionRows[i][0]) === String(token)) {
            if (
                new Date(sessionRows[i][2]).getTime() <
                Date.now()
            ) {
                throw new Error("Session expired.");
            }

            userId = String(sessionRows[i][1]);
            break;
        }
    }

    if (!userId) {
        throw new Error("Invalid session.");
    }

    const users = getSheet(USERS)
        .getDataRange()
        .getValues();

    for (let i = 1; i < users.length; i++) {
        if (String(users[i][0]) !== userId) continue;

        const user = {
            userId: userId,
            username: String(users[i][1]),
            role: String(users[i][4])
        };

        if (user.role !== requiredRole) {
            throw new Error("Permission denied.");
        }

        return user;
    }

    throw new Error("User not found.");
}

/* HELPERS */

function mapCandidates() {
    const rows = getSheet(CANDIDATES)
        .getDataRange()
        .getValues();

    const result = {};

    for (let i = 1; i < rows.length; i++) {
        result[String(rows[i][0])] = {
            kind: String(rows[i][1]),
            room: String(rows[i][2]),
            name: String(rows[i][3])
        };
    }

    return result;
}

function getSheet(name) {
    const sheet = SpreadsheetApp
        .getActiveSpreadsheet()
        .getSheetByName(name);

    if (!sheet) {
        throw new Error("Missing sheet: " + name);
    }

    return sheet;
}

function findRow(sheet, column, value) {
    const rows = sheet.getDataRange().getValues();

    for (let i = 1; i < rows.length; i++) {
        if (
            String(rows[i][column - 1]).toLowerCase() ===
            String(value).toLowerCase()
        ) {
            return i + 1;
        }
    }

    return null;
}

function cleanUsername(value) {
    return String(value || "").trim().toLowerCase();
}

function cleanName(value) {
    return String(value || "").trim().replace(/\s+/g, " ");
}

function normalizeName(value) {
    return cleanName(value).toLocaleLowerCase();
}

function passwordHash(password, salt) {
    const bytes = Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256,
        salt + "|" + password,
        Utilities.Charset.UTF_8
    );

    return bytes.map(byte =>
        (byte + 256).toString(16).slice(-2)
    ).join("");
}

function formatDate(value) {
    return value instanceof Date
        ? Utilities.formatDate(
            value,
            Session.getScriptTimeZone(),
            "yyyy-MM-dd HH:mm"
        )
        : String(value || "");
}

function json(data) {
    return ContentService
        .createTextOutput(JSON.stringify(data))
        .setMimeType(ContentService.MimeType.JSON);
}
