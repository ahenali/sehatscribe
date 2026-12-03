import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 20;

const MAX_TEXT_CHARS = 900;
const CHUNK_LIMIT = 175;

function splitTtsChunks(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT_CHARS);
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = String(body.text || "").trim();
    const lang = body.lang === "en" ? "en" : "ur";

    if (!text) {
      return NextResponse.json({ error: "Text is required." }, { status: 400 });
    }

    const chunks = splitTtsChunks(text);
    if (chunks.length === 0) {
      return NextResponse.json({ error: "Text is empty." }, { status: 400 });
    }

    const buffers: ArrayBuffer[] = [];
    for (const chunk of chunks) {
      const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=${lang}&client=tw-ob&q=${encodeURIComponent(
        chunk
      )}`;
      const upstream = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0",
        },
      });
      if (!upstream.ok) {
        throw new Error(`Upstream TTS error: ${upstream.status}`);
      }
      buffers.push(await upstream.arrayBuffer());
    }

    const totalBytes = buffers.reduce((sum, b) => sum + b.byteLength, 0);
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const buf of buffers) {
      merged.set(new Uint8Array(buf), offset);
      offset += buf.byteLength;
    }

    return new NextResponse(merged, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("TTS API error:", error);
    return NextResponse.json(
      { error: "Unable to synthesize Urdu speech right now." },
      { status: 502 }
    );
  }
}
