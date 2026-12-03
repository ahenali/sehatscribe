import { NextRequest, NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const maxDuration = 20;

const MAX_TEXT_CHARS = 1500;
const CHUNK_LIMIT = 175;
const EDGE_TIMEOUT_MS = 12000;

function splitTtsChunks(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim().slice(0, 900);
  if (!cleaned) return [];

  const sentences = cleaned.split(/(?<=[.!?۔\n])\s+/).filter(Boolean);
  const chunks: string[] = [];

  for (const sentence of sentences) {
    if (sentence.length <= CHUNK_LIMIT) {
      chunks.push(sentence);
      continue;
    }
    const words = sentence.split(/\s+/);
    let current = "";
    for (const word of words) {
      if ((current ? `${current} ${word}` : word).length > CHUNK_LIMIT) {
        if (current) chunks.push(current);
        current = word.slice(0, CHUNK_LIMIT);
      } else {
        current = current ? `${current} ${word}` : word;
      }
    }
    if (current) chunks.push(current);
  }

  return chunks.slice(0, 8);
}

/**
 * Strips an ID3v2 header if present so concatenated MP3 fallback chunks
 * do not emit a frame-header click at chunk boundaries.
 */
function stripId3Header(bytes: Uint8Array): Uint8Array {
  if (
    bytes.length >= 10 &&
    bytes[0] === 0x49 && // 'I'
    bytes[1] === 0x44 && // 'D'
    bytes[2] === 0x33 // '3'
  ) {
    const size =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const start = 10 + size;
    if (start < bytes.length) {
      return bytes.subarray(start);
    }
  }
  return bytes;
}

async function synthesizeEdgeNeuralTts(
  text: string,
  lang: "ur" | "en"
): Promise<Uint8Array> {
  const voice = lang === "en" ? "en-US-AriaNeural" : "ur-PK-UzmaNeural";
  const tts = new MsEdgeTTS();

  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

    const { audioStream } = tts.toStream(text, {
      rate: "+3%",
      pitch: "+1Hz",
    });

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const timer = setTimeout(() => {
        reject(new Error("Edge TTS timed out"));
      }, EDGE_TIMEOUT_MS);

      audioStream.on("data", (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      audioStream.on("end", () => {
        clearTimeout(timer);
        resolve(Buffer.concat(chunks));
      });
      audioStream.on("error", (err: Error) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    if (buffer.length === 0) {
      throw new Error("Edge TTS returned empty audio");
    }

    return new Uint8Array(buffer);
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

async function synthesizeTranslateFallback(
  text: string,
  lang: "ur" | "en"
): Promise<Uint8Array> {
  const chunks = splitTtsChunks(text);
  if (chunks.length === 0) {
    throw new Error("Text is empty.");
  }

  const parts: Uint8Array[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=${lang}&client=tw-ob&q=${encodeURIComponent(
      chunks[i]
    )}`;
    const upstream = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });
    if (!upstream.ok) {
      throw new Error(`Upstream TTS error: ${upstream.status}`);
    }
    const raw = new Uint8Array(await upstream.arrayBuffer());
    parts.push(i === 0 ? raw : stripId3Header(raw));
  }

  const totalBytes = parts.reduce((sum, p) => sum + p.byteLength, 0);
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return merged;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawText = String(body.text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_TEXT_CHARS);
    const lang = body.lang === "en" ? "en" : "ur";

    if (!rawText) {
      return NextResponse.json({ error: "Text is required." }, { status: 400 });
    }

    let audioBytes: Uint8Array;
    try {
      audioBytes = await synthesizeEdgeNeuralTts(rawText, lang);
    } catch (edgeErr) {
      console.warn("Edge TTS failed, falling back to translate_tts:", edgeErr);
      audioBytes = await synthesizeTranslateFallback(rawText, lang);
    }

    return new NextResponse(Buffer.from(audioBytes), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("TTS route error:", error);
    return NextResponse.json(
      { error: "Unable to synthesize Urdu speech right now." },
      { status: 500 }
    );
  }
}
