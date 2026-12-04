import { NextResponse } from "next/server";

// Gambling domains list — served to mobile app for VPN DNS filtering
const GAMBLING_DOMAINS = [
  // ── Russian betting/casino ──
  "1xbet.com", "1xbet.ru", "1xstavka.ru",
  "fonbet.ru", "fonbet.com",
  "olimpbet.ru", "olimp.bet",
  "winline.ru",
  "parimatch.ru", "parimatch.com",
  "mostbet.com", "mostbet.ru",
  "melbet.com", "melbet.ru",
  "betcity.ru",
  "leon.ru", "leonbets.com",
  "betboom.ru",
  "ligastavok.ru",
  "marathonbet.com", "marathonbet.ru",
  "pin-up.ru", "pinup.ru", "pin-up.com",
  "vavada.com", "vavada.ru",
  "vulkan.com", "vulkan.ru", "vulkanvegas.com",
  "joycasino.com", "joycasino.ru",
  "azino777.com", "azino777.ru",
  "pokerstars.com", "pokerstars.ru",
  "ggpoker.com", "ggpoker.ru",
  "pokerdom.com",
  "ggbet.ru", "ggbet.com",
  // ── International ──
  "bet365.com",
  "bwin.com",
  "betway.com",
  "888casino.com", "888poker.com", "888sport.com",
  "betwinner.com",
  "stake.com",
  "rollbit.com",
  "roobet.com",
  "gamdom.com",
  "duelbits.com",
  "1win.com", "1win.ru",
  "fairspin.io",
  "bitcasino.io",
  "cloudbet.com",
  "sportsbet.io",
  "betfair.com",
  "pinnacle.com",
  "matchbook.com",
  "williamhill.com",
  "unibet.com",
  "ladbrokes.com",
  "coral.co.uk",
  "paddy power.com",
  "betfred.com",
  "dafabet.com",
  "22bet.com",
  "megapari.com",
  "linebet.com",
  // ── Casino aggregators ──
  "casino.ru", "casinoz.me",
  "slotscatalog.com", "slotozal.com",
  "vulkanstavka.ru",
  "favbet.com", "favbet.ua",
  "casinoguru.com",
  "askgamblers.com",
  // ── Slots ──
  "slotwolf.com",
  "slottica.com",
  "netbet.com",
  "rizk.com",
  "casumo.com",
  "leovegas.com",
  "mrgreen.com",
  "royalpanda.com",
];

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    domains: GAMBLING_DOMAINS,
    count: GAMBLING_DOMAINS.length,
    updated_at: new Date().toISOString(),
  });
}
