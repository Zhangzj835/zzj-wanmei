/**
 * CLIP 文本 tokenizer（BPE），兼容 SD 1.x / SD-Turbo 的 77 token 输入。
 */
import { readFileSync } from 'fs'

const START = '<|startoftext|>'
const END = '<|endoftext|>'
const MAX_LEN = 77

function bytesToUnicode(): Map<number, string> {
  const bs: number[] = []
  for (let i = '!'.charCodeAt(0); i <= '~'.charCodeAt(0); i++) bs.push(i)
  for (let i = '¡'.charCodeAt(0); i <= '¬'.charCodeAt(0); i++) bs.push(i)
  for (let i = '®'.charCodeAt(0); i <= 'ÿ'.charCodeAt(0); i++) bs.push(i)
  const cs = bs.slice()
  let n = 0
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) {
      bs.push(b)
      cs.push(256 + n)
      n++
    }
  }
  const map = new Map<number, string>()
  for (let i = 0; i < bs.length; i++) {
    map.set(bs[i]!, String.fromCharCode(cs[i]!))
  }
  return map
}

function getPairs(word: string[]): string[] {
  const pairs: string[] = []
  if (word.length < 2) return pairs
  let prev = word[0]!
  for (let i = 1; i < word.length; i++) {
    pairs.push(`${prev} ${word[i]!}`)
    prev = word[i]!
  }
  return pairs
}

/** 简易分词（避免依赖 ES2018 unicode property escapes） */
function basicTokenize(text: string): string[] {
  const out: string[] = []
  // 拉丁词 / 数字 / 单个非 ASCII（含中文）/ 其它标点
  const re =
    /<\|startoftext\|>|<\|endoftext\|>|'s|'t|'re|'ve|'m|'ll|'d|[a-z0-9]+|[\u0080-\uffff]|[^\s\w]/gi
  let m: RegExpExecArray | null
  const cleaned = text.replace(/\s+/g, ' ').trim().toLowerCase()
  while ((m = re.exec(cleaned)) !== null) {
    if (m[0]) out.push(m[0])
  }
  return out
}

export class ClipTokenizer {
  private vocab: Record<string, number>
  private bpeRanks: Map<string, number>
  private cache = new Map<string, string>()
  private byteEncoder = bytesToUnicode()
  private bos: number
  private eos: number

  constructor(vocabPath: string, mergesPath: string) {
    this.vocab = JSON.parse(readFileSync(vocabPath, 'utf8')) as Record<string, number>
    this.bos = this.vocab[START] ?? 49406
    this.eos = this.vocab[END] ?? 49407

    const merges = readFileSync(mergesPath, 'utf8')
      .split(/\r?\n/)
      .slice(1)
      .filter((l) => l.trim().length > 0 && !l.startsWith('#'))
    this.bpeRanks = new Map()
    merges.forEach((line, i) => this.bpeRanks.set(line, i))
  }

  private bpe(token: string): string {
    if (this.cache.has(token)) return this.cache.get(token)!
    let word = Array.from(token)
    if (word.length === 0) return token
    word[word.length - 1] = `${word[word.length - 1]}</w>`
    let pairs = getPairs(word)
    if (pairs.length === 0) {
      const out = word.join('')
      this.cache.set(token, out)
      return out
    }
    for (;;) {
      let bigram: string | null = null
      let minRank = Infinity
      for (let pi = 0; pi < pairs.length; pi++) {
        const p = pairs[pi]!
        const r = this.bpeRanks.get(p)
        if (r !== undefined && r < minRank) {
          minRank = r
          bigram = p
        }
      }
      if (bigram == null) break
      const parts = bigram.split(' ')
      const first = parts[0]!
      const second = parts[1]!
      const newWord: string[] = []
      let i = 0
      while (i < word.length) {
        const j = word.indexOf(first, i)
        if (j < 0) {
          for (let k = i; k < word.length; k++) newWord.push(word[k]!)
          break
        }
        for (let k = i; k < j; k++) newWord.push(word[k]!)
        if (j < word.length - 1 && word[j + 1] === second) {
          newWord.push(first + second)
          i = j + 2
        } else {
          newWord.push(word[j]!)
          i = j + 1
        }
      }
      word = newWord
      if (word.length === 1) break
      pairs = getPairs(word)
    }
    const out = word.join(' ')
    this.cache.set(token, out)
    return out
  }

  encode(text: string): Int32Array {
    const ids: number[] = []
    const matches = basicTokenize(text)
    for (let mi = 0; mi < matches.length; mi++) {
      const m = matches[mi]!
      let encoded = ''
      for (let ci = 0; ci < m.length; ci++) {
        const ch = m.charAt(ci)
        const buf = Buffer.from(ch, 'utf8')
        for (let bi = 0; bi < buf.length; bi++) {
          encoded += this.byteEncoder.get(buf[bi]!)!
        }
      }
      const pieces = this.bpe(encoded).split(' ')
      for (let pi = 0; pi < pieces.length; pi++) {
        const id = this.vocab[pieces[pi]!]
        if (id !== undefined) ids.push(id)
      }
    }

    const out = new Int32Array(MAX_LEN)
    out[0] = this.bos
    let pos = 1
    for (let i = 0; i < ids.length; i++) {
      if (pos >= MAX_LEN - 1) break
      out[pos++] = ids[i]!
    }
    out[pos++] = this.eos
    while (pos < MAX_LEN) out[pos++] = 0
    return out
  }
}
