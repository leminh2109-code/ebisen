// db:push an toàn: database này dùng chung với Life OS.
// KHÔNG BAO GIỜ `migration repair --status reverted` — lần push sau sẽ chạy lại
// migration cũ và ghi đè view P&L (mất lương/thưởng).
import { execFileSync, spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const cli = 'node_modules/.bin/supabase'

const raw = execFileSync(cli, ['migration', 'list', '--output-format', 'json'], { encoding: 'utf8' })
const { migrations } = JSON.parse(raw.slice(raw.indexOf('{')))

for (const { local, remote } of migrations) {
  if (local || !remote) continue
  writeFileSync(
    `supabase/migrations/${remote}_other_project.sql`,
    '-- Giữ chỗ: migration của dự án khác dùng chung database. Không sửa.\n',
  )
  console.log(`Thêm file giữ chỗ cho ${remote} (dự án khác).`)
}

const pending = migrations.filter((m) => m.local && !m.remote).map((m) => m.local)
if (pending.length > 2 && !process.argv.includes('--force')) {
  console.error(`\nDỪNG: ${pending.length} migration đang chờ chạy: ${pending.join(', ')}`)
  console.error('Nhiều khả năng sổ migration bị đánh dấu nhầm. Chạy lại chúng có thể ghi đè view P&L.')
  console.error('Sửa bằng: npx supabase migration repair --status applied <các version đã chạy rồi>')
  process.exit(1)
}

process.exit(spawnSync(cli, ['db', 'push'], { stdio: 'inherit' }).status ?? 1)
