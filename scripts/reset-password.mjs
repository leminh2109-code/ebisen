// Đặt lại mật khẩu đăng nhập app (chạy local, cần SUPABASE_SERVICE_ROLE_KEY).
import { createClient } from '@supabase/supabase-js'
import { createInterface } from 'node:readline/promises'
import { emitKeypressEvents } from 'node:readline'

function fail(message) {
  console.error(message)
  process.exit(1)
}

// Đọc mật khẩu, mỗi ký tự hiện thành một dấu *.
function askHidden(question) {
  return new Promise((resolve) => {
    let value = ''
    process.stdout.write(question)
    emitKeypressEvents(process.stdin)
    process.stdin.setRawMode(true)
    process.stdin.resume()
    const onKey = (char, key = {}) => {
      if (key.ctrl && key.name === 'c') {
        process.stdin.setRawMode(false)
        fail('\nĐã hủy.')
      } else if (key.name === 'return' || key.name === 'enter') {
        process.stdin.off('keypress', onKey)
        process.stdin.setRawMode(false)
        process.stdin.pause()
        process.stdout.write('\n')
        resolve(value)
      } else if (key.name === 'backspace') {
        if (value) process.stdout.write('\b \b')
        value = value.slice(0, -1)
      } else if (char && !key.ctrl && char >= ' ') {
        value += char
        process.stdout.write('*')
      }
    }
    process.stdin.on('keypress', onKey)
  })
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
)

const { data, error } = await supabase.auth.admin.listUsers()
if (error) fail(`Không đọc được danh sách tài khoản: ${error.message}`)

console.log('\nCác tài khoản hiện có:')
data.users.forEach((u, i) => console.log(`  ${i + 1}. ${u.email}`))

const rl = createInterface({ input: process.stdin, output: process.stdout })
const choice = await rl.question('\nChọn số tài khoản: ')
rl.close()
const user = data.users[Number(choice) - 1]
if (!user) fail('Số không hợp lệ.')

const password = await askHidden('Mật khẩu mới (ít nhất 8 ký tự): ')
if (password.length < 8) fail('Mật khẩu quá ngắn.')
if (/[^\x20-\x7e]/.test(password)) fail('Mật khẩu bị dính dấu tiếng Việt, hãy tắt Telex rồi chạy lại.')
if (password !== (await askHidden('Gõ lại mật khẩu: '))) fail('Hai lần gõ không khớp.')

const { error: updateError } = await supabase.auth.admin.updateUserById(user.id, { password })
if (updateError) fail(`Lỗi: ${updateError.message}`)

console.log(`\nĐã đổi mật khẩu cho ${user.email}.`)
