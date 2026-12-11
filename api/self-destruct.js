import { canSelfDestruct } from "../lib/doomsdayGate.mjs";

export default async function handler(req, res) {
  const now = Date.now();
  if (!canSelfDestruct(now)) {
    return res.status(403).json({
      ok: false,
      reason: "Countdown has not reached December 17, 12:45 PM IST yet.",
    });
  }

  const token = process.env.VERCEL_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  const deploymentId = process.env.VERCEL_DEPLOYMENT_ID;
  const teamQuery = process.env.VERCEL_TEAM_ID
    ? `?teamId=${encodeURIComponent(process.env.VERCEL_TEAM_ID)}`
    : "";

  if (!token) {
    return res.status(500).json({ ok: false, reason: "Missing VERCEL_TOKEN" });
  }

  // Prefer deleting the entire project if VERCEL_PROJECT_ID is set; otherwise undeploy current deployment
  const endpoint = projectId
    ? `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}${teamQuery}`
    : deploymentId
      ? `https://api.vercel.com/v13/deployments/${encodeURIComponent(deploymentId)}${teamQuery}`
      : null;

  if (!endpoint) {
    return res.status(500).json({
      ok: false,
      reason: "Missing VERCEL_PROJECT_ID or VERCEL_DEPLOYMENT_ID",
    });
  }

  const resp = await fetch(endpoint, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!resp.ok) {
    const detail = await resp.text();
    return res.status(resp.status).json({ ok: false, detail });
  }

  return res.status(200).json({ ok: true, terminatedAt: new Date(now).toISOString() });
}
