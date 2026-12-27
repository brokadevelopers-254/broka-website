"use client";

// The account's updates and how they reach the person: every update about
// their orders - placed, and received by their store - newest first, with
// the unread ones marked, each opening its order; and the choices: texts
// about orders, texts when a conversation is waiting, browser notifications
// in this browser, and marketing (a separate yes, off unless given). Ported
// from the web storefront's NotificationCenter.
//
// The list keeps itself current while the page is open (every 30 seconds it
// is on screen, and on coming back to the tab).
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { useSessionUser } from "@/lib/auth/use-session-user";
import type { SessionUser } from "@/lib/auth/shared";
import { messagingFetch, notifySessionLost } from "@/lib/messaging/api";
import {
  type NotificationSettings,
  PREFERENCE_COPY,
  type PreferenceName,
  type UpdatesFeed,
  notificationsPath,
  orderPath,
  sellerOrderPath,
} from "@/lib/notifications";

import { NotificationOptIn } from "./NotificationOptIn";
import { AccountTabs } from "./AccountTabs";

const POLL_MS = 30_000;
const SMS_PREFERENCES = ["order_sms", "message_reminder_sms", "marketing_sms"] as const;
const EMAIL_PREFERENCES = ["announcement_email", "marketing_email"] as const;
type SwitchName = (typeof SMS_PREFERENCES)[number] | (typeof EMAIL_PREFERENCES)[number];
// Shown without the "on until turned off" line: a yes of its own.
const OPT_IN_ONLY: ReadonlySet<SwitchName> = new Set(["marketing_sms", "marketing_email"]);

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-KE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Africa/Nairobi",
  });
}

