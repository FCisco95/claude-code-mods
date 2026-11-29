import { expect, test } from 'claude-code/testing'

import { extractFacts, renderFacts } from '../hooks/facts'
import { REDACTED, redactSecrets } from '../hooks/redact'

test('secret values are taken out, their names stay', async () => {
  const text = [
    'curl -H "Authorization: Bearer abc123def456ghi789" https://api.example.com',
    'export GITHUB_TOKEN=ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'DB_PASSWORD="s3cr3t-Pass"',
    '{"api_key": "AKIAABCDEFGHIJKLMNOP"}',
    'postgres://admin:hunter22@db.local:5432/app',
    'mytool --password hunter22 --verbose',
    'key sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUV',
    'jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N',
    '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n-----END RSA PRIVATE KEY-----',
  ].join('\n')
  const out = redactSecrets(text)

  for (const secret of ['abc123def456ghi789', 'ghp_aaaa', 's3cr3t-Pass', 'AKIAABCDEFGHIJKLMNOP', 'hunter22', 'sk-ant-api03', 'eyJhbGci', 'MIIEowIBAAKCAQEA']) {
    expect(out).not.toContain(secret)
  }

  expect(out).toContain('GITHUB_TOKEN=')
  expect(out).toContain('DB_PASSWORD=')
  expect(out).toContain('postgres://admin:')
  expect(out).toContain('db.local:5432/app')
  expect(out).toContain('--verbose')
  expect(out).toContain(REDACTED)
})

test('ordinary prose and paths are left alone', async () => {
  const text = 'The chat passed 250k tokens. Edit `src/auth/token.ts` and run `npm test`. See https://example.com/docs.'

  expect(redactSecrets(text)).toBe(text)
})

test('the handoff appendix no longer lists shell commands', async () => {
  const facts = extractFacts([
    { role: 'assistant', text: 'Running.', toolUses: [{ tool_use_id: 'b1', tool: 'Bash', input: { command: 'mysql --password=hunter22' } }] },
  ])

  expect(renderFacts(facts)).not.toContain('hunter22')
  expect(renderFacts(facts)).not.toContain('shell commands')
})
