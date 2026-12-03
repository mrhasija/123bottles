// 123bottles — reconoce la botella de una foto con Claude (IA de Anthropic).
// Instalada en Supabase → Edge Functions; su dirección es /functions/v1/RECONOCER (en mayúsculas).
// Necesita el secreto ANTHROPIC_API_KEY (Supabase → Edge Functions → Secrets).
// Solo la pueden usar socios con sesión iniciada (Supabase comprueba el usuario antes de ejecutarla).
import Anthropic from "npm:@anthropic-ai/sdk";

const TIPOS = ["vino tinto", "vino blanco", "rosado", "espumoso", "whisky", "ron", "ginebra", "cerveza", "otro"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const responder = (datos: unknown, status = 200) =>
  new Response(JSON.stringify(datos), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

// Nombres de La Biblioteca, para que use el nombre exacto cuando la botella está en la web.
let biblioteca: string[] | null = null;
async function nombresBiblioteca(): Promise<string[]> {
  if (biblioteca) return biblioteca;
  try {
    const r = await fetch("https://123bottles.com/referencias.json");
    biblioteca = (await r.json()).map((x: { nombre: string }) => x.nombre);
  } catch {
    biblioteca = [];
  }
  return biblioteca!;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return responder({ error: "Solo POST" }, 405);

  let imagen = "";
  try {
    imagen = String((await req.json()).imagen || "");
  } catch { /* cuerpo vacío o roto */ }
  // JPEG en base64, como mucho ~3 MB.
  if (!/^[A-Za-z0-9+/=]+$/.test(imagen) || imagen.length > 4_000_000) {
    return responder({ error: "Foto no válida" }, 400);
  }

  const nombres = await nombresBiblioteca();
  let response;
  try {
    response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            nombre: { type: "string" },
            tipo: { type: "string", enum: TIPOS },
            seguro: { type: "boolean" },
          },
          required: ["nombre", "tipo", "seguro"],
          additionalProperties: false,
        },
      },
    },
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imagen } },
        {
          type: "text",
          text:
            "Esta foto la ha sacado un socio de 123bottles, un diario de botellas (vino, cerveza, destilados). " +
            "Lee la etiqueta y di qué botella es.\n" +
            "- nombre: marca y nombre del producto tal como lo escribiría un aficionado, con la añada o los años si se ven " +
            "(ej. «Viña Tondonia Reserva 2012», «Lagavulin 16»). Máximo 120 caracteres. Si no se ve ninguna botella o no se puede leer, deja el nombre vacío.\n" +
            "- tipo: uno de la lista; «otro» si no encaja.\n" +
            "- seguro: true solo si has leído la etiqueta con claridad.\n" +
            (nombres.length ? "Si es una de estas botellas de nuestra web, usa exactamente este nombre: " + nombres.join("; ") + "." : ""),
        },
      ],
    }],
    });
  } catch (e) {
    console.error("Claude:", e);
    return responder({ error: "No se ha podido reconocer ahora" }, 502);
  }

  if (response.stop_reason === "refusal") return responder({ nombre: "", tipo: "otro", seguro: false });
  const texto = response.content.find((b) => b.type === "text");
  try {
    const r = JSON.parse(texto && "text" in texto ? texto.text : "{}");
    return responder({
      nombre: String(r.nombre || "").slice(0, 120),
      tipo: TIPOS.includes(r.tipo) ? r.tipo : "otro",
      seguro: r.seguro === true,
    });
  } catch {
    return responder({ nombre: "", tipo: "otro", seguro: false });
  }
});
