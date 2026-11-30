#!/usr/bin/env bash
# PostToolUse (Write|Edit): sadece düzenlenen .ts/.tsx dosyasını ESLint'ten geçirir.
# Hata varsa exit 2 ile döner; Claude hatayı görür ve düzeltmek zorunda kalır.
# (ESLint hata bulunca 1 döndürür; 1 engellemez, bu yüzden 2'ye çeviriyoruz.)

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

# stdin'deki JSON'dan dosya yolunu al; proje içindeki göreli yola çevir.
# Proje dışı, node_modules, dist veya .ts/.tsx olmayan dosyalar için boş döner.
rel=$(node -e '
let s = "";
process.stdin.on("data", d => s += d).on("end", () => {
  try {
    const path = require("path");
    const j = JSON.parse(s);
    const f = (j.tool_input && j.tool_input.file_path) || (j.tool_response && j.tool_response.filePath) || "";
    if (!f) return;
    const r = path.relative(process.cwd(), path.resolve(f));
    if (!r || r.startsWith("..") || path.isAbsolute(r)) return;
    if (/^(node_modules|dist)[\\/]/.test(r)) return;
    if (!/\.(ts|tsx)$/.test(r)) return;
    process.stdout.write(r);
  } catch {}
});
')

[ -z "$rel" ] && exit 0
[ -f "$rel" ] || exit 0

out=$(npx --no-install eslint "$rel" 2>&1)
if [ $? -ne 0 ]; then
  echo "ESLint hatası ($rel) — düzeltmeden devam etme:" >&2
  echo "$out" >&2
  exit 2
fi
exit 0
