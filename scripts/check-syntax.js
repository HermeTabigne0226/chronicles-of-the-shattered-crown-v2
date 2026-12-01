const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const srcDir = path.resolve(__dirname, "..", "src");

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectJsFiles(full));
    } else if (entry.name.endsWith(".js")) {
      out.push(full);
    }
  }
  return out;
}

const files = collectJsFiles(srcDir);
for (const full of files) {
  const res = spawnSync(process.execPath, ["--input-type=module", "--check"], {
    input: fs.readFileSync(full, "utf8"),
    encoding: "utf8",
  });
  if (res.status !== 0) {
    console.error(`Syntax error in ${path.relative(srcDir, full)}:\n${res.stderr}`);
    process.exit(res.status || 1);
  }
}
console.log(`Syntax check passed for ${files.length} ES modules.`);
