import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

// This endpoint should be called by a cron job every 6 hours
// e.g., via Vercel Cron or an external cron service
// Authorization via x-api-key header matching NEXTAUTH_SECRET

export async function GET(req: Request) {
  const apiKey = req.headers.get("x-api-key");
  const expectedKey = process.env.NEXTAUTH_SECRET;

  if (apiKey !== expectedKey) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // 1. Find users with high risk (risk_score >= 70)
    const { data: highRiskUsers } = await supabase
      .from("users")
      .select("id, name, risk_score")
      .gte("risk_score", 70);

    if (!highRiskUsers?.length) {
      return NextResponse.json({ message: "No high-risk users", sent: 0 });
    }

    // 2. Find users who haven't logged in for 2+ days (no diary entries)
    const twoDaysAgo = new Date();
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

    const { data: inactiveUsers } = await supabase
      .from("users")
      .select("id, name")
      .lt("updated_at", twoDaysAgo.toISOString());

    // 3. Get push tokens for high-risk users
    const highRiskIds = highRiskUsers.map((u) => u.id);
    const { data: tokens } = await supabase
      .from("push_tokens")
      .select("user_id, token")
      .in("user_id", highRiskIds);

    if (!tokens?.length) {
      return NextResponse.json({ message: "No tokens for high-risk users", sent: 0 });
    }

    // 4. Send notifications
    const messages = tokens.map((t) => ({
      to: t.token,
      title: "Будь внимателен 🛡️",
      body: "Мы заметили повышенный уровень риска. Зайди в чат — мы рядом.",
      data: { screen: "Chat" },
      sound: "default" as const,
    }));

    // 5. Send streak reminder to inactive users
    if (inactiveUsers?.length) {
      const inactiveIds = inactiveUsers.map((u) => u.id);
      const { data: inactiveTokens } = await supabase
        .from("push_tokens")
        .select("user_id, token")
        .in("user_id", inactiveIds);

      if (inactiveTokens?.length) {
        for (const t of inactiveTokens) {
          messages.push({
            to: t.token,
            title: "Твой стрик под угрозой! 🔥",
            body: "Ты не заходил 2 дня. Сделай запись, чтобы сохранить серию.",
            data: { screen: "Diary" },
            sound: "default" as const,
          });
        }
      }
    }

    // Send in batches of 100
    let sent = 0;
    for (let i = 0; i < messages.length; i += 100) {
      const batch = messages.slice(i, i + 100);
      await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(batch),
      });
      sent += batch.length;
    }

    return NextResponse.json({ message: "Notifications sent", sent });
  } catch (error) {
    console.error("Cron check-risk error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
