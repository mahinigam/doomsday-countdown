import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import * as esbuild from "esbuild";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

execFileSync("npx", ["rescript"], { stdio: "inherit" });

await esbuild.build({
  entryPoints: ["src/main.js"],
  bundle: true,
  minify: true,
  format: "esm",
  outfile: "dist/app.js",
});

cpSync("public", "dist", { recursive: true });
console.log("Built Halogen Doomsday Clock -> dist/");
