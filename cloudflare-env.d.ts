declare namespace Cloudflare {
  interface Env { DB?: D1Database; BUCKET?: R2Bucket; OPENAI_API_KEY?: string; OPENAI_MODEL?: string; OPENAI_REVIEW_MODEL?: string; GEMINI_API_KEY?: string; GEMINI_REVIEW_MODEL?: string; MEKO_API_KEY?: string; MEKO_DATAPACK_ID?: string; }
}
