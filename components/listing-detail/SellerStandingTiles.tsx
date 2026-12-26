"use client";

import {
  BAND_COLORS,
  formatMinutes,
  standingBands,
  type StandingBand,
  type StandingData,
} from "@/lib/listing-detail/logic";

function Tile({
  testId,
  label,
  value,
  suffix,
  sub,
  band,
}: {
  testId: string;
  label: string;
  value: string;
  suffix?: string;
  sub: string;
  band: StandingBand;
}) {
  const color = BAND_COLORS[band];
  return (
    <div
      className="ld-standing-tile"
      data-testid={testId}
      style={{
        borderColor: `${color}59`,
        background: `linear-gradient(135deg, ${color}1A, #0A1220)`,
      }}
    >
      <span className="ld-standing-label">{label}</span>
      <span className="ld-standing-value-row">
        <span className="ld-standing-value" style={{ color }}>{value}</span>
        {suffix && <span className="ld-standing-suffix" style={{ color }}>{suffix}</span>}
      </span>
      <span className="ld-standing-sub">{sub}</span>
    </div>
  );
}

export function SellerStandingTiles({ standing }: { standing: StandingData }) {
  const s = standing;
  const b = standingBands(s);
  return (
    <div className="ld-standing" data-testid="seller-standing">
      <div className="ld-standing-pair">
        <Tile
          testId="standing-rating"
          label="RATING"
          value={s.overallRating == null ? "—" : s.overallRating.toFixed(1)}
          suffix={s.overallRating == null ? undefined : "/10"}
          sub={s.overallRating == null ? "Not rated yet" : s.ratingKind === "store" ? "Store rating" : "BROKA rating"}
          band={b.rating}
        />
        <Tile
          testId="standing-dcr"
          label="COMPLETION"
          value={s.dcr == null ? "—" : `${Math.round(s.dcr)}%`}
          sub={s.dcr == null ? "No deals yet" : s.dcrProvisional ? "Early - few deals" : "of deals completed"}
          band={b.dcr}
        />
      </div>
      <div className="ld-standing-pair">
        <Tile
          testId="standing-response"
          label="AVG RESPONSE"
          value={s.responseMinutes == null ? "—" : formatMinutes(s.responseMinutes)}
          sub={s.responseMinutes == null ? "Not measured yet" : "to a buyer's first message"}
          band={b.response}
        />
        <Tile
          testId="standing-deal-time"
          label="AVG DEAL TIME"
          value={s.dealTimeMinutes == null ? "—" : formatMinutes(s.dealTimeMinutes)}
          sub={
            s.dealTimeMinutes == null
              ? "No completed deals"
              : s.timedDeals === 1
                ? "agreed to paid · 1 deal"
                : `agreed to paid · ${s.timedDeals} deals`
          }
          band={b.dealTime}
        />
      </div>
      <p className="ld-standing-note">Measured by BROKA from the seller&apos;s deals and chats</p>
    </div>
  );
}
