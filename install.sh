#!/usr/bin/env bash
# Install into an existing checkout of daovanhung-dev/hung-quynh-our-story.
# Does not reset branches, commit, push, or deploy.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="$(cd "${1:-.}" && pwd)"
if [[ ! -f "$TARGET/package.json" || ! -f "$TARGET/src/app/app.routes.ts" || ! -f "$TARGET/src/app/core/content/hub.content.ts" || ! -d "$TARGET/src/app/features/our-home" ]]; then
  echo 'ERROR: Provide path to the existing hung-quynh-our-story repository (with Angular source).' >&2
  exit 1
fi
if ! grep -q '"name": "hung-quynh-our-story"' "$TARGET/package.json"; then
  echo 'ERROR: The target package is not hung-quynh-our-story.' >&2
  exit 1
fi
if command -v git >/dev/null 2>&1 && git -C "$TARGET" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo 'Existing changes will be preserved. Current git status:'
  git -C "$TARGET" status --short || true
fi
# Validate both integration anchors BEFORE any write.
node - "$TARGET" <<'NODE'
const fs=require('fs');const path=require('path');const target=process.argv[2];
const route=fs.readFileSync(path.join(target,'src/app/app.routes.ts'),'utf8');
const hub=fs.readFileSync(path.join(target,'src/app/core/content/hub.content.ts'),'utf8');
if(!route.includes("path: 'october-20'") && !route.includes("  {\n    path: 'our-home',")) throw Error('Angular routes changed; cannot safely insert new route.');
if(!hub.includes("id: 'october-20-2026'") && !hub.includes('export const EVENT_ITEMS: readonly HubItem[] = [\n')) throw Error('Hub structure changed; cannot safely insert 20/10 event.');
NODE
# Backups are kept outside the repository to avoid accidental publication.
BACKUP="$(mktemp -d "${TMPDIR:-/tmp}/hq-oct20-backup.XXXXXX")"
cp "$TARGET/src/app/app.routes.ts" "$BACKUP/app.routes.ts"
cp "$TARGET/src/app/core/content/hub.content.ts" "$BACKUP/hub.content.ts"
mkdir -p "$TARGET/src/app/features/october-20" "$TARGET/public/october-20" "$TARGET/public/content" "$TARGET/test" "$TARGET/e2e" "$TARGET/docs"
cp "$HERE/src/app/features/october-20/"* "$TARGET/src/app/features/october-20/"
cp "$HERE/public/october-20/"* "$TARGET/public/october-20/"
cp "$HERE/public/content/october-20-letter.md" "$TARGET/public/content/"
cp "$HERE/test/october-20-content.test.mjs" "$TARGET/test/"
cp "$HERE/e2e/october-20.spec.ts" "$TARGET/e2e/"
cp "$HERE/docs/OCTOBER_20_DESIGN_AND_QA.md" "$TARGET/docs/"
node - "$TARGET" <<'NODE'
const fs=require('fs');const path=require('path');const target=process.argv[2];
const routeFile=path.join(target,'src/app/app.routes.ts');
const hubFile=path.join(target,'src/app/core/content/hub.content.ts');
let routes=fs.readFileSync(routeFile,'utf8');
if(!routes.includes("path: 'october-20'")){
  const marker="  {\n    path: 'our-home',";
  const block="  {\n    path: 'october-20',\n    loadComponent: () => import('./features/october-20/october-20.page').then((m) => m.October20Page)\n  },\n";
  routes=routes.replace(marker,block+marker);
  fs.writeFileSync(routeFile,routes);
}
let hub=fs.readFileSync(hubFile,'utf8');
if(!hub.includes("id: 'october-20-2026'")){
  const marker='export const EVENT_ITEMS: readonly HubItem[] = [\n';
  const block="  {\n    id: 'october-20-2026',\n    category: 'event',\n    title: 'Gửi vợ yêu · 20 tháng 10',\n    description: 'Một lá thư thật dài, một khu vườn mùa hạ và một trời thương nhớ dành cho Quỳnh.',\n    dateLabel: '20 · 10 · 2026',\n    route: '/october-20',\n    status: 'available'\n  },\n";
  hub=hub.replace(marker,marker+block);
  fs.writeFileSync(hubFile,hub);
}
console.log('Integrated /october-20 route and 20/10 event card.');
NODE
echo "Source integration complete. Safety copies: $BACKUP"
echo "Next: cd '$TARGET' && node --test test/october-20-content.test.mjs && npm run build:pages"
echo "The source is not committed, pushed or deployed by this installer."
