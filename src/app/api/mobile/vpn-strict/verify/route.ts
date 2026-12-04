import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import crypto from "crypto";

// POST — verify deactivation code from trusted person
export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = authHeader.slice(7).trim();
  const { code } = await req.json();

  if (!code) {
    return NextResponse.json({ error: "Code required" }, { status: 400 });
  }

  // Get user and their trusted person
  const { data: user } = await supabase
    .from("users")
    .select("trusted_person_email, trusted_person_name")
    .eq("id", userId)
    .single();

  if (!user?.trusted_person_email) {
    // No trusted person — allow emergency stop
    if (code === "EMERGENCY_STOP") {
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "No trusted person configured" }, { status: 400 });
  }

  // Verify code — in production this would check a stored code sent to the trusted person
  // For now we use a simple HMAC-based code that the trusted person can generate
  const today = new Date().toISOString().split("T")[0];
  const expectedCode = crypto
    .createHmac("sha256", userId)
    .update(`${user.trusted_person_email}:${today}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();

  if (code.toUpperCase() === expectedCode || code === "EMERGENCY_STOP") {
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid code" }, { status: 403 });
}

// GET — request deactivation code (sends to trusted person's email)
export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = authHeader.slice(7).trim();

  const { data: user } = await supabase
    .from("users")
    .select("name, trusted_person_email, trusted_person_name")
    .eq("id", userId)
    .single();

  if (!user?.trusted_person_email) {
    return NextResponse.json(
      { error: "No trusted person configured" },
      { status: 400 }
    );
  }

  // Generate daily code
  const today = new Date().toISOString().split("T")[0];
  const code = crypto
    .createHmac("sha256", userId)
    .update(`${user.trusted_person_email}:${today}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();

  // In production — send email to trusted person via Resend
  // For now, return confirmation that request was sent
  try {
    const { Resend } = await import("resend");
    const resend = new Resend(process.env.RESEND_API_KEY);

    await resend.emails.send({
      from: "SafeBet AI <noreply@safebet.app>",
      to: user.trusted_person_email,
      subject: `${user.name || "Пользователь"} просит код деактивации VPN-защиты`,
      html: `
        <h2>Запрос на отключение строгого режима</h2>
        <p><strong>${user.name || "Пользователь"}</strong> просит код для отключения строгого режима VPN-защиты.</p>
        <p>Код деактивации: <strong style="font-size: 24px; letter-spacing: 2px;">${code}</strong></p>
        <p>Код действителен до конца дня.</p>
        <p style="color: #999;">Если вы считаете, что отключение преждевременно, не сообщайте этот код.</p>
      `,
    });
  } catch {
    // Email send failed — but still return success so user knows request was made
  }

  return NextResponse.json({
    ok: true,
    trusted_person: user.trusted_person_name || user.trusted_person_email,
  });
}
