import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = authHeader.slice(7).trim();
  const { token, platform } = await req.json();

  if (!token || !platform) {
    return NextResponse.json({ error: "Missing token or platform" }, { status: 400 });
  }

  // Upsert push token
  const { error } = await supabase
    .from("push_tokens")
    .upsert(
      { user_id: userId, token, platform },
      { onConflict: "user_id,token" }
    );

  if (error) {
    console.error("Push token upsert error:", error);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

// DELETE — remove a push token (logout)
export async function DELETE(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = authHeader.slice(7).trim();
  const { token } = await req.json();

  await supabase
    .from("push_tokens")
    .delete()
    .eq("user_id", userId)
    .eq("token", token);

  return NextResponse.json({ ok: true });
}
