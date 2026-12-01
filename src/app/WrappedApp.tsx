"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sdk } from "@farcaster/miniapp-sdk";
import {
  useConnect,
  useConnection,
  useConnectors,
  useDisconnect,
  useReadContracts,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { isAddress, type Address, type Hex } from "viem";
import { BADGES, type Lang } from "@/lib/badges";
import { badgesAbi } from "@/lib/badgesAbi";
import { APP_URL, BADGE_CONTRACT, CHAIN } from "@/lib/config";
import { MONTHS, STR, WEEKDAYS, type Strings } from "@/lib/i18n";
import type { WrappedResult } from "@/lib/wrapped";

type Phase = { kind: "idle" } | { kind: "loading"; address: Address } | { kind: "error"; address: Address; message: string } | { kind: "story"; address: Address; data: WrappedResult };

const tzOffset = () => -new Date().getTimezoneOffset();
const fmt = (n: number, lang: Lang) => n.toLocaleString(lang === "tr" ? "tr-TR" : "en-US");
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export default function WrappedApp({ initialAddress }: { initialAddress?: string }) {
  const [lang, setLang] = useState<Lang>("tr");
  const t = STR[lang];
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [inMiniApp, setInMiniApp] = useState(false);

  const { address: connected, isConnected } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();

  useEffect(() => {
    if (!navigator.language.toLowerCase().startsWith("tr")) setLang("en");
    // Mini app içindeysek splash'i kapat ve Farcaster/Base App cüzdanına otomatik bağlan
    sdk.isInMiniApp().then((yes) => {
      setInMiniApp(yes);
      sdk.actions.ready().catch(() => {});
      if (yes) {
        const fc = connectors.find((c) => /farcaster/i.test(`${c.id} ${c.type} ${c.name}`));
        if (fc) connect.mutate({ connector: fc });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async (address: Address) => {
    setPhase({ kind: "loading", address });
    try {
      const res = await fetch(`/api/wrapped?address=${address}&tz=${tzOffset()}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "error");
      setPhase({ kind: "story", address, data: body });
    } catch (e) {
      setPhase({ kind: "error", address, message: (e as Error).message });
    }
  }, []);

  // Paylaşılan link (?address=) ya da bağlanan cüzdan ile otomatik başla
  useEffect(() => {
    if (phase.kind !== "idle") return;
    if (initialAddress && isAddress(initialAddress)) load(initialAddress as Address);
    else if (connected) load(connected);
  }, [connected, initialAddress, load, phase.kind]);

  const reset = () => {
    setPhase({ kind: "idle" });
    if (isConnected && !inMiniApp) disconnect.mutate();
    if (initialAddress) window.history.replaceState(null, "", "/");
  };

  return (
    <main className="app">
      <button className="lang" onClick={() => setLang(lang === "tr" ? "en" : "tr")} aria-label="Language">
        {lang === "tr" ? "EN" : "TR"}
      </button>
      {phase.kind === "idle" && <Landing t={t} lang={lang} onAddress={load} onConnect={(id) => connect.mutate({ connector: connectors.find((c) => c.id === id)! })} connectors={connectors.filter((c) => !/farcaster/i.test(`${c.id} ${c.type} ${c.name}`))} pending={connect.isPending} />}
      {phase.kind === "loading" && <Loading t={t} address={phase.address} />}
      {phase.kind === "error" && (
        <div className="center">
          <p className="muted">{phase.message}</p>
          <button className="btn primary" onClick={() => load(phase.address)}>{t.retry}</button>
          <button className="link" onClick={reset}>{t.viewOther}</button>
        </div>
      )}
      {phase.kind === "story" && <Story t={t} lang={lang} data={phase.data} viewer={connected} inMiniApp={inMiniApp} onReset={reset} />}
    </main>
  );
}

// ---------------------------------------------------------------------------

// Giriş ekranındaki örnek "yıl" siluetinin ay yükseklikleri (dekoratif)
const HERO_MONTHS = [38, 52, 30, 64, 46, 72, 58, 88, 66, 94, 78, 100];

function Landing({ t, lang, onAddress, onConnect, connectors, pending }: {
  t: Strings; lang: Lang; onAddress: (a: Address) => void; onConnect: (id: string) => void;
  connectors: readonly { id: string; name: string }[]; pending: boolean;
}) {
  const [value, setValue] = useState("");
  const [sheet, setSheet] = useState(false);
  const [byAddress, setByAddress] = useState(false);
  const valid = isAddress(value.trim());
  const label = (name: string) => (name === "Injected" ? t.browserWallet : name);

  return (
    <div className="landing">
      <div className="hero" aria-hidden="true">
        <div className="hero-year">2026</div>
        <div className="hero-blocks">
          {HERO_MONTHS.map((h, i) => (
            <div key={i} className="hero-col" style={{ ["--h" as string]: `${h}%`, ["--d" as string]: `${i * 70}ms` }}>
              <span>{MONTHS[lang][i][0]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="landing-copy">
        <h1>{t.heroTitle}</h1>
        <p className="lead-sm">{t.heroLead}</p>

        <button className="btn primary" disabled={pending} onClick={() => (connectors.length === 1 ? onConnect(connectors[0].id) : setSheet(true))}>
          {t.connect}
        </button>

        {!byAddress ? (
          <button className="link-btn" onClick={() => setByAddress(true)}>{t.byAddress}</button>
        ) : (
          <form className="address-row" onSubmit={(e) => { e.preventDefault(); if (valid) onAddress(value.trim() as Address); }}>
            <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={t.addressPh} spellCheck={false} aria-label={t.addressPh} />
            <button className="btn quiet" disabled={!valid}>{t.show}</button>
          </form>
        )}

        <p className="footnote">{t.footnote}</p>
      </div>

      {sheet && (
        <Sheet title={t.pickWallet} closeLabel={t.close} onClose={() => setSheet(false)}>
          <div className="wallet-list">
            {connectors.map((c) => (
              <button key={c.id} className="wallet" disabled={pending} onClick={() => { setSheet(false); onConnect(c.id); }}>
                <span className={`wallet-icon ${c.name === "Injected" ? "generic" : "base"}`} aria-hidden="true" />
                <span>{label(c.name)}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** Alttan açılan panel (cüzdan seçimi, paylaşım) */
function Sheet({ title, closeLabel, onClose, children }: { title: string; closeLabel: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="sheet-close" onClick={onClose} aria-label={closeLabel}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Loading({ t, address }: { t: Strings; address: string }) {
  return (
    <div className="center">
      <div className="spinner" />
      <h2>{t.loading}</h2>
      <p className="muted">{t.loadingSub}</p>
      <p className="mono muted small">{short(address)}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Story({ t, lang, data, viewer, inMiniApp, onReset }: {
  t: Strings; lang: Lang; data: WrappedResult; viewer?: Address; inMiniApp: boolean; onReset: () => void;
}) {
  const s = data.stats;
  const empty = s.txCount === 0;
  const slides = useMemo(() => {
    const list: { key: string; bg: string; el: React.ReactNode }[] = [];
    list.push({
      key: "intro", bg: "s-blue",
      el: (<><h1 className="huge year">2026</h1><h2>{t.s1a}</h2><p className="lead">{t.s1b}</p><p className="muted small">{short(s.address)}</p></>),
    });
    if (empty) {
      list.push({ key: "empty", bg: "s-ink", el: <><div className="emoji">🌱</div><p className="lead">{t.empty}</p></> });
      return list;
    }
    list.push({
      key: "tx", bg: "s-ink",
      el: (<><p className="lead">{t.s2a}</p><h1 className="huge count">{fmt(s.txCount, lang)}</h1><p className="lead">{t.s2b}</p>
        {s.feesEth > 0 && <p className="muted">{t.s2fees(s.feesEth < 0.0001 ? "<0.0001" : s.feesEth.toFixed(4))}</p>}
        {s.failedTxCount > 0 && <p className="muted small">{t.s2failed(s.failedTxCount)}</p>}</>),
    });
    list.push({
      key: "days", bg: "s-blue",
      el: (<><h1 className="huge">{s.activeDays}</h1><p className="lead">{t.s3a}</p><div className="pill">{t.s3streak(s.longestStreak)}</div>
        {s.firstTx && <p className="muted">{t.s3first(new Date(s.firstTx * 1000).toLocaleDateString(lang === "tr" ? "tr-TR" : "en-US", { day: "numeric", month: "long" }))}</p>}</>),
    });
    if (s.busiestMonth !== null) {
      const max = Math.max(...s.monthly, 1);
      list.push({
        key: "month", bg: "s-paper",
        el: (<><p className="lead">{t.s4a}</p><h1 className="big">{MONTHS[lang][s.busiestMonth]}</h1><p className="muted">{t.s4b(s.busiestMonthCount)}</p>
          <div className="bars">{s.monthly.map((v, i) => (<div key={i} className={`bar ${i === s.busiestMonth ? "hot" : ""}`} style={{ height: `${Math.max(4, (v / max) * 100)}%` }} title={`${MONTHS[lang][i]}: ${v}`} />))}</div>
          <div className="bars-labels">{MONTHS[lang].map((m) => <span key={m}>{m[0]}</span>)}</div>
          {s.busiestWeekday !== null && <p>{t.s4day(WEEKDAYS[lang][s.busiestWeekday])}</p>}
          {s.busiestHour !== null && <p>{t.s4hour(`${String(s.busiestHour).padStart(2, "0")}:00`)}</p>}</>),
      });
    }
    list.push({
      key: "apps", bg: "s-ink",
      el: (<><p className="lead">{t.s5a}</p>
        {s.topContracts.length === 0 ? <p className="muted">{t.s5none}</p> : (
          <ol className="top">{s.topContracts.map((c, i) => (
            <li key={c.address}><span className="rank">{i + 1}</span><span className="name">{c.name || short(c.address)}</span><span className="muted small">{t.s5calls(c.count)}</span></li>
          ))}</ol>)}
        {s.uniqueContracts > 0 && <p className="muted">{t.s5unique(s.uniqueContracts)}</p>}</>),
    });
    list.push({
      key: "footprint", bg: "s-blue",
      el: (<><p className="lead">{t.s6a}</p><div className="grid">
        <Tile v={s.nftMints} l={t.nftMints} e="🖼️" /><Tile v={s.tokensTouched} l={t.tokens} e="🪙" />
        <Tile v={s.contractsDeployed} l={t.deployed} e="🛠️" /><Tile v={Number(s.ethSent.toFixed(3))} l={t.ethSent} e="Ξ" />
      </div></>),
    });
    list.push({
      key: "persona", bg: "s-yellow",
      el: (<><p className="lead">{t.s7a}</p><div className="emoji big-emoji">{data.persona.emoji}</div><h1 className="big">{data.persona.title[lang]}</h1><p className="lead">{data.persona.tagline[lang]}</p></>),
    });
    return list;
  }, [s, t, lang, data.persona, empty]);

  const total = slides.length + (empty ? 0 : 1); // son slayt: rozetler
  const [i, setI] = useState(0);
  const go = (d: number) => setI((x) => Math.max(0, Math.min(total - 1, x + d)));

  // Kaydırma ve klavye
  const touch = useRef<number | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const isLast = i === total - 1;
  const current = slides[i];

  return (
    <div
      className={`story ${current ? current.bg : "s-ink"}`}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      <div className="progress">{Array.from({ length: total }, (_, k) => <div key={k} className={k <= i ? "on" : ""} />)}</div>
      {(!viewer || viewer.toLowerCase() !== s.address.toLowerCase()) && (
        <div className="visitor">
          <span>{t.othersYear(short(s.address))}</span>
          <button onClick={onReset}>{t.seeYours}</button>
        </div>
      )}
      {!isLast && (
        <>
          <button className="tap left" aria-label="prev" onClick={() => go(-1)} />
          <button className="tap right" aria-label="next" onClick={() => go(1)} />
        </>
      )}
      <div className="slide" key={i}>
        {current ? current.el : <BadgesSlide t={t} lang={lang} data={data} viewer={viewer} inMiniApp={inMiniApp} onRestart={() => setI(0)} onReset={onReset} />}
        {!isLast && i === 0 && <p className="hint">{t.tapHint} →</p>}
        {(s.isSmartWallet || s.truncated) && i === 1 && <p className="muted small note">{s.isSmartWallet ? t.smartWallet : ""} {s.truncated ? t.truncated : ""}</p>}
      </div>
      {empty && isLast && (
        <div className="actions"><button className="btn quiet" onClick={onReset}>{t.viewOther}</button></div>
      )}
    </div>
  );
}

function Tile({ v, l, e }: { v: number; l: string; e: string }) {
  return (<div className="tile"><span className="tile-e">{e}</span><b>{v}</b><span className="small">{l}</span></div>);
}

// ---------------------------------------------------------------------------

function BadgesSlide({ t, lang, data, viewer, inMiniApp, onRestart, onReset }: {
  t: Strings; lang: Lang; data: WrappedResult; viewer?: Address; inMiniApp: boolean; onRestart: () => void; onReset: () => void;
}) {
  const owner = data.stats.address.toLowerCase();
  const isOwner = !!viewer && viewer.toLowerCase() === owner;
  const earned = new Set(data.eligibleBadges);

  const claimedQ = useReadContracts({
    contracts: data.eligibleBadges.map((id) => ({
      address: BADGE_CONTRACT as Address, abi: badgesAbi, functionName: "claimed", args: [owner as Address, BigInt(id)], chainId: CHAIN.id,
    })),
    query: { enabled: !!BADGE_CONTRACT && data.eligibleBadges.length > 0 },
  });
  const claimedIds = new Set(data.eligibleBadges.filter((_, k) => claimedQ.data?.[k]?.result === true));
  const unclaimed = data.eligibleBadges.filter((id) => !claimedIds.has(id));

  const { chainId } = useConnection();
  const switchChain = useSwitchChain();
  const write = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash: write.data, chainId: CHAIN.id });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (receipt.isSuccess) claimedQ.refetch(); }, [receipt.isSuccess]); // eslint-disable-line react-hooks/exhaustive-deps

  async function claim() {
    setErr(null);
    setBusy(true);
    try {
      if (chainId !== CHAIN.id) await switchChain.mutateAsync({ chainId: CHAIN.id });
      const res = await fetch("/api/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: owner, tz: tzOffset() }) });
      const c = await res.json();
      if (!res.ok) throw new Error(c.error);
      const price = (await fetchMintPrice()) ?? 0n;
      await write.mutateAsync({
        address: c.contract as Address, abi: badgesAbi, functionName: "claim", chainId: CHAIN.id,
        args: [c.badgeIds.map(BigInt), BigInt(c.deadline), c.signature as Hex], value: price,
      });
    } catch (e) {
      const m = (e as Error).message || "";
      setErr(/reject|denied/i.test(m) ? null : m.split("\n")[0].slice(0, 140));
    } finally {
      setBusy(false);
    }
  }

  const mintPriceQ = useReadContracts({
    contracts: [{ address: BADGE_CONTRACT as Address, abi: badgesAbi, functionName: "mintPrice", chainId: CHAIN.id }],
    query: { enabled: !!BADGE_CONTRACT },
  });
  const fetchMintPrice = async () => (mintPriceQ.data?.[0]?.result as bigint | undefined) ?? (await mintPriceQ.refetch()).data?.[0]?.result as bigint | undefined;

  const [sharing, setSharing] = useState(false);

  let claimUi: React.ReactNode;
  if (!BADGE_CONTRACT) claimUi = <p className="muted">{t.claimSoon}</p>;
  else if (!data.eligibleBadges.length) claimUi = null;
  else if (!isOwner) claimUi = <p className="muted small">{t.connectToClaim} ({short(owner)})</p>;
  else if (receipt.isSuccess) claimUi = <p className="ok">{t.claimed}</p>;
  else if (claimedQ.isSuccess && unclaimed.length === 0) claimUi = <p className="ok">{t.allClaimed}</p>;
  else claimUi = (
    <>
      <button className="btn" disabled={busy || receipt.isLoading || !claimedQ.isSuccess} onClick={claim}>
        {busy ? t.claiming : receipt.isLoading ? t.confirming : t.claim(unclaimed.length)}
      </button>
      {mintPriceQ.data?.[0]?.result === 0n && <p className="muted small">{t.claimFree}</p>}
      {err && <p className="err small">{err}</p>}
    </>
  );

  return (
    <>
      <p className="lead">{t.s8a}</p>
      <p className="muted">{t.s8sub(earned.size, BADGES.length)}</p>
      <div className="badges">
        {BADGES.map((b) => {
          const p = b.progress?.(data.stats);
          return (
            <div key={b.id} className={`badge ${earned.has(b.id) ? "earned" : ""} ${claimedIds.has(b.id) ? "claimed" : ""}`} title={b.description[lang]}>
              <span className="badge-e">{b.emoji}</span>
              <span className="badge-n">{b.name[lang]}</span>
              {!earned.has(b.id) && p && <span className="badge-p">{Math.min(p[0], p[1])}/{p[1]}</span>}
              {claimedIds.has(b.id) && <span className="badge-c">✓</span>}
            </div>
          );
        })}
      </div>
      <div className="actions">
        {claimUi}
        <button className="btn white" onClick={() => setSharing(true)}>{t.share}</button>
        <div className="row">
          <button className="link" onClick={onRestart}>{t.restart}</button>
          <button className="link" onClick={onReset}>{t.viewOther}</button>
        </div>
      </div>
      {sharing && <ShareSheet t={t} lang={lang} data={data} inMiniApp={inMiniApp} onClose={() => setSharing(false)} />}
    </>
  );
}

function ShareSheet({ t, lang, data, inMiniApp, onClose }: { t: Strings; lang: Lang; data: WrappedResult; inMiniApp: boolean; onClose: () => void }) {
  const owner = data.stats.address.toLowerCase();
  const tz = tzOffset();
  const pageUrl = `${APP_URL}/?address=${owner}`;
  const imageUrl = `/api/og?address=${owner}&lang=${lang}&tz=${tz}`;
  const text = t.shareText(data.persona.title[lang], data.stats.txCount);
  const [copied, setCopied] = useState(false);
  const [canShareFile, setCanShareFile] = useState(false);

  useEffect(() => {
    try {
      const probe = new File([""], "x.png", { type: "image/png" });
      setCanShareFile(!!navigator.canShare?.({ files: [probe] }));
    } catch { /* desteklenmiyor */ }
  }, []);

  const imageFile = async () => {
    const blob = await (await fetch(imageUrl)).blob();
    return new File([blob], `base-wrapped-2026-${owner.slice(2, 8)}.png`, { type: "image/png" });
  };

  async function shareImage() {
    try {
      await navigator.share({ files: [await imageFile()], text: `${text} ${pageUrl}` });
    } catch { /* iptal */ }
  }
  async function download() {
    const f = await imageFile();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function farcaster() {
    if (inMiniApp) {
      await sdk.actions.composeCast({ text, embeds: [pageUrl] }).catch(() => {});
      return;
    }
    window.open(`https://farcaster.xyz/~/compose?text=${encodeURIComponent(text)}&embeds[]=${encodeURIComponent(pageUrl)}`, "_blank");
  }
  function x() {
    window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(pageUrl)}`, "_blank");
  }
  async function copy() {
    await navigator.clipboard.writeText(pageUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <Sheet title={t.shareTitle} closeLabel={t.close} onClose={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="share-card" src={imageUrl} alt={`${data.persona.title[lang]} · ${data.stats.txCount}`} />
      <div className="share-actions">
        {canShareFile ? (
          <button className="btn primary" onClick={shareImage}>{t.shareImage}</button>
        ) : (
          <button className="btn primary" onClick={download}>{t.download}</button>
        )}
        <div className="share-row">
          <button className="btn quiet" onClick={farcaster}>{t.shareFc}</button>
          <button className="btn quiet" onClick={x}>{t.shareX}</button>
        </div>
        <button className="link-btn" onClick={copy}>{copied ? t.copied : t.copyLink}</button>
      </div>
    </Sheet>
  );
}

