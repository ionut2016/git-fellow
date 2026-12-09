export function redact(message: string, secrets: Array<string | null | undefined>): string {
  let output = message
  for (const secret of secrets) {
    if (!secret || secret.length < 4) continue
    output = output.split(secret).join('••••')
    output = output.split(encodeURIComponent(secret)).join('••••')
  }
  return output
}
