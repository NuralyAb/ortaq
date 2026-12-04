import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

function getUserId(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return auth.slice(7).trim();
}

export async function GET(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const now = new Date();
  const weekStart = getWeekStartISO(now, 0);
  const weekEnd = getWeekEndISO(now, 0);
  const prevWeekStart = getWeekStartISO(now, 1);
  const prevWeekEnd = getWeekEndISO(now, 1);
  const ninetyDaysAgo = daysAgoISO(90);

  const [userRes, pgsiRes, thisWeekRes, lastWeekRes, streakRes, recentRes] =
    await Promise.all([
      supabase
        .from("users")
        .select("name, risk_score, pgsi_completed, email")
        .eq("id", userId)
        .single(),
      supabase
        .from("pgsi_results")
        .select("total_score, risk_category, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .single(),
      supabase
        .from("diary_entries")
        .select("id, amount, date")
        .eq("user_id", userId)
        .eq("type", "episode")
        .gte("date", weekStart)
        .lte("date", weekEnd),
      supabase
        .from("diary_entries")
        .select("id, amount")
        .eq("user_id", userId)
        .eq("type", "episode")
        .gte("date", prevWeekStart)
        .lte("date", prevWeekEnd),
      supabase
        .from("diary_entries")
        .select("date")
        .eq("user_id", userId)
        .eq("type", "episode")
        .gte("date", ninetyDaysAgo)
        .order("date", { ascending: false }),
      supabase
        .from("diary_entries")
        .select("id, type, notes, mood_before, mood_after, amount, date")
        .eq("user_id", userId)
        .order("date", { ascending: false })
        .limit(5),
    ]);

  const thisWeek = thisWeekRes.data || [];
  const lastWeek = lastWeekRes.data || [];
  const episodeDates = (streakRes.data || []).map(
    (e: { date: string }) => e.date.split("T")[0]
  );

  return NextResponse.json({
    user: userRes.data || { name: null, risk_score: 0 },
    pgsi: pgsiRes.data || null,
    weeklyStats: {
      episodeCount: thisWeek.length,
      totalAmount: thisWeek.reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0),
      prevWeekCount: lastWeek.length,
      prevWeekAmount: lastWeek.reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0),
    },
    streak: calculateStreak(episodeDates),
    recentDiary: recentRes.data || [],
  });
}

function getWeekStartISO(now: Date, weeksAgo: number): string {
  const day = now.getDay() || 7;
  const d = new Date(now);
  d.setDate(now.getDate() - day + 1 - weeksAgo * 7);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function getWeekEndISO(now: Date, weeksAgo: number): string {
  const day = now.getDay() || 7;
  const d = new Date(now);
  d.setDate(now.getDate() - day + 7 - weeksAgo * 7);
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function calculateStreak(episodeDates: string[]): number {
  const episodeSet = new Set(episodeDates);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (episodeSet.has(today.toISOString().split("T")[0])) return 0;
  if (episodeDates.length === 0) return 0;

  const lastEpisode = new Date(episodeDates[0]);
  return Math.floor((today.getTime() - lastEpisode.getTime()) / 86400000);
}
