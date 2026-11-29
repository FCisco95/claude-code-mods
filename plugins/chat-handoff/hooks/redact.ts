// Takes secret values out of a handoff before it is shown, saved or sent to a model. Pure: no engine calls.
//
// Pattern matching cannot find every secret, so this is one layer of three: the handoff no longer lists
// shell commands, the model is told never to write secret values, and this pass catches what slips through.

export const REDACTED = '<REDACTED>'

type Rule = { re: RegExp; to: string }

// The names a secret goes by in `name=value`, `name: value`, `"name": "value"` and `--name value`.
const KEY = String.raw`(?:api[_-]?key|apikey|access[_-]?key(?:[_-]?id)?|secret(?:[_-]?key)?|client[_-]?secret|auth[_-]?token|access[_-]?token|refresh[_-]?token|bearer|token|password|passwd|pwd|passphrase|private[_-]?key|session[_-]?id|cookie)`

const RULES: Rule[] = [
  // A whole private key block.
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, to: REDACTED },
  // Authorization and cookie headers, whatever the scheme.
  { re: /\b(Authorization|Proxy-Authorization|Cookie|Set-Cookie|X-Api-Key|Api-Key)(["']?\s*[:=]\s*["']?)(?:(?:Bearer|Basic|Token|Digest)\s+)?[^\s"'\\]+/gi, to: `$1$2${REDACTED}` },
  // Credentials inside a URL: scheme://user:password@host.
  { re: /\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@/]+@/gi, to: `$1${REDACTED}@` },
  // Well-known token shapes.
  { re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}/g, to: REDACTED },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/g, to: REDACTED },
  { re: /\bgithub_pat_[A-Za-z0-9_]{20,}/g, to: REDACTED },
  { re: /\bglpat-[A-Za-z0-9_-]{20,}/g, to: REDACTED },
  { re: /\bxox[abposr]-[A-Za-z0-9-]{10,}/g, to: REDACTED },
  { re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, to: REDACTED },
  { re: /\bAIza[0-9A-Za-z_-]{35}\b/g, to: REDACTED },
  { re: /\b(?:sk|rk|pk)_(?:live|test)_[0-9A-Za-z]{16,}/g, to: REDACTED },
  { re: /\bnpm_[A-Za-z0-9]{36}\b/g, to: REDACTED },
  // A JSON web token.
  { re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, to: REDACTED },
  // Command-line flags: --password secret, --token=secret.
  { re: new RegExp(String.raw`(--?${KEY})([= ]+)(?!${REDACTED})["']?[^\s"']+["']?`, 'gi'), to: `$1$2${REDACTED}` },
  // name=value and name: value, in code, config, env files and JSON. A value already redacted is left alone.
  { re: new RegExp(String.raw`(\b[A-Za-z0-9_]*${KEY}[A-Za-z0-9_]*["']?\s*[:=]\s*)(?!${REDACTED})(["']?)[^\s"',;}&]{3,}\2`, 'gi'), to: `$1$2${REDACTED}$2` },
]

export const redactSecrets = (text: string): string => RULES.reduce((out, rule) => out.replace(rule.re, rule.to), text)
