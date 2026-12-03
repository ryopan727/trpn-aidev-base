import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const root = path.resolve('../..')
const temporary = mkdtempSync(path.join(tmpdir(), 'trpn-fe-'))
const project =
  'trpn-fe-' +
  createHash('sha256')
    .update(root + temporary)
    .digest('hex')
    .slice(0, 10)
const envFile = path.join(temporary, '.env')
writeFileSync(
  envFile,
  [
    'DB_NAME=tasks',
    'DB_USER=dev',
    'DB_PASSWORD=local-dev',
    'TEST_DB_NAME=frontend_test',
    'TEST_DB_USER=frontend_test',
    'TEST_DB_PASSWORD=local-test',
  ].join('\n'),
)
const compose = [
  'compose',
  '--profile',
  'test',
  '--project-name',
  project,
  '--env-file',
  envFile,
  '-f',
  path.join(root, 'compose.yaml'),
  '-f',
  path.join(root, 'compose.frontend-test.yaml'),
]

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options })
  if (result.error) throw result.error
  if (result.status !== 0)
    throw new Error(command + ' exited with ' + result.status)
  return result
}

try {
  run('docker', [...compose, 'up', '-d', '--wait', 'db-test'])
  run('docker', [...compose, 'run', '--rm', 'flyway-test', 'migrate'])
  run('docker', [...compose, 'up', '-d', '--build', '--wait', 'api-test'])
  const port = run('docker', [...compose, 'port', 'api-test', '8000'], {
    encoding: 'utf8',
    stdio: 'pipe',
  }).stdout.trim()
  run('npm', ['run', 'test:e2e'], {
    env: {
      ...process.env,
      API_PROXY_TARGET: 'http://' + port,
      E2E_COMPOSE_ARGS: JSON.stringify(compose),
    },
  })
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  // This project and its test-only volumes belong to this runner.
  try {
    run('docker', [...compose, 'down', '--volumes', '--remove-orphans'])
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
  rmSync(temporary, { recursive: true, force: true })
}
