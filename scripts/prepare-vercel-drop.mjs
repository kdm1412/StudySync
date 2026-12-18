import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

writeFileSync(
  new URL("../dist/vercel.json", import.meta.url),
  JSON.stringify({ rewrites: [{ source: "/(.*)", destination: "/index.html" }] }, null, 2) + "\n",
);

const projectFile = new URL("../.vercel/project.json", import.meta.url);
if (existsSync(projectFile)) {
  const { projectId, orgId, projectName } = JSON.parse(readFileSync(projectFile, "utf8"));
  mkdirSync(new URL("../dist/.vercel/", import.meta.url), { recursive: true });
  writeFileSync(
    new URL("../dist/.vercel/project.json", import.meta.url),
    JSON.stringify({ projectId, orgId, projectName }, null, 2) + "\n",
  );
}

console.log("Vercel Drop folder ready: dist");
