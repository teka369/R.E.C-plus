/** Keep prose sanitization and the legacy password verifier on the same
 * historical normalization contract. Do not use this for new credentials. */
export function normalizeTextInput(value: string, preserveLines = false) {
  const trimmed = (
    preserveLines ? value.replace(/\r\n?/g, '\n') : value
  ).trim();
  return Array.from(trimmed)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return (
        (code >= 32 && code !== 127) ||
        (preserveLines && (code === 10 || code === 9))
      );
    })
    .join('');
}
