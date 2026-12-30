/**
 * Лёгкий кроссплатформенный парсер .xlsx (ZIP + XML) без внешних зависимостей.
 * Поддерживает несжатые (method 0) и deflate-сжатые (method 8) книги Excel
 * как в браузере, так и нативно в движке Android Hermes (через встроенный RFC 1951 inflate).
 */

function readUint16LE(buf: Uint8Array, offset: number): number {
  return buf[offset] | (buf[offset + 1] << 8);
}

function readUint32LE(buf: Uint8Array, offset: number): number {
  return (
    (buf[offset] |
      (buf[offset + 1] << 8) |
      (buf[offset + 2] << 16) |
      (buf[offset + 3] << 24)) >>>
    0
  );
}

// --- Pure-JS RFC 1951 Raw DEFLATE Inflate (works natively in Android Hermes & Web) ---
interface HuffTree {
  counts: Int32Array;
  symbols: Int32Array;
}

const LEN_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
  35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LEN_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
  3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
  257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
  8193, 12289, 16385, 24577,
];
const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
  7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];
const CODE_LEN_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

function buildTree(lengths: Uint8Array, num: number): HuffTree {
  const counts = new Int32Array(16);
  for (let i = 0; i < num; i++) counts[lengths[i]]++;
  counts[0] = 0;
  const offs = new Int32Array(16);
  let total = 0;
  for (let i = 1; i < 16; i++) {
    offs[i] = total;
    total += counts[i];
  }
  const symbols = new Int32Array(total);
  for (let i = 0; i < num; i++) {
    const len = lengths[i];
    if (len !== 0) symbols[offs[len]++] = i;
  }
  return { counts, symbols };
}

function inflateRawPureJs(src: Uint8Array): Uint8Array {
  let pos = 0;
  let bitBuf = 0;
  let bitCnt = 0;

  const readBits = (n: number): number => {
    while (bitCnt < n) {
      bitBuf |= (src[pos++] || 0) << bitCnt;
      bitCnt += 8;
    }
    const val = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCnt -= n;
    return val;
  };

  const decode = (tree: HuffTree): number => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= 15; len++) {
      code |= readBits(1);
      const count = tree.counts[len];
      if (code - count < first) {
        return tree.symbols[index + (code - first)];
      }
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw new Error('Повреждённый поток deflate в .xlsx');
  };

  let outCap = Math.max(256, src.length * 4);
  let out = new Uint8Array(outCap);
  let outLen = 0;

  const ensureCap = (need: number) => {
    if (outLen + need <= outCap) return;
    while (outLen + need > outCap) outCap *= 2;
    const next = new Uint8Array(outCap);
    next.set(out.subarray(0, outLen));
    out = next;
  };

  let fixedLit: HuffTree | null = null;
  let fixedDist: HuffTree | null = null;

  let bfinal = 0;
  while (!bfinal) {
    bfinal = readBits(1);
    const btype = readBits(2);

    if (btype === 0) {
      bitBuf = 0;
      bitCnt = 0;
      const len = src[pos] | (src[pos + 1] << 8);
      pos += 4;
      ensureCap(len);
      out.set(src.subarray(pos, pos + len), outLen);
      outLen += len;
      pos += len;
    } else if (btype === 1 || btype === 2) {
      let litTree: HuffTree;
      let distTree: HuffTree;

      if (btype === 1) {
        if (!fixedLit) {
          const ll = new Uint8Array(288);
          for (let i = 0; i <= 143; i++) ll[i] = 8;
          for (let i = 144; i <= 255; i++) ll[i] = 9;
          for (let i = 256; i <= 279; i++) ll[i] = 7;
          for (let i = 280; i <= 287; i++) ll[i] = 8;
          fixedLit = buildTree(ll, 288);
          const dl = new Uint8Array(32);
          dl.fill(5);
          fixedDist = buildTree(dl, 32);
        }
        litTree = fixedLit!;
        distTree = fixedDist!;
      } else {
        const hlit = readBits(5) + 257;
        const hdist = readBits(5) + 1;
        const hclen = readBits(4) + 4;
        const clLens = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) {
          clLens[CODE_LEN_ORDER[i]] = readBits(3);
        }
        const clTree = buildTree(clLens, 19);
        const allLens = new Uint8Array(hlit + hdist);
        let idx = 0;
        while (idx < hlit + hdist) {
          const sym = decode(clTree);
          if (sym < 16) {
            allLens[idx++] = sym;
          } else if (sym === 16) {
            const rep = readBits(2) + 3;
            const prev = allLens[idx - 1] || 0;
            for (let r = 0; r < rep; r++) allLens[idx++] = prev;
          } else if (sym === 17) {
            const rep = readBits(3) + 3;
            for (let r = 0; r < rep; r++) allLens[idx++] = 0;
          } else {
            const rep = readBits(7) + 11;
            for (let r = 0; r < rep; r++) allLens[idx++] = 0;
          }
        }
        litTree = buildTree(allLens.subarray(0, hlit), hlit);
        distTree = buildTree(allLens.subarray(hlit, hlit + hdist), hdist);
      }

      while (true) {
        const sym = decode(litTree);
        if (sym < 256) {
          ensureCap(1);
          out[outLen++] = sym;
        } else if (sym === 256) {
          break;
        } else {
          const lenIdx = sym - 257;
          const length = LEN_BASE[lenIdx] + readBits(LEN_EXTRA[lenIdx]);
          const distSym = decode(distTree);
          const dist = DIST_BASE[distSym] + readBits(DIST_EXTRA[distSym]);
          ensureCap(length);
          let copyFrom = outLen - dist;
          for (let k = 0; k < length; k++) {
            out[outLen++] = out[copyFrom++];
          }
        }
      }
    } else {
      throw new Error('Неподдерживаемый тип сжатия внутри .xlsx');
    }
  }

  return out.subarray(0, outLen);
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'undefined') {
    try {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(compressed as unknown as BufferSource);
      writer.close();
      const reader = ds.readable.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.length;
        }
      }
      const out = new Uint8Array(total);
      let p = 0;
      for (const c of chunks) {
        out.set(c, p);
        p += c.length;
      }
      return out;
    } catch {
      // Fallback to pure JS inflate
    }
  }
  return inflateRawPureJs(compressed);
}

