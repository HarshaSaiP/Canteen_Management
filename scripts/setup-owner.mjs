
import { randomBytes, scryptSync } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'

function ask(question, defaultValue = '') {
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  })

  return new Promise((resolve) => {
    prompt.question(question, (answer) => {
      prompt.close()
      resolve(answer.trim() || defaultValue)
    })
  })
}

function askHidden(question) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error(
      'Run this command in an interactive terminal so the password can be entered without echoing.'
    )
  }

  return new Promise((resolve, reject) => {
    const input = process.stdin
    let value = ''

    process.stdout.write(question)
    input.setRawMode(true)
    input.resume()
    input.setEncoding('utf8')

    function finish(error) {
      input.setRawMode(false)
      input.pause()
      input.removeListener('data', onData)
      process.stdout.write('\n')

      if (error) reject(error)
      else resolve(value)
    }

    function onData(key) {
      if (key === '\u0003') {
        finish(new Error('Owner setup cancelled.'))
      } else if (key === '\r' || key === '\n') {
        finish()
      } else if (key === '\u007f' || key === '\b') {
        value = value.slice(0, -1)
        process.stdout.write('\b \b')
      } else if (!key.startsWith('\u001b')) {
        value += key
        process.stdout.write('*')
      }
    }

    input.on('data', onData)
  })
}

const username = await ask('Owner username [Prabhu]: ', 'Prabhu')

if (!/^[\p{L}\p{N}._-]{1,64}$/u.test(username)) {
  throw new Error(
    'Username may contain letters, numbers, periods, underscores, and hyphens only.'
  )
}

const password = await askHidden('Owner password: ')

if (password.length < 12) {
  throw new Error('Use a password with at least 12 characters.')
}

// Generate a random hexadecimal salt.
const salt = randomBytes(16).toString('hex')

// IMPORTANT: Convert hexadecimal salt into bytes before hashing.
const hash = scryptSync(
  password,
  Buffer.from(salt, 'hex'),
  64
).toString('hex')

const configPath = '.env.local'
let existing = ''

try {
  existing = await readFile(configPath, 'utf8')
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

const retainedLines = existing
  .split(/\r?\n/)
  .filter(
    (line) =>
      !/^(OWNER_USERNAME|OWNER_PASSWORD_SALT|OWNER_PASSWORD_HASH)=/.test(line)
  )
  .filter(Boolean)

retainedLines.push(
  `OWNER_USERNAME=${username}`,
  `OWNER_PASSWORD_SALT=${salt}`,
  `OWNER_PASSWORD_HASH=${hash}`
)

await writeFile(
  configPath,
  `${retainedLines.join('\n')}\n`,
  {
    encoding: 'utf8',
    mode: 0o600,
  }
)

process.stdout.write(
  'Owner credentials configured. The password itself was not saved.\n'
)
