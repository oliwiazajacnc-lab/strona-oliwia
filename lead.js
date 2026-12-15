// Cloudflare Pages Function: POST /api/lead
// Wysyła zgłoszenia ze strony na Twój e-mail przez usługę Resend.
//
// W ustawieniach projektu w Cloudflare (Zmienne środowiskowe) dodaj dwie wartości:
//   RESEND_API_KEY  – klucz z resend.com (zaczyna się od "re_"), zaznacz go jako Secret
//   TO_EMAIL        – adres, na który mają przychodzić zgłoszenia
// Klucza nigdy nie wpisuj do index.html, bo każdy odwiedzający mógłby go odczytać.

const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const esc = (v) =>
  String(v || "—").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function handle({ request, env }) {
  let d;
  try {
    d = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  // Pole-pułapka dla botów: człowiek go nie widzi, więc nie wypełni.
  if (d.website) return Response.json({ ok: true });

  const name = clean(d.name, 80);
  const phone = clean(d.phone, 30);
  const topic = clean(d.topic, 60);
  const message = clean(d.message, 900);
  // "booked" przychodzi po rezerwacji terminu w Calendly, reszta to wypełniony formularz.
  const booked = d.kind === "booked";

  const digits = phone.replace(/\D/g, "").length;
  if (!name || !/^[\d\s()+-]+$/.test(phone) || digits < 7 || digits > 15 || d.consent !== true) {
    return Response.json({ ok: false }, { status: 400 });
  }

  const subject = booked
    ? `Termin zarezerwowany: ${name}, ${phone}`
    : `Nowe zgłoszenie: ${name}, ${phone}`;

  const rows = [
    ["Czego potrzebuje", topic],
    ["Imię", name],
    ["Telefon", phone],
    booked ? ["Termin", "Szczegóły w mailu z Calendly"] : ["Opis", message],
  ];

  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6">
<h2 style="margin:0 0 16px">${booked ? "Termin zarezerwowany w Calendly" : "Nowe zgłoszenie ze strony"}</h2>
<table cellpadding="6" style="border-collapse:collapse">
${rows.map(([k, v]) => `<tr><td style="color:#666">${k}</td><td><b>${esc(v)}</b></td></tr>`).join("")}
</table>
<p style="color:#888;font-size:13px;margin-top:20px">Wysłane z formularza na Twojej stronie.</p>
</div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Formularz strony <onboarding@resend.dev>",
      to: [env.TO_EMAIL],
      subject,
      html,
    }),
  });

  return Response.json({ ok: res.ok }, { status: res.ok ? 200 : 502 });
}

export async function onRequestPost(ctx) {
  try {
    return await handle(ctx);
  } catch {
    // np. brak zmiennych RESEND_API_KEY / TO_EMAIL albo awaria usługi
    return Response.json({ ok: false }, { status: 500 });
  }
}
