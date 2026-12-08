
export default async function handler(req, res) {

    if (req.method !== "POST") {
        return res.status(405).json({
            ok: false,
            error: "Method not allowed"
        });
    }

    const appUrl = process.env.APPS_SCRIPT_URL;
    const secret = process.env.APPS_SCRIPT_SECRET;

    if (!appUrl || !secret) {
        return res.status(500).json({
            ok: false,
            error: "Server configuration is incomplete."
        });
    }

    try {
        const response = await fetch(appUrl, {
            method: "POST",
            headers: {
                "Content-Type": "text/plain;charset=utf-8"
            },
            body: JSON.stringify({
                ...req.body,
                serverSecret: secret
            }),
            redirect: "follow"
        });

        const text = await response.text();

        let data;

        try {
            data = JSON.parse(text);
        } catch {
            return res.status(502).json({
                ok: false,
                error: "Invalid response from Google Apps Script."
            });
        }

        return res.status(200).json(data);

    } catch (error) {
        return res.status(502).json({
            ok: false,
            error: "Could not connect to data service."
        });
    }
}
