const VIDEO_EXTENSIONS: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
}

/** Some browsers report an empty type for `.mov` and friends; fall back to the extension. */
export function getFileMimeType(file: Pick<File, 'name' | 'type'>): string {
  if (file.type) return file.type
  const extension = file.name.split('.').pop()?.toLowerCase() || ''
  return VIDEO_EXTENSIONS[extension] || ''
}

/** Matches a MIME type against accept patterns such as `video/*` or `video/mp4`. */
export function isAcceptedMimeType(mimeType: string, accepted: string[]): boolean {
  const type = mimeType.toLowerCase()
  if (!type) return false
  return accepted.some((pattern) => {
    const normalized = pattern.trim().toLowerCase()
    if (normalized === '*' || normalized === '*/*') return true
    if (normalized.endsWith('/*')) return type.startsWith(normalized.slice(0, -1))
    return type === normalized
  })
}