function PreferenceSwitch({
  name,
  settings,
  busy,
  onChange,
}: {
  name: SwitchName;
  settings: NotificationSettings;
  busy: boolean;
  onChange: (name: PreferenceName, value: boolean) => void;
}) {
  const pref = settings.preferences[name];
  const copy = PREFERENCE_COPY[name];
  const id = `pref-${name}`;
  if (!pref) return null;
  return (
    <div className="mh-toggle-row">
      <div>
        <p className="mh-toggle-label" id={`${id}-label`}>
          {copy.label}
        </p>
        <p className="mh-toggle-detail" id={`${id}-detail`}>
          {copy.detail}
        </p>
        {!OPT_IN_ONLY.has(name) && (
          <p className="mh-toggle-meta">
            {pref.chosen
              ? "Your choice."
              : name === "announcement_email"
                ? "On until you turn it off."
                : "On for orders and conversations you are part of - turn off any time."}
          </p>
        )}
      </div>
      <label className="mh-switch">
        <input
          type="checkbox"
          role="switch"
          checked={pref.enabled}
          disabled={busy}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-detail`}
          onChange={(e) => onChange(name, e.target.checked)}
          data-testid={`pref-${name}`}
        />
        <span className="mh-switch-track" aria-hidden="true" />
      </label>
    </div>
  );
}

export function NotificationCenter({ initialUser }: { initialUser: SessionUser | null }) {
  const { ready, user } = useSessionUser(initialUser);
  const userId = user?.id ?? null;
  const [feed, setFeed] = useState<UpdatesFeed | null>(null);
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  // Bumped to read the feed, or the settings, again now.
  const [feedReads, setFeedReads] = useState(0);
  const [settingsReads, setSettingsReads] = useState(0);
  const readFeed = useCallback(() => setFeedReads((n) => n + 1), []);
  const readSettings = useCallback(() => setSettingsReads((n) => n + 1), []);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    const read = async () => {
      const r = await messagingFetch<UpdatesFeed>("updates");
      if (!live) return;
      if (r.ok) {
        setFeed(r.data);
        setError(null);
      } else if (r.status === 401) notifySessionLost();
      else setError(r.error.message);
    };
    void read();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void read();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, feedReads]);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void messagingFetch<NotificationSettings>("preferences").then((r) => {
      if (!live) return;
      if (r.ok) setSettings(r.data);
      else if (r.status === 401) notifySessionLost();
    });
    return () => {
      live = false;
    };
  }, [userId, settingsReads]);

  if (!ready) {
    return (
      <p className="mh-muted" role="status">
        Loading…
      </p>
    );
  }

  if (!user) {
    return (
      <section className="mh-gate" data-testid="updates-signin-gate">
        <Mail size={30} aria-hidden="true" />
        <h1>Sign in to see your updates</h1>
        <p>Use the phone number you order and message with. Your account is the same one as the BROKA app.</p>
        <Link href={`/account?next=${encodeURIComponent(notificationsPath)}`} className="mh-btn-primary">
          Sign in
        </Link>
      </section>
    );
  }

  const change = async (name: PreferenceName, value: boolean) => {
    setSaving(true);
    setSaved(null);
    const r = await messagingFetch<NotificationSettings>("preferences", {
      method: "POST",
      body: { [name]: value, source: "settings" },
    });
    setSaving(false);
    if (r.ok) {
      setSettings(r.data);
      setSaved("Saved.");
    } else {
      setSaved(r.error.message);
    }
  };

  const markAll = async () => {
    const r = await messagingFetch<{ unread: number }>("updates/read", { method: "POST", body: { all: true } });
    if (r.ok) void readFeed();
  };

  const items = feed?.items ?? [];

  return (
    <div className="mh-center" data-testid="notification-center">
      <AccountTabs active="notifications" userId={user.id} />
      <header className="mh-page-head">
        <div>
          <p className="mh-kicker">YOUR ACCOUNT</p>
          <h1>Updates</h1>
          <p>What happened with your orders, and how BROKA tells you.</p>
        </div>
      </header>

      <section className="mh-section" aria-labelledby="feed-title">
        <div className="mh-section-head">
          <h2 id="feed-title" className="mh-section-title">
            Order updates
          </h2>
          {(feed?.unread ?? 0) > 0 && (
            <button type="button" className="mh-link-btn" onClick={() => void markAll()}>
              Mark all read
            </button>
          )}
        </div>
        {error && (
          <p className="mh-error" role="alert">
            {error}
          </p>
        )}
        {!feed && !error && (
          <div aria-busy="true" className="mh-feed">
            <span className="ld-sr-only">Loading your updates…</span>
            {[0, 1, 2].map((i) => (
              <span key={i} className="mh-skel mh-skel-row" />
            ))}
          </div>
        )}
        {feed && items.length === 0 && (
          <div className="mh-empty" data-testid="no-updates">
            <span className="mh-empty-icon" aria-hidden="true">
              <Mail size={26} />
            </span>
            <p className="mh-empty-title">No updates yet</p>
            <p className="mh-empty-text">
              When a seller answers an order of yours - or someone orders from your store - it shows here.
            </p>
          </div>
        )}
        {items.length > 0 && (
          <ul className="mh-feed" data-testid="updates">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.role === "seller" ? sellerOrderPath(n.order_id) : orderPath(n.order_id)}
                  className={`mh-feed-item${n.read ? "" : " mh-feed-item-unread"}`}
                  data-testid="update"
                >
                  <span className="mh-dot" aria-hidden="true" />
                  <span>
                    <p className="mh-feed-title">
                      {!n.read && <span className="ld-sr-only">Unread: </span>}
                      {n.title}
                    </p>
                    <p className="mh-feed-body">{n.body}</p>
                  </span>
                  <time className="mh-feed-time" dateTime={n.created_at ?? undefined}>
                    {formatWhen(n.created_at)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mh-section" aria-labelledby="channels-title">
        <h2 id="channels-title" className="mh-section-title">
          How we tell you
        </h2>
        <NotificationOptIn context="settings" userId={user.id} onChange={() => void readSettings()} />
        {settings && (
          <div className="mh-panel" data-testid="sms-preferences">
            <p className="mh-hint">
              Texts go to {settings.phone ?? "the number you sign in with"} - the number on your account, never one
              typed into an order. They say what happened and where to look, never what a message says. None are sent
              between {settings.quiet_hours.start} and {settings.quiet_hours.end} Kenya time: they wait for the
              morning.
            </p>
            {SMS_PREFERENCES.map((name) => (
              <PreferenceSwitch key={name} name={name} settings={settings} busy={saving} onChange={change} />
            ))}
            {saved && (
              <p className="mh-hint" role="status">
                {saved}
              </p>
            )}
          </div>
        )}
        {settings && EMAIL_PREFERENCES.some((name) => settings.preferences[name]) && (
          <div className="mh-panel" data-testid="email-preferences">
            <p className="mh-hint">
              Emails go to the address on your account, once it is verified. Every one has an unsubscribe link.
            </p>
            {EMAIL_PREFERENCES.map((name) => (
              <PreferenceSwitch key={name} name={name} settings={settings} busy={saving} onChange={change} />
            ))}
          </div>
        )}
        {settings && settings.browsers.length > 0 && (
          <div className="mh-panel" data-testid="browsers">
            <p className="mh-toggle-label">Browsers with notifications on</p>
            <ul className="mh-browser-list">
              {settings.browsers.map((b) => (
                <li key={b.id}>
                  <span>
                    {b.label}
                    {b.this_session ? " (this browser)" : ""}
                  </span>
                  <span>
                    {b.last_notified_at ? `Last notified ${formatWhen(b.last_notified_at)}` : "Not notified yet"}
                  </span>
                </li>
              ))}
            </ul>
            <div>
              <button
                type="button"
                className="mh-btn-secondary"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  await messagingFetch("push/turn-off", { method: "POST", body: {} });
                  setSaving(false);
                  void readSettings();
                }}
              >
                Turn off in every browser
              </button>
            </div>
          </div>
        )}
      </section>
      <p className="mh-app-note">The BROKA app shows the same updates, and the same choices apply there.</p>
    </div>
  );
}
