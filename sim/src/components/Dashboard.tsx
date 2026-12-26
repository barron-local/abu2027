import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Flag,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { CameraPreset, RulePreset, StrategyId } from '../sim/types.ts';
import { zoneLabel } from '../sim/fieldSpec.ts';
import { simActions, useSimStore } from '../store/useSimStore.ts';
import { PageNav, type PageRoute } from './PageNav.tsx';

function formatClock(secondsRemaining: number): string {
  const s = Math.max(0, Math.ceil(secondsRemaining));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function Dashboard({ onNavigate }: { onNavigate: (route: PageRoute) => void }) {
  const ready = useSimStore((s) => s.ready);
  const error = useSimStore((s) => s.error);
  const snap = useSimStore((s) => s.snapshot);
  const cameraPreset = useSimStore((s) => s.cameraPreset);
  const setCameraPreset = useSimStore((s) => s.setCameraPreset);
  const overlays = useSimStore((s) => s.overlays);
  const toggleOverlay = useSimStore((s) => s.toggleOverlay);
  const leftOpen = useSimStore((s) => s.leftOpen);
  const rightOpen = useSimStore((s) => s.rightOpen);
  const setLeftOpen = useSimStore((s) => s.setLeftOpen);
  const setRightOpen = useSimStore((s) => s.setRightOpen);
  const rightTab = useSimStore((s) => s.rightTab);
  const setRightTab = useSimStore((s) => s.setRightTab);

  if (error) {
    return (
      <div className="boot-overlay">
        <div className="boot-card boot-card--error">
          <AlertTriangle size={24} />
          <h2>Physics Engine Failed to Initialize</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  if (!ready || !snap) {
    return (
      <div className="boot-overlay">
        <div className="boot-card">
          <div className="boot-spinner" aria-hidden="true" />
          <h2>Initializing Rapier 3D &amp; Field Geometry</h2>
          <p>Loading 11×11m ABU Robocon 2027 v1.1 arena, 53 rigid bodies &amp; 4 robots...</p>
        </div>
      </div>
    );
  }

  const remaining = Math.max(0, snap.duration - snap.time);
  const camButtons: Array<{ id: CameraPreset; label: string }> = [
    { id: 'iso', label: 'Iso' },
    { id: 'top', label: 'Top' },
    { id: 'side', label: 'Side' },
    { id: 'red', label: 'Red' },
    { id: 'blue', label: 'Blue' },
    { id: 'cinematic', label: 'Orbit' },
    { id: 'free', label: 'Free' },
  ];
  const speeds = [0.25, 0.5, 1, 2, 4];

  return (
    <div className="hud-root">
      {/* === TOP PRECISION SCOREBOARD BAR === */}
      <header className="scoreboard">
        <div className="brand-cell">
          <svg
            className="brand-mark"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <polygon points="12,2 22,7.5 22,16.5 12,22 2,16.5 2,7.5" stroke="currentColor" strokeWidth="1.8" />
            <polygon points="12,6.5 17.5,9.6 17.5,14.4 12,17.5 6.5,14.4 6.5,9.6" fill="currentColor" />
          </svg>
          <div>
            <div className="brand-title">ROBOCON 2027</div>
            <div className="brand-sub">ABU v1.1 • 3D Physics</div>
          </div>
        </div>

        {/* RED SCORE BLOCK */}
        <div className="team-score team-score--red">
          <div className="team-meta">
            <span className="team-label">RED</span>
            <div className="team-badges">
              <span className={`mini-badge ${snap.red.mandateAchieved ? 'is-ok' : ''}`} title="Sanctuary Mandate">
                <ShieldCheck size={11} /> {snap.red.completeTowers}/{snap.rulePreset === 'mini_abu' ? 3 : 2}
              </span>
              {snap.red.mustikaEnshrined && (
                <span className="mini-badge is-gold" title="Mustika Enshrined (+250)">
                  <Sparkles size={11} /> +250
                </span>
              )}
            </div>
          </div>
          <div className="score-num" aria-label={`Red score ${snap.red.totalPoints}`}>
            {snap.red.totalPoints}
          </div>
        </div>

        {/* CENTER CLOCK & MATCH STATUS */}
        <div className="clock-cell">
          <div className={`match-pill match-pill--${snap.phase.toLowerCase()}`}>
            {snap.phase}
          </div>
          <div className="clock-digits" aria-live="off">
            {formatClock(remaining)}
          </div>
          <div className="clock-sub">
            {snap.time.toFixed(1)}s / 180.0s • {snap.speed}×
          </div>
        </div>

        {/* BLUE SCORE BLOCK */}
        <div className="team-score team-score--blue">
          <div className="score-num" aria-label={`Blue score ${snap.blue.totalPoints}`}>
            {snap.blue.totalPoints}
          </div>
          <div className="team-meta team-meta--right">
            <span className="team-label">BLUE</span>
            <div className="team-badges">
              {snap.blue.mustikaEnshrined && (
                <span className="mini-badge is-gold" title="Mustika Enshrined (+250)">
                  <Sparkles size={11} /> +250
                </span>
              )}
              <span className={`mini-badge ${snap.blue.mandateAchieved ? 'is-ok' : ''}`} title="Sanctuary Mandate">
                <ShieldCheck size={11} /> {snap.blue.completeTowers}/{snap.rulePreset === 'mini_abu' ? 3 : 2}
              </span>
            </div>
          </div>
        </div>

        {/* STRATEGY & RULE PRESET SELECT */}
        <div className="strat-cell">
          <label className="strat-item">
            <span>RULES</span>
            <select
              value={snap.rulePreset}
              onChange={(e) => simActions.setRulePreset(e.target.value as RulePreset)}
              aria-label="Rule preset"
            >
              <option value="abu_v11">ABU V1.1 (3/2)</option>
              <option value="mini_abu">Mini ABU (1 max)</option>
            </select>
          </label>
          <label className="strat-item">
            <span>RED AI</span>
            <select
              value={snap.strategies.red}
              onChange={(e) => simActions.setStrategies(e.target.value as StrategyId, snap.strategies.blue)}
              aria-label="Red team AI strategy"
            >
              <option value="balanced">Balanced</option>
              <option value="rush_l2">Rush L2</option>
              <option value="steal_heavy">Steal Heavy</option>
            </select>
          </label>
          <label className="strat-item">
            <span>BLUE AI</span>
            <select
              value={snap.strategies.blue}
              onChange={(e) => simActions.setStrategies(snap.strategies.red, e.target.value as StrategyId)}
              aria-label="Blue team AI strategy"
            >
              <option value="balanced">Balanced</option>
              <option value="rush_l2">Rush L2</option>
              <option value="steal_heavy">Steal Heavy</option>
            </select>
          </label>
        </div>
      </header>

      {/* === UNIFIED PAGE SWITCH BAR (MATCH / ENGINEERING / STAIRS) === */}
      <div className="match-pagenav-bar">
        <PageNav active="match" onNavigate={onNavigate} />
      </div>

      {/* === LEFT ROBOT TELEMETRY PANEL === */}
      <aside className={`side-drawer side-drawer--left ${leftOpen ? '' : 'is-collapsed'}`} aria-label="Robot telemetry">
        <button
          type="button"
          className="drawer-toggle drawer-toggle--left"
          onClick={() => setLeftOpen(!leftOpen)}
          aria-label={leftOpen ? 'Collapse robot panel' : 'Expand robot panel'}
          aria-expanded={leftOpen}
        >
          {leftOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </button>

        {leftOpen && (
          <div className="drawer-inner">
            <div className="drawer-head">
              <Compass size={13} />
              <span>ROBOT TELEMETRY (4 UNITS)</span>
            </div>

            <div className="robot-list">
              {snap.robots.map((r) => {
                const followKey = `follow_${r.id}` as CameraPreset;
                const isFollowing = cameraPreset === followKey;
                return (
                  <article key={r.id} className={`robot-card robot-card--${r.team}`}>
                    <div className="robot-card__top">
                      <div className="robot-card__id">
                        <span className={`dot dot--${r.team}`} />
                        <strong>{r.team.toUpperCase()} {r.role}</strong>
                        <span className="robot-state">{r.aiState}</span>
                      </div>
                      <button
                        type="button"
                        className={`icon-btn ${isFollowing ? 'is-active' : ''}`}
                        onClick={() => setCameraPreset(isFollowing ? 'iso' : followKey)}
                        aria-pressed={isFollowing}
                        aria-label={`Follow ${r.team} ${r.role}`}
                        title={`Follow ${r.team.toUpperCase()} ${r.role}`}
                      >
                        <Eye size={13} />
                      </button>
                    </div>

                    <div className="robot-mission">{r.missionLabel}</div>

                    <dl className="kv-grid">
                      <div>
                        <dt>ZONE</dt>
                        <dd>{zoneLabel(r.zone)}</dd>
                      </div>
                      <div>
                        <dt>CARGO</dt>
                        <dd>{r.heldIds.length} / {r.maxCarry}</dd>
                      </div>
                      <div>
                        <dt>ELEV</dt>
                        <dd>{Math.round(r.pos.y * 1000)} mm</dd>
                      </div>
                      {r.brMech ? (
                        <div>
                          <dt>CG MARGIN</dt>
                          <dd className={r.brMech.cgMargin >= 0.015 ? 'val-ok' : 'val-bad'}>
                            {(r.brMech.cgMargin * 1000).toFixed(0)} mm
                          </dd>
                        </div>
                      ) : (
                        <div>
                          <dt>RETRIES</dt>
                          <dd>{r.retryCount}</dd>
                        </div>
                      )}
                    </dl>
                  </article>
                );
              })}
            </div>

            <div className="drawer-head drawer-head--spaced">
              <Layers size={13} />
              <span>FIELD OVERLAYS</span>
            </div>
            <div className="overlay-grid">
              <button type="button" className={`toggle-btn ${overlays.labels ? 'is-on' : ''}`} aria-pressed={overlays.labels} onClick={() => toggleOverlay('labels')}>Zone Labels</button>
              <button type="button" className={`toggle-btn ${overlays.paths ? 'is-on' : ''}`} aria-pressed={overlays.paths} onClick={() => toggleOverlay('paths')}>A* Paths</button>
              <button type="button" className={`toggle-btn ${overlays.cgVectors ? 'is-on' : ''}`} aria-pressed={overlays.cgVectors} onClick={() => toggleOverlay('cgVectors')}>CG Vectors</button>
              <button type="button" className={`toggle-btn ${overlays.grid ? 'is-on' : ''}`} aria-pressed={overlays.grid} onClick={() => toggleOverlay('grid')}>Arena Grid</button>
              <button type="button" className={`toggle-btn ${overlays.startBounds ? 'is-on' : ''}`} aria-pressed={overlays.startBounds} onClick={() => toggleOverlay('startBounds')}>700³ Limit</button>
            </div>

            <div className="drawer-head drawer-head--spaced">
              <Sparkles size={13} />
              <span>OBJECTS &amp; MUSTIKA</span>
            </div>
            <dl className="obj-summary">
              <div><dt>Red Earth left</dt><dd>{snap.stats.earthRedRemaining} / 20</dd></div>
              <div><dt>Blue Earth left</dt><dd>{snap.stats.earthBlueRemaining} / 20</dd></div>
              <div><dt>Sky on Ground</dt><dd>{snap.stats.skyOnGround} / 12</dd></div>
              <div>
                <dt>Mustika</dt>
                <dd className="val-gold">
                  {snap.mustikaState.enshrinedBy
                    ? `${snap.mustikaState.enshrinedBy.toUpperCase()} ✓`
                    : snap.mustikaState.heldBy
                      ? snap.mustikaState.heldBy
                      : snap.mustikaState.onPillar
                        ? 'Pillar'
                        : 'In Play'}
                </dd>
              </div>
              <div><dt>Sim Step</dt><dd>{snap.stats.simStepMs.toFixed(2)} ms</dd></div>
            </dl>
          </div>
        )}
      </aside>

      {/* === RIGHT RULE INSPECTOR, EVENTS & VIOLATIONS === */}
      <aside className={`side-drawer side-drawer--right ${rightOpen ? '' : 'is-collapsed'}`} aria-label="Rule engine logs">
        <button
          type="button"
          className="drawer-toggle drawer-toggle--right"
          onClick={() => setRightOpen(!rightOpen)}
          aria-label={rightOpen ? 'Collapse log panel' : 'Expand log panel'}
          aria-expanded={rightOpen}
        >
          {rightOpen ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>

        {rightOpen && (
          <div className="drawer-inner">
            <div className="tab-strip" role="tablist" aria-label="Inspector tabs">
              <button type="button" role="tab" aria-selected={rightTab === 'events'} className={`tab-pill ${rightTab === 'events' ? 'is-active' : ''}`} onClick={() => setRightTab('events')}>
                Events ({snap.events.length})
              </button>
              <button type="button" role="tab" aria-selected={rightTab === 'towers'} className={`tab-pill ${rightTab === 'towers' ? 'is-active' : ''}`} onClick={() => setRightTab('towers')}>
                Towers (10)
              </button>
              <button type="button" role="tab" aria-selected={rightTab === 'violations'} className={`tab-pill ${rightTab === 'violations' ? 'is-active' : ''}`} onClick={() => setRightTab('violations')}>
                Rules ({snap.violations.length})
              </button>
            </div>

            {rightTab === 'events' && (
              <div className="log-scroll">
                {snap.events.map((ev) => (
                  <div key={ev.id} className={`log-row log-row--${ev.team}`}>
                    <span className="log-time">{ev.time.toFixed(1)}s</span>
                    <span className="log-msg">{ev.message}</span>
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'towers' && (
              <div className="log-scroll">
                <div className="tower-list">
                  {snap.towers.map((t) => (
                    <div key={t.spotId} className="tower-row">
                      <div className="tower-row__top">
                        <strong>{t.spotId}</strong>
                        <span className="tower-lvl">L{t.level}{t.isShared ? ' • S' : ''}</span>
                        <span className={`tower-state ${t.complete ? `owner-${t.completeOwner}` : ''}`}>
                          {t.complete ? `${t.completeOwner?.toUpperCase()} FULL` : t.earth2Id ? 'NEED SKY' : t.earth1Id ? '1 EARTH' : 'EMPTY'}
                        </span>
                      </div>
                      <div className="tower-row__pts">
                        <span className="txt-red">R {t.redPoints}</span>
                        <span className="txt-blue">B {t.bluePoints}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rightTab === 'violations' && (
              <div className="log-scroll">
                {snap.violations.length === 0 ? (
                  <div className="empty-state">
                    <ShieldCheck size={18} />
                    <span>No rule violations recorded</span>
                  </div>
                ) : (
                  snap.violations.map((v) => (
                    <div key={v.id} className={`log-row log-row--${v.severity === 'dq' ? 'red' : 'warn'}`}>
                      <span className="log-time">{v.time.toFixed(1)}s</span>
                      <span className="log-msg"><strong>{v.rule}</strong> {v.message}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Live Score Breakdown Matrix */}
            <div className="score-breakdown">
              <div className="drawer-head"><Flag size={13} /><span>SCORE BREAKDOWN</span></div>
              <table className="mini-table">
                <thead>
                  <tr><th>Category</th><th className="txt-red">RED</th><th className="txt-blue">BLUE</th></tr>
                </thead>
                <tbody>
                  <tr><td>Transfer (+5)</td><td>{snap.red.transferPoints}</td><td>{snap.blue.transferPoints}</td></tr>
                  <tr><td>L1 Towers</td><td>{snap.red.l1Earth1 + snap.red.l1Earth2 + snap.red.l1Sky}</td><td>{snap.blue.l1Earth1 + snap.blue.l1Earth2 + snap.blue.l1Sky}</td></tr>
                  <tr><td>L2 Towers</td><td>{snap.red.l2Earth1 + snap.red.l2Earth2 + snap.red.l2Sky}</td><td>{snap.blue.l2Earth1 + snap.blue.l2Earth2 + snap.blue.l2Sky}</td></tr>
                  <tr><td>Mustika (+250)</td><td>{snap.red.mustikaPoints}</td><td>{snap.blue.mustikaPoints}</td></tr>
                  <tr className="sum-row"><td>TOTAL</td><td className="txt-red">{snap.red.totalPoints}</td><td className="txt-blue">{snap.blue.totalPoints}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </aside>

      {/* === FULL-TIME WINNER OVERLAY === */}
      {snap.phase === 'FINISHED' && snap.winner && (
        <div className="winner-banner" role="status" aria-live="polite">
          <Trophy size={22} className="val-gold" />
          <div>
            <div className="winner-title">
              FULL TIME — {snap.winner.winner === 'draw' ? 'DRAW' : `${snap.winner.winner.toUpperCase()} WINS`}
            </div>
            <div className="winner-sub">
              {snap.winner.reason}{snap.winner.tieBreakerUsed ? ` (${snap.winner.tieBreakerUsed})` : ''}
            </div>
          </div>
          <button type="button" className="ctrl-btn ctrl-btn--primary" onClick={() => simActions.restart()}>
            Rematch
          </button>
        </div>
      )}

      {/* === BOTTOM ACCESSIBLE TRANSPORT & CAMERA TOOLBAR === */}
      <footer className="toolbar-wrap">
        <div role="toolbar" aria-label="Simulation playback and camera controls" className="transport-toolbar">
          <div role="group" aria-label="Match playback" className="tb-group">
            {snap.phase === 'READY' || snap.phase === 'FINISHED' ? (
              <button type="button" className="ctrl-btn ctrl-btn--primary" onClick={() => simActions.start()}>
                <Play size={14} /> {snap.phase === 'FINISHED' ? 'Start New' : 'Start Match'}
              </button>
            ) : snap.phase === 'RUNNING' ? (
              <button type="button" className="ctrl-btn ctrl-btn--primary" onClick={() => simActions.pause()}>
                <Pause size={14} /> Pause
              </button>
            ) : (
              <button type="button" className="ctrl-btn ctrl-btn--primary" onClick={() => simActions.resume()}>
                <Play size={14} /> Resume
              </button>
            )}
            <button type="button" className="ctrl-btn" onClick={() => simActions.reset()} title="Reset match to 03:00">
              <RotateCcw size={13} /> Reset
            </button>
            <button type="button" className="ctrl-btn" onClick={() => simActions.restart()} title="Restart immediately">
              Restart
            </button>
          </div>

          <span role="separator" aria-orientation="vertical" className="tb-sep" />

          <div role="group" aria-label="Playback speed" className="tb-group">
            {speeds.map((s) => (
              <button
                key={s}
                type="button"
                className="seg-btn"
                aria-pressed={snap.speed === s}
                onClick={() => simActions.setSpeed(s)}
              >
                {s}×
              </button>
            ))}
          </div>

          <span role="separator" aria-orientation="vertical" className="tb-sep" />

          <div role="group" aria-label="Camera views" className="tb-group">
            <Camera size={13} className="tb-icon" aria-hidden="true" />
            {camButtons.map((b) => (
              <button
                key={b.id}
                type="button"
                className="seg-btn"
                aria-pressed={cameraPreset === b.id}
                onClick={() => setCameraPreset(b.id)}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
