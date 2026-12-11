import { isInTwoHourAlertWindow } from "../lib/doomsdayGate.mjs";

export default async function handler(req, res) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.authorization !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ ok: false, reason: "Unauthorized" });
  }

  const now = Date.now();
  if (!isInTwoHourAlertWindow(now)) {
    return res.status(403).json({
      ok: false,
      reason: "Not within the 2-hour pre-Doomsday window (Dec 17, 10:45 AM IST).",
    });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.ALERT_EMAIL_TO;
  const fromEmail = process.env.ALERT_EMAIL_FROM || "Doomsday Clock <onboarding@resend.dev>";

  if (!apiKey || !toEmail) {
    return res.status(500).json({
      ok: false,
      reason: "Missing RESEND_API_KEY or ALERT_EMAIL_TO",
    });
  }

  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject: "Its time for Doom — 2 Hours Remaining",
      html: `
        <div style="background:#030a06;color:#e2f2e8;padding:32px;font-family:Georgia,serif;border:1px solid #d4af37;">
          <h1 style="color:#e2b94f;letter-spacing:0.12em;margin:0 0 12px;">ITS TIME FOR DOOM</h1>
          <p style="font-size:15px;line-height:1.6;margin:0;">
            2 hours remain until <strong>December 17, 12:45 PM IST</strong>.
          </p>
          <p style="font-size:13px;color:#8cb099;margin-top:16px;">
            At zero, the Halogen Doomsday Clock will burn out and undeploy itself from Vercel.
          </p>
        </div>
      `,
    }),
  });

  if (!resp.ok) {
    const detail = await resp.text();
    return res.status(resp.status).json({ ok: false, detail });
  }

  const data = await resp.json();
  return res.status(200).json({ ok: true, id: data.id });
}
