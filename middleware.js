import { canSelfDestruct } from "./lib/doomsdayGate.mjs";

export const config = {
  matcher: ["/((?!api/self-destruct).*)"],
};

export default function middleware() {
  if (canSelfDestruct(Date.now())) {
    return new Response(
      `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>410 Gone</title></head>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#030a06;color:#d4af37;font-family:Georgia,serif;letter-spacing:0.16em;">
  <div style="text-align:center;">
    <div style="font-size:20px;">ITS TIME FOR DOOM</div>
    <div style="margin-top:10px;font-size:12px;color:#6c8b76;">410 GONE · DEPLOYMENT TERMINATED</div>
  </div>
</body>
</html>`,
      {
        status: 410,
        headers: { "content-type": "text/html; charset=utf-8" },
      }
    );
  }
}
