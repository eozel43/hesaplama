#!/usr/bin/env bash
# Stop: Claude turu bitirmeden önce tüm Playwright paketini çalıştırır.
# Test kırıksa exit 2 ile döner; Claude durmaz, hatayı görür ve düzeltmeye devam eder.
# (Playwright hata bulunca 1 döndürür; 1 engellemez, bu yüzden 2'ye çeviriyoruz.)
#
# Gereksiz koşuları önlemek için ilgili dosyaların içerik özeti tutulur:
#  - Son başarılı koşudan beri hiçbir şey değişmediyse testler atlanır.
#  - Claude aynı kırık kodla ikinci kez durmaya çalışırsa sonsuz döngüye girmemek için bırakılır.

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

state=".claude/hooks/.state"
mkdir -p "$state"

input=$(cat)
active=$(printf '%s' "$input" | node -e '
let s = "";
process.stdin.on("data", d => s += d).on("end", () => {
  try { process.stdout.write(JSON.parse(s).stop_hook_active ? "1" : "0"); } catch { process.stdout.write("0"); }
});
')

# Uygulamayı ve testleri etkileyen dosyaların içerik özeti
fp=$(git ls-files -co --exclude-standard -- src tests public index.html package.json package-lock.json \
       playwright.config.ts vite.config.ts tailwind.config.js postcss.config.js tsconfig.json \
       tsconfig.app.json tsconfig.node.json 2>/dev/null \
     | while IFS= read -r p; do [ -f "$p" ] && printf '%s\n' "$p"; done \
     | git hash-object --stdin-paths 2>/dev/null | git hash-object --stdin)

[ -n "$fp" ] && [ "$fp" = "$(cat "$state/pass" 2>/dev/null)" ] && exit 0
[ "$active" = "1" ] && [ -n "$fp" ] && [ "$fp" = "$(cat "$state/fail" 2>/dev/null)" ] && exit 0

# --reporter=line: HTML raporunu (git'te izlenen playwright-report/) her koşuda değiştirmesin
# --output: test-results/ yerine buraya yazsın
# --retries=1: yük altında page.goto zaman aşımı gibi tek seferlik takılmalar engellemesin;
#              gerçekten kırık test iki denemede de düşer ve yine yakalanır
out=$(npx --no-install playwright test --reporter=line --retries=1 --output="$state/test-results" 2>&1)
if [ $? -ne 0 ]; then
  printf '%s' "$fp" > "$state/fail"
  echo "Playwright testleri başarısız — düzeltmeden bitirme:" >&2
  printf '%s\n' "$out" | tail -60 >&2
  exit 2
fi

printf '%s' "$fp" > "$state/pass"
rm -f "$state/fail"
exit 0
