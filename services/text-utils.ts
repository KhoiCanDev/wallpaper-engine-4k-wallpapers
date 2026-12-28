export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Removes parenthetical pronunciation/non-Latin glosses that render poorly in
 * bundled Latin-only monospace fonts, and normalizes spaces.
 */
export function cleanWikiPlainText(text: string): string {
  return text
    .replace(
      /\s*\((?:[^()]*?(?:pronounced|\/[^/]+\/|\[[^\]]+\]|[^\u0000-\u024F\u1E00-\u1EFF\u2013\u2014\u2018\u2019\u201C\u201D\u2212\s.,;:'"?!-]))[^()]*\)/gi,
      ''
    )
    .replace(/\s*\((?:[^()]*\b(?:pictured|depicted)\b[^()]*)\)/gi, '')
    .replace(/\s*\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:?!])/g, '$1')
    .trim();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

/**
 * Caps text to `maxWords`, preferring complete sentence boundaries when at
 * least the first sentence fits within the budget.
 */
export function trimToWordLimit(text: string, maxWords = 45): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0 || countWords(cleaned) <= maxWords) {
    return cleaned;
  }

  const sentences = cleaned.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g);
  if (sentences && sentences.length > 1) {
    let acc = '';
    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (!sentence) continue;
      const candidate = acc ? `${acc} ${sentence}` : sentence;
      if (countWords(candidate) <= maxWords) {
        acc = candidate;
      } else {
        break;
      }
    }
    if (acc.length > 0) {
      return acc;
    }
  }

  const words = cleaned.split(/\s+/).slice(0, maxWords);
  const joined = words.join(' ').replace(/[.,;:!?-]+$/, '');
  return `${joined}...`;
}

export async function decodeGzipBase64Json<T>(base64Gz: string): Promise<T | null> {
  if (
    !base64Gz ||
    typeof DecompressionStream !== 'function' ||
    typeof atob !== 'function'
  ) {
    return null;
  }
  try {
    const binary = atob(base64Gz);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(
        new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>
      );
    return (await new Response(stream).json()) as T;
  } catch {
    return null;
  }
}