function utf8Decode(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(bytes);
  }
  let res = '';
  let i = 0;
  while (i < bytes.length) {
    const b1 = bytes[i++];
    if (b1 < 0x80) {
      res += String.fromCharCode(b1);
    } else if ((b1 & 0xe0) === 0xc0) {
      const b2 = bytes[i++] & 0x3f;
      res += String.fromCharCode(((b1 & 0x1f) << 6) | b2);
    } else if ((b1 & 0xf0) === 0xe0) {
      const b2 = bytes[i++] & 0x3f;
      const b3 = bytes[i++] & 0x3f;
      res += String.fromCharCode(((b1 & 0x0f) << 12) | (b2 << 6) | b3);
    } else {
      const b2 = bytes[i++] & 0x3f;
      const b3 = bytes[i++] & 0x3f;
      const b4 = bytes[i++] & 0x3f;
      const cp = (((b1 & 0x07) << 18) | (b2 << 12) | (b3 << 6) | b4) - 0x10000;
      res += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return res;
}

async function extractZipEntries(bytes: Uint8Array): Promise<Record<string, string>> {
  const entries: Record<string, string> = {};

  let eocdOffset = -1;
  for (let i = Math.max(0, bytes.length - 65557); i <= bytes.length - 22; i++) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Файл не является корректным .xlsx архивом.');
  }

  const cdOffset = readUint32LE(bytes, eocdOffset + 16);
  const cdCount = readUint16LE(bytes, eocdOffset + 10);
  let ptr = cdOffset;

  for (let i = 0; i < cdCount && ptr + 46 <= bytes.length; i++) {
    if (readUint32LE(bytes, ptr) !== 0x02014b50) break;
    const method = readUint16LE(bytes, ptr + 10);
    const compSize = readUint32LE(bytes, ptr + 20);
    const nameLen = readUint16LE(bytes, ptr + 28);
    const extraLen = readUint16LE(bytes, ptr + 30);
    const commentLen = readUint16LE(bytes, ptr + 32);
    const localHeaderOffset = readUint32LE(bytes, ptr + 42);
    const name = utf8Decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (!name.endsWith('.xml')) continue;
    if (localHeaderOffset + 30 > bytes.length) continue;

    const lNameLen = readUint16LE(bytes, localHeaderOffset + 26);
    const lExtraLen = readUint16LE(bytes, localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    let plain: Uint8Array;
    if (method === 0) {
      plain = rawSlice;
    } else if (method === 8) {
      plain = await inflateRaw(rawSlice);
    } else {
      continue;
    }
    entries[name] = utf8Decode(plain);
  }

  return entries;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseSharedStrings(xml?: string): string[] {
  if (!xml) return [];
  const res: string[] = [];
  const siMatches = xml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
  for (const si of siMatches) {
    const tMatches = si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) || [];
    const combined = tMatches
      .map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, '')))
      .join('');
    res.push(combined);
  }
  return res;
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function parseSheetXmlToTsv(xml: string, sharedStrings: string[]): string {
  const rows: string[] = [];
  const rowMatches = xml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];
  for (const rowXml of rowMatches) {
    const cells: string[] = [];
    const cellMatches = rowXml.match(/<c\b[^>]*>[\s\S]*?<\/c>/g) || [];
    for (const cXml of cellMatches) {
      const refMatch = cXml.match(/\br="([A-Z]+\d+)"/i);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : cells.length;
      while (cells.length < colIdx) cells.push('');

      const typeMatch = cXml.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : '';

      let val = '';
      if (cellType === 'inlineStr') {
        const isMatch = cXml.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        val = isMatch ? decodeXmlEntities(isMatch[1]) : '';
      } else {
        const vMatch = cXml.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? vMatch[1] : '';
        if (cellType === 's') {
          const sIdx = parseInt(rawV, 10);
          val = Number.isFinite(sIdx) ? (sharedStrings[sIdx] ?? '') : '';
        } else {
          val = decodeXmlEntities(rawV);
        }
      }
      cells[colIdx] = val.replace(/\s+/g, ' ').trim();
    }
    if (cells.some((c) => c.length > 0)) {
      rows.push(cells.join('\t'));
    }
  }
  return rows.join('\n');
}

export async function parseXlsxBytesToTsv(bytes: Uint8Array): Promise<string> {
  const entries = await extractZipEntries(bytes);
  const sharedStrings = parseSharedStrings(entries['xl/sharedStrings.xml']);
  const sheetNames = Object.keys(entries)
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)?.[0] || '0', 10);
      const nb = parseInt(b.match(/\d+/)?.[0] || '0', 10);
      return na - nb;
    });

  if (sheetNames.length === 0) {
    throw new Error('Внутри .xlsx не найдены листы с данными.');
  }

  const parts: string[] = [];
  sheetNames.forEach((sName, idx) => {
    const tsv = parseSheetXmlToTsv(entries[sName], sharedStrings);
    if (!tsv.trim()) return;
    if (sheetNames.length > 1 && !/^(день|тренировка)/i.test(tsv.trim())) {
      parts.push(`День ${idx + 1}`);
    }
    parts.push(tsv);
  });

  return parts.join('\n');
}
