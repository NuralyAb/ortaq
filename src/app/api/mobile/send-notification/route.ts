import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

// Expo Push API endpoint
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: string;
  badge?: number;
}

async function sendExpoPush(messages: PushMessage[]) {
  const res = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(messages),
  });
  return res.json();
}

// POST — send notification to a specific user
export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");

  // Simple API key auth for server-to-server
  const apiKey = req.headers.get("x-api-key");
  const expectedKey = process.env.NEXTAUTH_SECRET;

  if (apiKey !== expectedKey && !authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { userId, title, body, data } = await req.json();

  if (!userId || !title || !body) {
    return NextResponse.json(
      { error: "Missing userId, title, or body" },
      { status: 400 }
    );
  }

  // Get user's push tokens
  const { data: tokens, error } = await supabase
    .from("push_tokens")
    .select("token")
    .eq("user_id", userId);

  if (error || !tokens?.length) {
    return NextResponse.json(
      { error: "No push tokens found" },
      { status: 404 }
    );
  }

  const messages: PushMessage[] = tokens.map((t) => ({
    to: t.token,
    title,
    body,
    data: data || {},
    sound: "default",
  }));

  const result = await sendExpoPush(messages);
  return NextResponse.json({ ok: true, result });
}
